from django.db import transaction
from django.contrib.auth.hashers import make_password, check_password

from rest_framework import serializers

from .models import (
    Adherent,
    UtilisateurWeb,
    Cours,
    Seance,
)


class InscriptionSerializer(serializers.Serializer):
    nom = serializers.CharField(max_length=100)
    prenom = serializers.CharField(max_length=100)
    genre = serializers.CharField(max_length=30)
    date_naissance = serializers.DateField()
    email = serializers.EmailField()
    mot_de_passe = serializers.CharField(
        write_only=True,
        min_length=8,
    )

    telephone = serializers.CharField(
        max_length=20,
        required=False,
        allow_blank=True,
    )
    canal_contact_favoris = serializers.CharField(
        max_length=30,
        required=False,
        allow_blank=True,
    )
    code_postal = serializers.CharField(
        max_length=10,
        required=False,
        allow_blank=True,
    )
    ville = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
    )

    def validate_email(self, value):
        if Adherent.objects.filter(email=value).exists():
            raise serializers.ValidationError(
                "Un adhérent utilise déjà cette adresse e-mail."
            )

        if UtilisateurWeb.objects.filter(email=value).exists():
            raise serializers.ValidationError(
                "Un compte utilise déjà cette adresse e-mail."
            )

        return value

    @transaction.atomic
    def create(self, validated_data):
        mot_de_passe = validated_data.pop("mot_de_passe")

        adherent = Adherent.objects.create(**validated_data)

        utilisateur = UtilisateurWeb.objects.create(
            email=adherent.email,
            mot_de_passe_hache=make_password(mot_de_passe),
            adherent=adherent,
        )

        return utilisateur


class ConnexionSerializer(serializers.Serializer):
    email = serializers.EmailField()
    mot_de_passe = serializers.CharField(write_only=True)

    def validate(self, data):
        email = data["email"]
        mot_de_passe = data["mot_de_passe"]

        try:
            utilisateur = UtilisateurWeb.objects.get(email=email)
        except UtilisateurWeb.DoesNotExist:
            raise serializers.ValidationError(
                "E-mail ou mot de passe incorrect."
            )

        if not check_password(
            mot_de_passe,
            utilisateur.mot_de_passe_hache,
        ):
            raise serializers.ValidationError(
                "E-mail ou mot de passe incorrect."
            )

        data["utilisateur"] = utilisateur
        return data


class CoursSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cours
        fields = [
            "id_cours",
            "nom",
            "jour_semaine",
            "niveau",
            "capacite_max",
        ]


class SeanceSerializer(serializers.ModelSerializer):
    salle = serializers.CharField(
        source="salle.nom_salle",
        read_only=True,
    )
    coach = serializers.SerializerMethodField()
    cours = CoursSerializer(many=True, read_only=True)

    class Meta:
        model = Seance
        fields = [
            "id_seance",
            "date_seance",
            "heure_debut",
            "heure_fin",
            "salle",
            "coach",
            "cours",
        ]

    def get_coach(self, obj):
        return f"{obj.coach.prenom} {obj.coach.nom}"