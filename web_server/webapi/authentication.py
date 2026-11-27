from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.settings import api_settings
from rest_framework.exceptions import AuthenticationFailed

from .models import UtilisateurWeb


class UtilisateurWebJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        try:
            id_utilisateur = validated_token[api_settings.USER_ID_CLAIM]
            return UtilisateurWeb.objects.get(
                id_utilisateur=id_utilisateur
            )
        except (
            KeyError,
            UtilisateurWeb.DoesNotExist,
            ValueError,
            TypeError,
        ):
            raise AuthenticationFailed(
                "Compte utilisateur introuvable.",
                code="user_not_found",
            ) 