from django.urls import path

from .views import (
    accueil_api,
    inscription,
    connexion,
    rafraichir_token,
    profil,
)
from .views_seances import (
    liste_seances,
    creer_reservation,
    confirmer_reservation,
    annuler_reservation,
)
from .views_abonnements import (
    envoyer_code,
    confirmer_code,
    abonnements,
)
from .views_certificat import certificat


urlpatterns = [
    path("", accueil_api, name="accueil_api"),
    path("inscription/", inscription, name="inscription"),
    path("connexion/", connexion, name="connexion"),
    path("token/refresh/", rafraichir_token, name="token_refresh"),
    path("profil/", profil, name="profil"),
    path("profil/certificat/", certificat, name="certificat"),

    path("seances/", liste_seances, name="liste_seances"),
    path("reservations/", creer_reservation, name="creer_reservation"),
    path(
        "reservations/confirmer/",
        confirmer_reservation,
        name="confirmer_reservation",
    ),
    path(
        "reservations/<int:id_seance>/",
        annuler_reservation,
        name="annuler_reservation",
    ),

    path("verification/envoyer/", envoyer_code, name="envoyer_code"),
    path("verification/confirmer/", confirmer_code, name="confirmer_code"),
    path("abonnements/", abonnements, name="abonnements"),
]
