from pathlib import Path

from django.conf import settings
from django.core.exceptions import SuspiciousFileOperation
from django.utils import timezone
from django.utils.text import get_valid_filename

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .views_abonnements import ajouter_mois

TAILLE_MAX = 5 * 1024 * 1024        # 5 Mo

# extension : premiers octets attendus dans le fichier
SIGNATURES = {
    ".pdf": b"%PDF-",
    ".jpg": b"\xff\xd8\xff",
    ".jpeg": b"\xff\xd8\xff",
    ".png": b"\x89PNG\r\n\x1a\n",
}


def dossier_de(adherent):
    # Dossier privé : les fichiers ne sont accessibles par aucune adresse web.
    return Path(settings.BASE_DIR) / "certificats" / adherent.pk


def donnees_certificat(adherent):
    dossier = dossier_de(adherent)
    fichiers = sorted(dossier.iterdir()) if dossier.is_dir() else []
    fichier = fichiers[0].name if fichiers else None
    date = adherent.certif_medical_exp

    if date and date >= timezone.localdate():
        statut = "valide"
    elif fichier and not date:
        statut = "en_attente"
    else:
        statut = "manquant"

    return {
        "certificat": {
            "statut": statut,
            "fichier": fichier,
            "date_validite": date.isoformat() if date else None,
        }
    }


def refus(message):
    return Response({"file": [message]}, status=400)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def certificat(request):
    adherent = request.user.adherent

    if request.method == "GET":
        return Response(donnees_certificat(adherent))

    fichier = request.FILES.get("file")

    if not fichier:
        return refus("Aucun fichier envoyé.")
    if fichier.size > TAILLE_MAX:
        return refus("Le fichier dépasse 5 Mo.")

    chemin = Path(fichier.name)
    extension = chemin.suffix.lower()
    signature = SIGNATURES.get(extension)
    debut = fichier.read(8)
    fichier.seek(0)

    # On vérifie le contenu, pas seulement le nom du fichier.
    if not signature or not debut.startswith(signature):
        return refus("Format accepté : PDF, JPG ou PNG.")

    try:
        base = get_valid_filename(chemin.stem)[:80]
    except SuspiciousFileOperation:
        base = "certificat"

    dossier = dossier_de(adherent)
    dossier.mkdir(parents=True, exist_ok=True)

    # Un seul certificat par adhérent.
    for ancien in dossier.iterdir():
        ancien.unlink()

    with open(dossier / f"{base}{extension}", "wb") as destination:
        for morceau in fichier.chunks():
            destination.write(morceau)

    adherent.certif_medical_exp = ajouter_mois(timezone.localdate(), 12)
    adherent.save(update_fields=["certif_medical_exp"])

    return Response(donnees_certificat(adherent))
