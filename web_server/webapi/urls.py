from django.urls import path
from .views import accueil_api, inscription, connexion, profil
urlpatterns = [
    path("", accueil_api, name="accueil_api"),
    path("inscription/", inscription, name="inscription"),
    path("connexion/", connexion, name="connexion"),
    path("profil/", profil, name="profil"),
]