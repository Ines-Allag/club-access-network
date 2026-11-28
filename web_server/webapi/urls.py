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


urlpatterns = [
    path("", accueil_api, name="accueil_api"),
    path("inscription/", inscription, name="inscription"),
    path("connexion/", connexion, name="connexion"),
    path("token/refresh/", rafraichir_token, name="token_refresh"),
    path("profil/", profil, name="profil"),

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
]
