import calendar
import re
import secrets
import time
from decimal import Decimal, ROUND_HALF_UP

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import transaction
from django.utils import timezone

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (
    Abonnement,
    Adherent,
    AdherentEntreprise,
    EntreprisePartenaire,
)

# type d'abonnement : (prix, durée en mois)
OFFRES = {
    "mensuel": (Decimal("29.90"), 1),
    "trimestriel": (Decimal("79.90"), 3),
    "annuel": (Decimal("299.90"), 12),
}
REMISES = {
    "standard": Decimal("0"),
    "etudiant": Decimal("0.10"),
    "entreprise": Decimal("0.20"),
}
CONTRATS = ["CDD", "CDI", "Alternance", "Stage"]
DUREE_CODE = 10 * 60        # 10 minutes
DUREE_REMISE = 60 * 60      # remise confirmée utilisable pendant 1 heure
ESSAIS_MAX = 5
DELAI_GRACE = 7


def texte(donnees, champ):
    return str(donnees.get(champ) or "").strip()


def montant_pour(type_abonnement, tarif):
    prix = OFFRES[type_abonnement][0]
    return (prix * (1 - REMISES[tarif])).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def ajouter_mois(jour, mois):
    annee, index = divmod(jour.month - 1 + mois, 12)
    annee += jour.year
    dernier = calendar.monthrange(annee, index + 1)[1]
    return jour.replace(
        year=annee, month=index + 1, day=min(jour.day, dernier)
    )


def trouver_entreprise(nom):
    return EntreprisePartenaire.objects.filter(
        nom__iexact=nom,
        echeance_partenariat__gte=timezone.localdate(),
    ).first()


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def envoyer_code(request):
    type_remise = texte(request.data, "type")
    email = texte(request.data, "email")
    entreprise = texte(request.data, "entreprise")
    type_contrat = texte(request.data, "type_contrat")
    erreurs = {}

    if type_remise not in ("etudiant", "entreprise"):
        erreurs["type"] = "Choisis etudiant ou entreprise."

    try:
        validate_email(email)
    except ValidationError:
        erreurs["email"] = "Adresse e-mail invalide."

    if type_remise == "entreprise":
        partenaire = trouver_entreprise(entreprise)
        if partenaire:
            entreprise = partenaire.nom
        else:
            erreurs["entreprise"] = "Cette entreprise n'est pas partenaire."
        if type_contrat not in CONTRATS:
            erreurs["type_contrat"] = "Type de contrat invalide."
    else:
        entreprise = type_contrat = ""

    if erreurs:
        return Response(
            {"error": "Informations invalides.", "errors": erreurs},
            status=400,
        )

    code = f"{secrets.randbelow(1_000_000):06d}"
    adherent = request.user.adherent

    send_mail(
        "Ton code de vérification",
        f"Ton code est {code}. Il est valable 10 minutes.",
        None,
        [email],
    )
    cache.set(
        f"code:{adherent.pk}:{type_remise}",
        {
            "code": code,
            "essais": 0,
            "expire": time.time() + DUREE_CODE,
            "remise": {
                "type": type_remise,
                "email": email,
                "entreprise": entreprise,
                "type_contrat": type_contrat,
            },
        },
        DUREE_CODE,
    )

    if settings.DEBUG:
        print(f"CODE DE TEST : {code}")

    return Response({"email": email, "expireDansMinutes": 10})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def confirmer_code(request):
    type_remise = texte(request.data, "type")
    adherent = request.user.adherent
    cle = f"code:{adherent.pk}:{type_remise}"
    attente = cache.get(cle)
    refus = Response({"error": "Code incorrect ou expiré."}, status=400)

    if not attente:
        return refus

    if texte(request.data, "code") != attente["code"]:
        attente["essais"] += 1
        reste = int(attente["expire"] - time.time())
        if attente["essais"] >= ESSAIS_MAX or reste <= 0:
            cache.delete(cle)
        else:
            cache.set(cle, attente, reste)
        return refus

    cache.delete(cle)
    cache.set(
        f"remise:{adherent.pk}:{type_remise}",
        attente["remise"],
        DUREE_REMISE,
    )

    return Response({"remise": attente["remise"]})


