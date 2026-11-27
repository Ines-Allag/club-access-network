import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Les requêtes SQL (DML uniquement). TOUT le SQL du serveur est dans cette classe.
 *   Étape 2 : requêtes préparées. Les valeurs passent par des « ? » :
 *             elles ne sont JAMAIS collées dans le texte SQL -> pas d'injection SQL.
 *   Étape 3 : le ResultSet.     Étape 4 : le « fetch » (rs.next()).
 */
final class Requetes {

    // Objets qui représentent ce que la base renvoie
    // (un « record » est une classe de données : Java fabrique seul le constructeur)
    record InfoBorne(int id, boolean active) { }

    record InfoAdherent(String etatBadge, String statutAdmin,
                        LocalDate finPenalite, LocalDate certificatExpire) { }

    record InfoAbonnement(String statut, LocalDate debut, LocalDate fin, int delaiGraceJours) { }

    private Requetes() { }

    private static PreparedStatement preparer(Connection cx, String sql) throws SQLException {
        PreparedStatement ps = cx.prepareStatement(sql);
        ps.setQueryTimeout(5);
        return ps;
    }

    /**
     * La borne existe-t-elle ? Est-elle active ?
     * Ce serveur ne gère que les bornes de CONTRÔLE D'ACCÈS : toute autre borne
     * est traitée comme inconnue (BORNE_INCONNUE).
     */
    static InfoBorne chercherBorne(Connection cx, int idBorne) throws SQLException {
        try (PreparedStatement ps = preparer(cx,
                "SELECT type_borne, statut FROM club.borne WHERE id_borne = ?")) {
            ps.setInt(1, idBorne);
            try (ResultSet rs = ps.executeQuery()) {              // étape 3
                if (!rs.next()) {                                 // étape 4
                    return null;
                }
                if (!"controle_acces".equals(rs.getString("type_borne"))) {
                    return null;
                }
                return new InfoBorne(idBorne, "active".equals(rs.getString("statut")));
            }
        }
    }

    /** L'adhérent existe-t-il ? statut administratif, badge, certificat. */
    static InfoAdherent chercherAdherent(Connection cx, String idAdherent) throws SQLException {
        try (PreparedStatement ps = preparer(cx,
                "SELECT etat_badge, statut_admin, fin_penalite, certif_medical_exp "
              + "FROM club.adherent WHERE id_adherent = ?")) {
            ps.setString(1, idAdherent);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return null;
                }
                return new InfoAdherent(
                        rs.getString("etat_badge"),
                        rs.getString("statut_admin"),
                        rs.getObject("fin_penalite", LocalDate.class),
                        rs.getObject("certif_medical_exp", LocalDate.class));
            }
        }
    }

    /** Les abonnements de l'adhérent (c'est Regles qui décide lequel est valable). */
    static List<InfoAbonnement> chercherAbonnements(Connection cx, String idAdherent) throws SQLException {
        List<InfoAbonnement> liste = new ArrayList<>();
        try (PreparedStatement ps = preparer(cx,
                "SELECT statut, date_debut, date_fin, delai_grace_jours "
              + "FROM club.abonnement WHERE id_adherent = ?")) {
            ps.setString(1, idAdherent);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    liste.add(new InfoAbonnement(
                            rs.getString("statut"),
                            rs.getObject("date_debut", LocalDate.class),
                            rs.getObject("date_fin", LocalDate.class),
                            rs.getInt("delai_grace_jours")));
                }
            }
        }
        return liste;
    }

    /** Heure d'entrée de la session de présence ouverte, ou null s'il n'y en a pas. */
    static LocalDateTime entreeSessionOuverte(Connection cx, String idAdherent) throws SQLException {
        try (PreparedStatement ps = preparer(cx,
                "SELECT date_heure_entree FROM club.presence "
              + "WHERE id_adherent = ? AND date_heure_sortie IS NULL "
              + "ORDER BY date_heure_entree DESC LIMIT 1")) {
            ps.setString(1, idAdherent);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? rs.getObject(1, LocalDateTime.class) : null;
            }
        }
    }

    /** ÉCRITURE : ouvre une session de présence. Retourne false si une session est déjà ouverte. */
    static boolean ouvrirPresence(Connection cx, String idAdherent, LocalDateTime entree,
                                  boolean delaiGrace) throws SQLException {
        try (PreparedStatement ps = preparer(cx,
                "INSERT INTO club.presence (id_adherent, date_heure_entree, delai_grace_utilise) "
              + "VALUES (?, ?, ?)")) {
            ps.setString(1, idAdherent);
            ps.setObject(2, entree);
            ps.setBoolean(3, delaiGrace);
            ps.executeUpdate();
            return true;
        } catch (SQLException e) {
            if ("23505".equals(e.getSQLState())) {   // violation d'unicité : déjà dans le club
                return false;
            }
            throw e;
        }
    }

    /** ÉCRITURE : ferme la session ouverte. Retourne false s'il n'y en avait pas. */
    static boolean cloturerPresence(Connection cx, String idAdherent, LocalDateTime sortie) throws SQLException {
        try (PreparedStatement ps = preparer(cx,
                "UPDATE club.presence SET date_heure_sortie = ? "
              + "WHERE id_adherent = ? AND date_heure_sortie IS NULL AND date_heure_entree < ?")) {
            ps.setObject(1, sortie);
            ps.setString(2, idAdherent);
            ps.setObject(3, sortie);
            return ps.executeUpdate() == 1;
        }
    }

    /** Étage : l'adhérent a-t-il une séance réservée sur le créneau en cours ? */
    static boolean aReservationSurCreneau(Connection cx, String idAdherent, LocalDateTime maintenant)
            throws SQLException {
        try (PreparedStatement ps = preparer(cx,
                "SELECT 1 FROM club.reserver r "
              + "JOIN club.seance s ON s.id_seance = r.id_seance "
              + "WHERE r.id_adherent = ? AND r.statut::text IN ('confirmée', 'présente') "
              + "AND (s.date_seance + s.heure_debut) - (? * INTERVAL '1 minute') <= CAST(? AS timestamp) "
              + "AND CAST(? AS timestamp) <= (s.date_seance + s.heure_fin) "
              + "LIMIT 1")) {
            ps.setString(1, idAdherent);
            ps.setInt(2, Regles.MINUTES_AVANT_SEANCE);
            ps.setObject(3, maintenant);
            ps.setObject(4, maintenant);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }
}
