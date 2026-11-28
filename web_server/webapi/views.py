from rest_framework import status
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import UtilisateurWeb
from .serializers import (
    InscriptionSerializer,
    ConnexionSerializer,
    ProfilModificationSerializer,
)


@api_view(["GET"])
@authentication_classes([])
def accueil_api(request):
    return Response({
        "message": "API du club-access-network operationnelle"
    })


@api_view(["POST"])
@authentication_classes([])
def inscription(request):
    serializer = InscriptionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    utilisateur = serializer.save()

    return Response(
        {
            "message": "Inscription réussie.",
            "id_utilisateur": utilisateur.id_utilisateur,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@authentication_classes([])
def connexion(request):
    serializer = ConnexionSerializer(data=request.data)

    if not serializer.is_valid():
        # Identifiants faux : {"error": ...}. Champs invalides : par champ.
        if "non_field_errors" in serializer.errors:
            return Response(
                {"error": "E-mail ou mot de passe incorrect."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )

    utilisateur = serializer.validated_data["utilisateur"]

    refresh = RefreshToken.for_user(utilisateur)
    refresh["user_id"] = utilisateur.id_utilisateur

    return Response({
        "message": "Connexion réussie.",
        "id_utilisateur": utilisateur.id_utilisateur,
        "id_adherent": utilisateur.adherent.id_adherent,
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    })


@api_view(["POST"])
@authentication_classes([])
def rafraichir_token(request):
    # La route standard de SimpleJWT cherche l'utilisateur dans le modèle
    # User de Django ; ici les comptes sont dans UtilisateurWeb.
    brut = request.data.get("refresh")

    if not brut:
        return Response(
            {"refresh": ["Ce champ est obligatoire."]},
            status=status.HTTP_400_BAD_REQUEST,
        )

    erreur = Response(
        {"error": "Token invalide ou expiré."},
        status=status.HTTP_401_UNAUTHORIZED,
    )

    try:
        refresh = RefreshToken(brut)
    except TokenError:
        return erreur

    if not UtilisateurWeb.objects.filter(
        id_utilisateur=refresh.get("user_id")
    ).exists():
        return erreur

    return Response({"access": str(refresh.access_token)})


def donnees_profil(utilisateur):
    adherent = utilisateur.adherent

    return {
        "id_utilisateur": utilisateur.id_utilisateur,
        "id_adherent": adherent.id_adherent,
        "numero": adherent.id_adherent,
        "nom": adherent.nom,
        "prenom": adherent.prenom,
        "email": utilisateur.email,
        "genre": adherent.genre,
        "date_naissance": adherent.date_naissance,
        "telephone": adherent.telephone,
        "code_postal": adherent.code_postal,
        "ville": adherent.ville,
        "canal_contact_favoris": adherent.canal_contact_favoris,
    }


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def profil(request):
    utilisateur = request.user

    if request.method == "PATCH":
        serializer = ProfilModificationSerializer(
            utilisateur.adherent,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

    return Response(donnees_profil(utilisateur))