def donnees_abonnement(abonnement, dernier4=None):
    tarif = next(
        (t for t in REMISES
         if montant_pour(abonnement.type_abonnement, t) == abonnement.montant),
        "standard",
    )
    lien = None

    if tarif == "entreprise":
        lien = (
            AdherentEntreprise.objects
            .select_related("entreprise")
            .filter(adherent_id=abonnement.adherent_id)
            .first()
        )

    if abonnement.statut == "suspendu":
        statut = "annulé"
    elif (abonnement.statut == "expiré"
          or abonnement.date_fin < timezone.localdate()):
        statut = "expiré"
    else:
        statut = "actif"

    return {
        "id": f"ABN-{abonnement.id_abonnement:06d}",
        "type_abonnement": abonnement.type_abonnement,
        "nom": abonnement.type_abonnement.capitalize(),
        "tarif": tarif,
        "remise": float(REMISES[tarif]),
        "entreprise": lien.entreprise.nom if lien else None,
        "type_contrat": lien.type_contrat if lien else None,
        "montant": float(abonnement.montant),
        "date_debut": abonnement.date_debut.isoformat(),
        "date_fin": abonnement.date_fin.isoformat(),
        "statut": statut,
        "dernier4": dernier4,
    }


def verifier_carte(paiement):
    """Contrôle de forme uniquement : le paiement est simulé."""
    if not isinstance(paiement, dict):
        return None, {"paiement": "Informations de paiement manquantes."}

    erreurs = {}
    numero = texte(paiement, "numero").replace(" ", "")
    expiration = texte(paiement, "expiration")

    if not texte(paiement, "titulaire"):
        erreurs["titulaire"] = "Nom du titulaire obligatoire."
    if not re.fullmatch(r"[0-9]{13,19}", numero):
        erreurs["numero"] = "Numéro de carte invalide."
    if not re.fullmatch(r"[0-9]{3,4}", texte(paiement, "cvc")):
        erreurs["cvc"] = "CVC invalide."

    date = re.fullmatch(r"(0[1-9]|1[0-2])/([0-9]{2})", expiration)
    aujourdhui = timezone.localdate()
    if not date or (2000 + int(date[2]), int(date[1])) < (
        aujourdhui.year, aujourdhui.month
    ):
        erreurs["expiration"] = "Carte expirée ou date invalide."

    return numero[-4:], erreurs


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def abonnements(request):
    adherent = request.user.adherent

    if request.method == "GET":
        liste = adherent.abonnements.order_by("-date_debut", "-id_abonnement")
        return Response(
            {"abonnements": [donnees_abonnement(a) for a in liste]}
        )

    offre = texte(request.data, "offreId")
    tarif = texte(request.data, "tarif")

    if offre not in OFFRES:
        return Response({"error": "Offre inconnue."}, status=400)
    if tarif not in REMISES:
        return Response({"error": "Tarif inconnu."}, status=400)

    # La remise est vérifiée côté serveur, jamais d'après le frontend.
    cle_remise = f"remise:{adherent.pk}:{tarif}"
    remise = cache.get(cle_remise)
    if tarif != "standard" and not remise:
        return Response(
            {"error": "Confirme d'abord ta remise avec le code reçu."},
            status=400,
        )

    dernier4, erreurs = verifier_carte(request.data.get("paiement"))
    if erreurs:
        return Response(
            {"error": "Paiement invalide.", "errors": erreurs},
            status=400,
        )

    partenaire = None
    if tarif == "entreprise":
        partenaire = trouver_entreprise(remise["entreprise"])
        if not partenaire:
            return Response(
                {"error": "Cette entreprise n'est plus partenaire."},
                status=400,
            )

    with transaction.atomic():
        # Verrou : évite deux abonnements actifs en même temps.
        Adherent.objects.select_for_update().only("pk").get(pk=adherent.pk)

        # La base n'a pas de statut "remplacé" : l'ancien passe à "expiré".
        Abonnement.objects.filter(
            adherent=adherent, statut="actif"
        ).update(statut="expiré")

        debut = timezone.localdate()
        abonnement = Abonnement.objects.create(
            adherent=adherent,
            type_abonnement=offre,
            date_debut=debut,
            date_fin=ajouter_mois(debut, OFFRES[offre][1]),
            statut="actif",
            delai_grace_jours=DELAI_GRACE,
            date_paiement=timezone.now().date(),
            montant=montant_pour(offre, tarif),
            mode_paiement="carte",
        )

        if partenaire:
            AdherentEntreprise.objects.update_or_create(
                adherent=adherent,
                defaults={
                    "entreprise": partenaire,
                    "type_contrat": remise["type_contrat"],
                    "expiration_eligibilite": None,
                },
            )

    cache.delete(cle_remise)

    return Response(
        {"abonnement": donnees_abonnement(abonnement, dernier4)},
        status=201,
    )
