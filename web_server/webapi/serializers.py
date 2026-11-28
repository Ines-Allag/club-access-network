from django.db import transaction
from django.contrib.auth.hashers import make_password, check_password
from django.utils import timezone

from rest_framework import serializers

from .models import (
    Adherent,
    UtilisateurWeb,
)


GENRES = ["F", "M"]
CANAUX = ["email", "telephone"]


def champ_nom():
    return serializers.RegexField(
        r"^[A-Za-zÀ-ÿ' -]+$", min_length=2, max_length=30
    )


def champ_telephone():
    return serializers.RegexField(
        r"^0[1-9][0-9]{8}$",
        error_messages={"invalid": "10 chiffres commençant par 0."},
    )


def champ_code_postal():
    return serializers.RegexField(
        r"^[0-9]{5}$",
        error_messages={"invalid": "5 chiffres attendus."},
    )


def verifier_telephone(valeur, adherent=None):
    autres = Adherent.objects.filter(telephone=valeur)
    if adherent:
        autres = autres.exclude(pk=adherent.pk)
    if autres.exists():
        raise serializers.ValidationError("Ce numéro est déjà utilisé.")
    return valeur


def il_y_a(annees):
    jour = timezone.localdate()
    if jour.month == 2 and jour.day == 29:
        jour = jour.replace(day=28)
    return jour.replace(year=jour.year - annees)


class InscriptionSerializer(serializers.Serializer):
    nom = champ_nom()
    prenom = champ_nom()
    genre = serializers.ChoiceField(choices=GENRES)
    date_naissance = serializers.DateField()
    email = serializers.EmailField(max_length=320)
    mot_de_passe = serializers.CharField(write_only=True, min_length=8)
    telephone = champ_telephone()
    canal_contact_favoris = serializers.ChoiceField(choices=CANAUX)
    code_postal = champ_code_postal()
    ville = serializers.CharField(max_length=45)

    def validate_date_naissance(self, value):
        if not il_y_a(110) < value <= il_y_a(15):
            raise serializers.ValidationError(
                "Il faut avoir entre 15 et 110 ans."
            )
        return value

    def validate_telephone(self, value):
        return verifier_telephone(value)

    def validate_email(self, value):
        if Adherent.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "Un adhérent utilise déjà cette adresse e-mail."
            )

        if UtilisateurWeb.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "Un compte utilise déjà cette adresse e-mail."
            )

        return value

    @transaction.atomic
    def create(self, validated_data):
        mot_de_passe = validated_data.pop("mot_de_passe")

        adherent = Adherent.objects.create(**validated_data)

        return UtilisateurWeb.objects.create(
            email=adherent.email,
            mot_de_passe_hache=make_password(mot_de_passe),
            adherent=adherent,
        )


class ConnexionSerializer(serializers.Serializer):
    email = serializers.EmailField()
    mot_de_passe = serializers.CharField(write_only=True)

    def validate(self, data):
        utilisateur = (
            UtilisateurWeb.objects
            .select_related("adherent")
            .filter(email__iexact=data["email"])
            .first()
        )

        if not utilisateur or not check_password(
            data["mot_de_passe"],
            utilisateur.mot_de_passe_hache,
        ):
            raise serializers.ValidationError(
                "E-mail ou mot de passe incorrect."
            )

        data["utilisateur"] = utilisateur
        return data


class ProfilModificationSerializer(serializers.Serializer):
    prenom = champ_nom()
    nom = champ_nom()
    telephone = champ_telephone()
    code_postal = champ_code_postal()
    ville = serializers.CharField(max_length=45)
    canal_contact_favoris = serializers.ChoiceField(choices=CANAUX)

    def validate_telephone(self, value):
        return verifier_telephone(value, self.instance)

    def update(self, instance, validated_data):
        for champ, valeur in validated_data.items():
            setattr(instance, champ, valeur)
        if validated_data:
            instance.save(update_fields=list(validated_data))
        return instance
