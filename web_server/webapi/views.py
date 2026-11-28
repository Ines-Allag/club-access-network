from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Reservation, Seance
from .serializers import (
    InscriptionSerializer,
    ConnexionSerializer,
    SeanceSerializer,
)


@api_view(["GET"])
def accueil_api(request):
    return Response({
        "message": "API du club-access-network opérationnelle"
    })


@api_view(["POST"])
def inscription(request):
    serializer = InscriptionSerializer(data=request.data)

    if serializer.is_valid():
        utilisateur = serializer.save()

        return Response(
            {
                "message": "Inscription réussie.",
                "id_utilisateur": utilisateur.id_utilisateur,
            },
            status=status.HTTP_201_CREATED,
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["POST"])
def connexion(request):
    serializer = ConnexionSerializer(data=request.data)

    if serializer.is_valid():
        utilisateur = serializer.validated_data["utilisateur"]

        refresh = RefreshToken.for_user(utilisateur)
        refresh["user_id"] = utilisateur.id_utilisateur

        return Response(
            {
                "message": "Connexion réussie.",
                "id_utilisateur": utilisateur.id_utilisateur,
                "id_adherent": utilisateur.adherent.id_adherent,
                "refresh": str(refresh),
                "access": str(refresh.access_token),
            },
            status=status.HTTP_200_OK,
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def profil(request):
    utilisateur = request.user
    adherent = utilisateur.adherent

    return Response({
        "id_utilisateur": utilisateur.id_utilisateur,
        "id_adherent": adherent.id_adherent,
        "nom": adherent.nom,
        "prenom": adherent.prenom,
        "email": utilisateur.email,
    })


@api_view(["GET"])
def liste_seances(request):
    seances = (
        Seance.objects
        .filter(date_seance__gte=timezone.localdate())
        .select_related("salle", "coach")
        .prefetch_related("cours")
        .order_by("date_seance", "heure_debut")
    )

    serializer = SeanceSerializer(seances, many=True)

    return Response(serializer.data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def reserver_seance(request, id_seance):
    seance = get_object_or_404(
        Seance.objects.select_related("salle"),
        id_seance=id_seance,
    )
    adherent = request.user.adherent

    with transaction.atomic():
        reservation = Reservation.objects.filter(
            seance=seance,
            adherent=adherent,
        ).first()

        if reservation and reservation.statut != "ANNULEE":
            return Response(
                {"message": "Tu as déjà réservé cette séance."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        capacites_cours = list(
            seance.cours.values_list("capacite_max", flat=True)
        )

        if not capacites_cours:
            return Response(
                {"message": "Aucun cours n'est associé à cette séance."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        places = min([seance.salle.capacite] + capacites_cours)

        reservations_actives = Reservation.objects.filter(
            seance=seance,
            statut="CONFIRMEE",
        ).count()

        if reservations_actives >= places:
            return Response(
                {"message": "Cette séance est complète."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if reservation:
            reservation.statut = "CONFIRMEE"
            reservation.date_reservation = timezone.now()
            reservation.save(
                update_fields=["statut", "date_reservation"]
            )
        else:
            reservation = Reservation.objects.create(
                seance=seance,
                adherent=adherent,
                date_reservation=timezone.now(),
                statut="CONFIRMEE",
            )

    return Response(
        {
            "message": "Réservation confirmée.",
            "id_reservation": reservation.id_reservation,
            "id_seance": seance.id_seance,
            "statut": reservation.statut,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def annuler_reservation(request, id_reservation):
    reservation = get_object_or_404(
        Reservation,
        id_reservation=id_reservation,
        adherent=request.user.adherent,
    )

    if reservation.statut == "ANNULEE":
        return Response(
            {"message": "Cette réservation est déjà annulée."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    reservation.statut = "ANNULEE"
    reservation.save(update_fields=["statut"])

    return Response({
        "message": "Réservation annulée.",
        "id_reservation": reservation.id_reservation,
        "statut": reservation.statut,
    }) 