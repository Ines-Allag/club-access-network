import java.sql.*;

/**
 * Petit outil de test (ne fait pas partie du serveur) : execute du SQL sur la base.
 * Sans argument : affiche les colonnes des tables utilisees et les valeurs des ENUM.
 * Avec argument : execute la requete donnee.
 * Utilise les memes variables d'environnement CLUB_DB_* que le serveur.
 */
public class Voir {

    public static void main(String[] args) throws SQLException {
        String hote = System.getenv("CLUB_DB_HOST");
        String base = System.getenv("CLUB_DB_NAME");
        String user = System.getenv("CLUB_DB_USER");
        String mdp = System.getenv("CLUB_DB_PASSWORD");
        if (hote == null || base == null || user == null || mdp == null) {
            System.out.println("Definis d'abord CLUB_DB_HOST, CLUB_DB_NAME, CLUB_DB_USER et CLUB_DB_PASSWORD.");
            return;
        }
        String url = "jdbc:postgresql://" + hote + ":5432/" + base + "?sslmode=require&connectTimeout=15";
        try (Connection cx = DriverManager.getConnection(url, user, mdp)) {
            if (args.length > 0) {
                executer(cx, String.join(" ", args));
            } else {
                executer(cx, "SELECT table_schema, table_name, column_name, udt_name, is_nullable, "
                        + "column_default IS NOT NULL AS a_defaut FROM information_schema.columns "
                        + "WHERE table_schema NOT IN ('pg_catalog','information_schema') "
                        + "ORDER BY table_schema, table_name, ordinal_position");
                executer(cx, "SELECT t.typname, string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder) AS valeurs "
                        + "FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid GROUP BY t.typname ORDER BY 1");
            }
        }
    }

    private static void executer(Connection cx, String sql) throws SQLException {
        try (Statement st = cx.createStatement()) {
            if (!st.execute(sql)) {
                System.out.println("Lignes modifiees : " + st.getUpdateCount());
                return;
            }
            try (ResultSet rs = st.getResultSet()) {
                ResultSetMetaData m = rs.getMetaData();
                StringBuilder titre = new StringBuilder();
                for (int i = 1; i <= m.getColumnCount(); i++) {
                    titre.append(i > 1 ? " | " : "").append(m.getColumnLabel(i));
                }
                System.out.println();
                System.out.println(titre);
                int n = 0;
                while (rs.next()) {
                    StringBuilder ligne = new StringBuilder();
                    for (int i = 1; i <= m.getColumnCount(); i++) {
                        ligne.append(i > 1 ? " | " : "").append(rs.getString(i));
                    }
                    System.out.println(ligne);
                    n++;
                }
                System.out.println("(" + n + " lignes)");
            }
        }
    }
}