from django.contrib.auth.hashers import make_password

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import InscriptionSerializer, ConnexionSerializer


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

        return Response({
            "message": "Connexion réussie.",
            "id_utilisateur": utilisateur.id_utilisateur,
            "id_adherent": utilisateur.adherent.id_adherent,
            "refresh": str(refresh),
            "access": str(refresh.access_token),
        }, status=status.HTTP_200_OK)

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