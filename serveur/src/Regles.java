import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Règles métier du club. Classe « pure » : ni réseau, ni SQL.
 * Elle travaille sur les objets renvoyés par Requetes.
 */
final class Regles {

    /** Accès à l'étage autorisé dès 30 min avant le début de la séance. */
    static final int MINUTES_AVANT_SEANCE = 30;

    enum EtatAbonnement { VALIDE, DELAI_GRACE, REFUSE }

    private Regles() { }

    /**
     * L'heure « actuelle » du serveur.
     * Pour les tests, on peut la figer :  -Dclub.maintenant=2026-10-12T17:50:00
     */
    static LocalDateTime maintenant() {
        String fige = System.getProperty("club.maintenant");
        if (fige != null && !fige.isBlank()) {
            return LocalDateTime.parse(fige);
        }
        return LocalDateTime.now().withNano(0);
    }

    /** Quel est l'état des abonnements de l'adhérent à la date donnée ? */
    static EtatAbonnement evaluerAbonnement(List<Requetes.InfoAbonnement> abonnements, LocalDate aujourdhui) {
        EtatAbonnement meilleur = EtatAbonnement.REFUSE;
        for (Requetes.InfoAbonnement a : abonnements) {
            if (a.statut().equals("suspendu") || aujourdhui.isBefore(a.debut())) {
                continue;                                   // suspendu ou pas encore démarré
            }
            if (a.statut().equals("actif") && !aujourdhui.isAfter(a.fin())) {
                return EtatAbonnement.VALIDE;               // en cours de validité
            }
            if (aujourdhui.isAfter(a.fin())
                    && !aujourdhui.isAfter(a.fin().plusDays(a.delaiGraceJours()))) {
                meilleur = EtatAbonnement.DELAI_GRACE;      // expiré mais dans le délai de grâce
            }
        }
        return meilleur;
    }

    /** Badge non actif, adhérent banni ou pénalité en cours -> refus « statut_admin ». */
    static boolean refuseParStatutAdmin(Requetes.InfoAdherent a, LocalDate aujourdhui) {
        if (!"Actif".equals(a.etatBadge())) {
            return true;
        }
        return switch (a.statutAdmin()) {
            case "banni"    -> true;
            case "pénalisé" -> a.finPenalite() == null || !aujourdhui.isAfter(a.finPenalite());
            default         -> false;                       // « actif »
        };
    }

    /** Certificat médical absent ou expiré. */
    static boolean certificatInvalide(Requetes.InfoAdherent a, LocalDate aujourdhui) {
        return a.certificatExpire() == null || aujourdhui.isAfter(a.certificatExpire());
    }
}
