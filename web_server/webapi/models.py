from django.db import models


class Adherent(models.Model):
    id_adherent = models.AutoField(primary_key=True)

    nom = models.CharField(max_length=100)
    prenom = models.CharField(max_length=100)
    genre = models.CharField(max_length=30)
    date_naissance = models.DateField()

    email = models.EmailField(unique=True)
    telephone = models.CharField(max_length=20, blank=True)
    canal_contact_favoris = models.CharField(max_length=30, blank=True)

    code_postal = models.CharField(max_length=10, blank=True)
    ville = models.CharField(max_length=100, blank=True)

    certif_medical_exp = models.DateField(null=True, blank=True)
    photo = models.CharField(max_length=255, blank=True)

    etat_badge = models.CharField(max_length=30, blank=True)
    statut_admin = models.BooleanField(default=False)
    fin_penalite = models.DateField(null=True, blank=True)

    def __str__(self):
        return f"{self.prenom} {self.nom}"


class UtilisateurWeb(models.Model):
    id_utilisateur = models.AutoField(primary_key=True)

    email = models.EmailField(unique=True)
    mot_de_passe_hache = models.CharField(max_length=128)

    adherent = models.OneToOneField(
        Adherent,
        on_delete=models.CASCADE,
        related_name="utilisateur_web",
        db_column="id_adherent",
    )

    @property
    def is_authenticated(self):
        return True

    def __str__(self):
        return self.email


class Coach(models.Model):
    id_pers = models.AutoField(primary_key=True)

    nom = models.CharField(max_length=100)
    prenom = models.CharField(max_length=100)
    telephone = models.CharField(max_length=20)
    email = models.EmailField()
    date_embauche = models.DateField()
    photo = models.CharField(max_length=255, blank=True)
    specialite = models.CharField(max_length=100)
    date_certif = models.DateField()
    niveau_experience = models.CharField(max_length=100)

    def __str__(self):
        return f"{self.prenom} {self.nom}"


class Salle(models.Model):
    id_salle = models.AutoField(primary_key=True)

    nom_salle = models.CharField(max_length=100)
    type_salle = models.CharField(max_length=50)
    capacite = models.PositiveIntegerField()
    superficie = models.FloatField()

    def __str__(self):
        return self.nom_salle


class Cours(models.Model):
    id_cours = models.AutoField(primary_key=True)

    nom = models.CharField(max_length=100)
    jour_semaine = models.CharField(max_length=20)
    niveau = models.CharField(max_length=50)
    capacite_max = models.PositiveIntegerField()

    def __str__(self):
        return self.nom


class Seance(models.Model):
    id_seance = models.AutoField(primary_key=True)

    date_seance = models.DateField()
    heure_debut = models.TimeField()
    heure_fin = models.TimeField()

    salle = models.ForeignKey(
        Salle,
        on_delete=models.PROTECT,
        db_column="id_salle",
        related_name="seances",
    )

    coach = models.ForeignKey(
        Coach,
        on_delete=models.PROTECT,
        db_column="id_coach",
        related_name="seances",
    )

    cours = models.ManyToManyField(
        Cours,
        through="Programmer",
        related_name="seances",
    )

    def __str__(self):
        return f"Séance {self.id_seance} — {self.date_seance}"


class Programmer(models.Model):
    seance = models.ForeignKey(
        Seance,
        on_delete=models.CASCADE,
        db_column="id_seance",
    )

    cours = models.ForeignKey(
        Cours,
        on_delete=models.CASCADE,
        db_column="id_cours",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["seance", "cours"],
                name="unique_cours_par_seance",
            )
        ]


class Reservation(models.Model):
    id_reservation = models.AutoField(primary_key=True)

    seance = models.ForeignKey(
        Seance,
        on_delete=models.CASCADE,
        db_column="id_seance",
        related_name="reservations",
    )

    adherent = models.ForeignKey(
        Adherent,
        on_delete=models.CASCADE,
        db_column="id_adherent",
        related_name="reservations",
    )

    date_reservation = models.DateTimeField()
    statut = models.CharField(max_length=30)

    def __str__(self):
        return f"Réservation {self.id_reservation}"

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["seance", "adherent"],
                name="unique_reservation_adherent_seance",
            )
        ]