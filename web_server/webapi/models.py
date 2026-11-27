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