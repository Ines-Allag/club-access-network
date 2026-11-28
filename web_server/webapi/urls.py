from django.urls import path

from .views import (
    accueil_api,
    inscription,
    connexion,
    profil,
    liste_seances,
    reserver_seance,
    annuler_reservation,
)


urlpatterns = [
    path("", accueil_api, name="accueil_api"),
    path("inscription/", inscription, name="inscription"),
    path("connexion/", connexion, name="connexion"),
    path("profil/", profil, name="profil"),

    path("seances/", liste_seances, name="liste_seances"),
    path(
        "seances/<int:id_seance>/reserver/",
        reserver_seance,
        name="reserver_seance",
    ),
    path(
        "reservations/<int:id_reservation>/annuler/",
        annuler_reservation,
        name="annuler_reservation",
    ),
]