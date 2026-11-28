import secrets
import string

from django.db import models

# Les tables existent déjà (scripts SQL du dossier bdd).
# managed = False : Django les utilise sans les créer ni les modifier.


def nouvel_id_adherent():
    """Identifiant de 12 caractères alphanumériques (CHAR(12))."""
    alphabet = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(12))


class Adherent(models.Model):
    id_adherent = models.CharField(
        primary_key=True, max_length=12, default=nouvel_id_adherent
    )
    nom = models.CharField(max_length=30)
    prenom = models.CharField(max_length=30)
    genre = models.CharField(max_length=1)
    date_naissance = models.DateField()
    email = models.EmailField(max_length=320, unique=True)
    telephone = models.CharField(max_length=10, unique=True)
    canal_contact_favoris = models.CharField(max_length=20)
    code_postal = models.CharField(max_length=5)
    ville = models.CharField(max_length=45)
    certif_medical_exp = models.DateField(null=True, blank=True)
    photo = models.BinaryField(null=True, blank=True)
    etat_badge = models.CharField(max_length=30, default="Actif")
    statut_admin = models.CharField(max_length=30, default="actif")
    fin_penalite = models.DateField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = "adherent"

    def __str__(self):
        return f"{self.prenom} {self.nom}"


class UtilisateurWeb(models.Model):
    id_utilisateur = models.AutoField(primary_key=True)
    email = models.EmailField(max_length=320, unique=True)
    mot_de_passe_hache = models.CharField(max_length=128)
    adherent = models.OneToOneField(
        Adherent,
        on_delete=models.CASCADE,
        related_name="utilisateur_web",
        db_column="id_adherent",
    )

    class Meta:
        managed = False
        db_table = "utilisateur_web"

    @property
    def is_authenticated(self):
        return True

    def __str__(self):
        return self.email


class Coach(models.Model):
    id_pers = models.IntegerField(primary_key=True)
    nom = models.CharField(max_length=30)
    prenom = models.CharField(max_length=30)
    telephone = models.CharField(max_length=10)
    email = models.EmailField(max_length=320, unique=True)
    date_embauche = models.DateField()
    photo = models.BinaryField(null=True, blank=True)
    specialite = models.CharField(max_length=100)
    date_certif = models.DateField()
    niveau_experience = models.CharField(max_length=100)

    class Meta:
        managed = False
        db_table = "coach"

    def __str__(self):
        return f"{self.prenom} {self.nom}"


class Salle(models.Model):
    id_salle = models.AutoField(primary_key=True)
    nom_salle = models.CharField(max_length=30, unique=True)
    type_salle = models.CharField(max_length=50)
    capacite = models.PositiveIntegerField()
    superficie = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        managed = False
        db_table = "salle"

    def __str__(self):
        return self.nom_salle


class Cours(models.Model):
    id_cours = models.AutoField(primary_key=True)
    nom = models.CharField(max_length=50, unique=True)
    jour_semaine = models.CharField(max_length=20)
    niveau = models.CharField(max_length=50)
    capacite_max = models.PositiveIntegerField()

    class Meta:
        managed = False
        db_table = "cours"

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

    class Meta:
        managed = False
        db_table = "seance"

    def __str__(self):
        return f"Séance {self.id_seance} — {self.date_seance}"


class Programmer(models.Model):
    # Clé primaire = id_seance : un seul cours par séance.
    seance = models.OneToOneField(
        Seance,
        on_delete=models.CASCADE,
        db_column="id_seance",
        primary_key=True,
    )
    cours = models.ForeignKey(
        Cours,
        on_delete=models.CASCADE,
        db_column="id_cours",
    )

    class Meta:
        managed = False
        db_table = "programmer"


class Reservation(models.Model):
    pk = models.CompositePrimaryKey("seance_id", "adherent_id")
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

    class Meta:
        managed = False
        db_table = "reserver"


class Abonnement(models.Model):
    id_abonnement = models.AutoField(primary_key=True)
    type_abonnement = models.CharField(max_length=20)
    date_debut = models.DateField()
    date_fin = models.DateField()
    statut = models.CharField(max_length=20, default="actif")
    delai_grace_jours = models.IntegerField(default=7)
    date_paiement = models.DateField()
    montant = models.DecimalField(max_digits=10, decimal_places=2)
    mode_paiement = models.CharField(max_length=20)
    adherent = models.ForeignKey(
        Adherent,
        on_delete=models.CASCADE,
        db_column="id_adherent",
        related_name="abonnements",
    )

    class Meta:
        managed = False
        db_table = "abonnement"


class EntreprisePartenaire(models.Model):
    id_entreprise = models.CharField(primary_key=True, max_length=9)
    nom = models.CharField(max_length=30)
    echeance_partenariat = models.DateField()

    class Meta:
        managed = False
        db_table = "entreprise_partenaire"


class AdherentEntreprise(models.Model):
    adherent = models.OneToOneField(
        Adherent,
        on_delete=models.CASCADE,
        db_column="id_adherent",
        primary_key=True,
        related_name="lien_entreprise",
    )
    type_contrat = models.CharField(max_length=20)
    expiration_eligibilite = models.DateField(null=True, blank=True)
    entreprise = models.ForeignKey(
        EntreprisePartenaire,
        on_delete=models.PROTECT,
        db_column="id_entreprise",
    )

    class Meta:
        managed = False
        db_table = "adherent_entreprise"
