import unicodedata
from datetime import datetime, timedelta, timezone as fuseaux
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core import signing
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Reservation, Seance

FUSEAU = ZoneInfo("Europe/Paris")
DUREE_LIEN = timedelta(minutes=30)
SEL = "confirmation-reservation"
LIEN_INVALIDE = "Ce lien est invalide ou a expiré."


def erreur(message, code=400):
    return Response({"error": message}, status=code)


def simplifier(texte):
    """'Confirmée' -> 'confirmee'"""
    texte = unicodedata.normalize("NFKD", texte.strip().lower())
    return "".join(c for c in texte if not unicodedata.combining(c))


def date_utc(reservation):
    """La colonne est sans fuseau horaire : les dates y sont en UTC."""
    date = reservation.date_reservation
    if timezone.is_naive(date):
        date = date.replace(tzinfo=fuseaux.utc)
    return date


def statut_api(reservation):
    """Statut au format du frontend. Une attente périmée compte comme annulée."""
    statut = simplifier(reservation.statut)
    if statut.startswith("confirm"):
        return "confirmée"
    if "attente" in statut:
        if timezone.now() - date_utc(reservation) < DUREE_LIEN:
            return "en_attente"
    return "annulée"


def est_active(reservation):
    return statut_api(reservation) != "annulée"


def niveau_api(niveau):
    niveaux = {
        "debutant": "débutant",
        "intermediaire": "intermédiaire",
        "avance": "avancé",
    }
    return niveaux.get(simplifier(niveau), niveau)


def capacite(seance):
    capacites = [c.capacite_max for c in seance.cours.all()]
    return min([seance.salle.capacite] + capacites)


def debut_de(seance):
    return datetime.combine(
        seance.date_seance, seance.heure_debut, tzinfo=FUSEAU
    )


@api_view(["GET"])
def liste_seances(request):
    maintenant = timezone.now()
    adherent = getattr(request.user, "adherent", None)

    seances = (
        Seance.objects
        .filter(date_seance__gte=maintenant.astimezone(FUSEAU).date())
        .select_related("salle", "coach")
        .prefetch_related("cours", "reservations")
        .order_by("date_seance", "heure_debut")
    )

    resultat = []

    for seance in seances:
        cours = list(seance.cours.all())

        # On ignore les séances commencées ou sans cours.
        if not cours or debut_de(seance) <= maintenant:
            continue

        reservations = list(seance.reservations.all())
        mon_statut = None

        if adherent:
            for r in reservations:
                if r.adherent_id == adherent.id_adherent:
                    mon_statut = statut_api(r)

        resultat.append({
            "id": seance.id_seance,
            "cours": " / ".join(c.nom for c in cours),
            "niveau": niveau_api(cours[0].niveau),
            "date": seance.date_seance.isoformat(),
            "debut": seance.heure_debut.strftime("%H:%M"),
            "fin": seance.heure_fin.strftime("%H:%M"),
            "salle": seance.salle.nom_salle,
            "coach": f"{seance.coach.prenom} {seance.coach.nom}",
            "capacite": capacite(seance),
            "inscrits": sum(est_active(r) for r in reservations),
            "statut_reservation": mon_statut,
        })

    return Response({"seances": resultat})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def creer_reservation(request):
    try:
        id_seance = int(request.data.get("id_seance"))
    except (TypeError, ValueError):
        return Response(
            {"id_seance": ["Un nombre entier est obligatoire."]},
            status=400,
        )

    adherent = request.user.adherent

    # Tout est annulé si l'envoi de l'e-mail échoue.
    with transaction.atomic():
        # Verrou : évite que deux personnes prennent la dernière place.
        seance = (
            Seance.objects.select_for_update()
            .filter(id_seance=id_seance)
            .first()
        )

        if not seance:
            return erreur("Séance introuvable.", 404)

        if debut_de(seance) - timezone.now() < timedelta(minutes=30):
            return erreur("La séance commence dans moins de 30 minutes.")

        if not seance.cours.exists():
            return erreur("Aucun cours n'est associé à cette séance.")

        reservations = list(seance.reservations.all())
        existante = next(
            (r for r in reservations
             if r.adherent_id == adherent.id_adherent),
            None,
        )

        if existante and est_active(existante):
            return erreur("Tu as déjà réservé cette séance.")

        if sum(est_active(r) for r in reservations) >= capacite(seance):
            return erreur("Cette séance est complète.")

        reservation = existante or Reservation(
            seance=seance, adherent=adherent
        )
        reservation.statut = "en_attente"
        reservation.date_reservation = timezone.now().replace(microsecond=0)
        if existante:
            reservation.save(update_fields=["statut", "date_reservation"])
        else:
            reservation.save(force_insert=True)

        token = signing.dumps(
            {
                "seance": seance.id_seance,
                "adherent": adherent.id_adherent,
                "date": date_utc(reservation).isoformat(),
            },
            salt=SEL,
        )
        frontend = getattr(settings, "FRONTEND_URL", "http://localhost:3000")
        lien = f"{frontend}/reservations/confirmer?token={token}"
        email = request.user.email

        send_mail(
            "Confirme ta réservation",
            "Clique sur ce lien dans les 30 minutes pour confirmer :\n"
            f"{lien}",
            None,
            [email],
        )

    if settings.DEBUG:
        print(f"TOKEN DE TEST : {token}")

    return Response({"email": email}, status=201)


@api_view(["POST"])
@authentication_classes([])
def confirmer_reservation(request):
    try:
        contenu = signing.loads(
            str(request.data.get("token", "")),
            salt=SEL,
            max_age=DUREE_LIEN,
        )
    except signing.BadSignature:
        return erreur(LIEN_INVALIDE)

    with transaction.atomic():
        reservation = (
            Reservation.objects.select_for_update()
            .filter(
                seance_id=contenu["seance"],
                adherent_id=contenu["adherent"],
            )
            .first()
        )

        # Usage unique : la réservation doit encore être en attente,
        # et le lien doit correspondre à la dernière demande.
        if (
            not reservation
            or statut_api(reservation) != "en_attente"
            or date_utc(reservation).isoformat() != contenu["date"]
        ):
            return erreur(LIEN_INVALIDE)

        reservation.statut = "confirmée"
        reservation.save(update_fields=["statut"])

    seance = reservation.seance

    return Response({
        "seance": {
            "cours": " / ".join(c.nom for c in seance.cours.all()),
            "date": seance.date_seance.isoformat(),
            "debut": seance.heure_debut.strftime("%H:%M"),
        }
    })


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def annuler_reservation(request, id_seance):
    reservation = Reservation.objects.filter(
        seance_id=id_seance,
        adherent=request.user.adherent,
    ).first()

    if not reservation or not est_active(reservation):
        return erreur("Aucune réservation active trouvée.", 404)

    reservation.statut = "annulée"
    reservation.save(update_fields=["statut"])

    return Response({"ok": True})
