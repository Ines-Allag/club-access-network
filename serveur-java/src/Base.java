import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/**
 * Configuration de la connexion à PostgreSQL.
 * Rien n'est écrit « en dur » : tout est lu dans des variables d'environnement.
 *   - CLUB_DB_HOST      adresse IP ou nom DNS du serveur de BD (défaut : localhost)
 *   - CLUB_DB_PORT      numéro de port (défaut : 5432)
 *   - CLUB_DB_NAME      nom de la base (défaut : clubsport)
 *   - CLUB_DB_USER      login (défaut : club_serveur)
 *   - CLUB_DB_PASSWORD  mot de passe (obligatoire)
 *   - CLUB_DB_SSLMODE   optionnel : disable | prefer | require | verify-full ...
 *                       (« require » est obligatoire pour une base hébergée comme Neon)
 *   - CLUB_DB_TIMEOUT   optionnel : délai de connexion en secondes (défaut 5 ;
 *                       mettre 15 pour une base hébergée qui se « réveille » après une veille)
 * La bibliothèque est le pilote JDBC PostgreSQL (fichier .jar).
 */
final class Base {

    static final String HOTE         = lire("CLUB_DB_HOST", "localhost");
    static final String PORT         = lire("CLUB_DB_PORT", "5432");
    static final String NOM          = lire("CLUB_DB_NAME", "clubsport");
    static final String UTILISATEUR  = lire("CLUB_DB_USER", "club_serveur");
    static final String MOT_DE_PASSE = lire("CLUB_DB_PASSWORD", null);
    static final String SSLMODE      = lire("CLUB_DB_SSLMODE", null);
    static final String DELAI        = lire("CLUB_DB_TIMEOUT", "5");

    private Base() { }

    private static String lire(String nom, String defaut) {
        String v = System.getenv(nom);
        return (v == null || v.isBlank()) ? defaut : v;
    }

    static String url() {
        int connexion = Integer.parseInt(DELAI);
        StringBuilder u = new StringBuilder("jdbc:postgresql://" + HOTE + ":" + PORT + "/" + NOM
                + "?connectTimeout=" + connexion + "&socketTimeout=" + Math.max(10, 2 * connexion));
        if (SSLMODE != null) {
            u.append("&sslmode=").append(SSLMODE);
        }
        return u.toString();
    }

    /** Étape 1 : ouverture d'une connexion. L'appelant la ferme (étape 5) avec try-with-resources. */
        static Connection ouvrir() throws SQLException {
        Connection cx = DriverManager.getConnection(url(), UTILISATEUR, MOT_DE_PASSE);
        try (java.sql.Statement st = cx.createStatement()) {
            st.execute("SET TIME ZONE 'Europe/Paris'");
        } catch (SQLException e) {
            cx.close();
            throw e;
        }
        return cx;
    }
}
