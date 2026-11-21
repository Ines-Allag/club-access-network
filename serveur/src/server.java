import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Serveur applicatif du Club de Sport  (version finale : borne de type 1, contrôle d'accès).
 *
 * Messages gérés (borne -> serveur)      Réponses possibles du serveur
 * -------------------------------------  ---------------------------------------------
 * IDENTIFIER(idBorne)                    BORNE_OK | BORNE_INCONNUE | BORNE_INACTIVE
 * ACCES(id_adherent)                     ACCES_AUTORISE | DELAI_GRACE_PROPOSE
 *                                        | ACCES_REFUSE(motif=abonnement|statut_admin|certificat)
 * DECISION_DELAI_GRACE(oui|non)          ACCES_AUTORISE_AVERTISSEMENT
 *                                        | ACCES_REFUSE(motif=abonnement)
 * ACCES_ETAGE()                          ETAGE_AUTORISE | ETAGE_VERROUILLE
 * SORTIE(id_adherent, horodatage)        SORTIE_ENREGISTREE(duree)
 *
 * - Les bornes (clients) se connectent en TCP et envoient des messages texte :
 *   une ligne = un message, au format EXACT des diagrammes applicatifs du rapport,
 *   par exemple  ACCES(K82mQ41R09ab)  ->  ACCES_AUTORISE  ou  ACCES_REFUSE(motif=abonnement).
 * - Le serveur traite UN client à la fois (pas de multi-thread : non demandé dans la SAÉ).
 *   Les clients suivants attendent leur tour dans la file d'attente du système.
 * - Pour répondre, le serveur interroge PostgreSQL via JDBC, en 5 étapes :
 *     1) ouverture d'une connexion
 *     2) requêtes DML préparées (essentiellement SELECT)
 *     3) réponse de la base sous forme de « ResultSet »
 *     4) traitement de la réponse (« fetch » : rs.next())
 *     5) fermeture de la connexion (libération de la ressource)
 *
 * Compilation : javac -encoding UTF-8 -d out src\Serveur.java
 * Lancement   : voir README.md
 */
public class Serveur {

    // ------------------------------------------------------------------
    // 0) Réglages
    // ------------------------------------------------------------------
    static final int PORT_PAR_DEFAUT = 9000;          // port d'écoute par défaut, modifiable : java Serveur 9100
    static final int FILE_ATTENTE_SYSTEME = 10;       // clients pouvant attendre leur tour

    // --- Protection contre les clients malveillants ou défaillants ---
    static final int TAILLE_MAX_LIGNE   = 1024;       // octets max par message (anti-débordement de buffer)
    static final int DELAI_AVANT_IDENT  = 15_000;     // ms laissées pour envoyer IDENTIFIER
    static final int DELAI_INACTIVITE   = 30_000;     // ms de silence tolérées ensuite
    static final int DELAI_LIGNE_MAX    = 5_000;      // ms max pour finir d'écrire UNE ligne
    static final int DUREE_SESSION_MAX  = 300_000;    // ms : durée maximale d'une connexion
    static final int MAX_COMMANDES      = 100;        // messages max par connexion
    static final int MAX_ERREURS        = 10;         // erreurs max avant déconnexion

    // --- Règles métier ---
    static final int MINUTES_AVANT_SEANCE = 30;       // accès à l'étage autorisé dès 30 min avant le début de la séance

    // Format EXACT des diagrammes applicatifs :  NOM(argument1, argument2)   ou   NOM()
    static final Pattern MOTIF_COMMANDE    = Pattern.compile("^([A-Za-z_]+)\\s*\\((.*)\\)$");
    // Ancien format « NOM argument » : refusé, sauf si on met ACCEPTER_FORMAT_ESPACE à true
    static final boolean ACCEPTER_FORMAT_ESPACE = false;
    static final Pattern MOTIF_COMMANDE_ESPACE = Pattern.compile("^([A-Za-z_]+)(?:\\s+(.*))?$");
    static final Pattern MOTIF_ID_ADHERENT = Pattern.compile("^[A-Za-z0-9]{12}$");
    static final Pattern MOTIF_ID_BORNE    = Pattern.compile("^[0-9]{1,9}$");

    // ------------------------------------------------------------------
    // 1) Éléments de connexion à la base de données
    //    (lus dans des variables d'environnement : rien n'est écrit « en dur »)
    //      - bibliothèque : le pilote JDBC PostgreSQL (fichier .jar), qui parle le
    //        protocole PostgreSQL sur TCP/IP
    //      - adresse IP ou nom DNS du serveur de BD
    //      - numéro de port (5432 par défaut)
    //      - nom de la BD
    //      - login et mot de passe
    // ------------------------------------------------------------------
    static final class Base {
        static final String HOTE         = lire("CLUB_DB_HOST", "localhost");
        static final String PORT         = lire("CLUB_DB_PORT", "5432");
        static final String NOM          = lire("CLUB_DB_NAME", "clubsport");
        static final String UTILISATEUR  = lire("CLUB_DB_USER", "club_serveur");
        static final String MOT_DE_PASSE = lire("CLUB_DB_PASSWORD", null);

        private static String lire(String nom, String defaut) {
            String v = System.getenv(nom);
            return (v == null || v.isBlank()) ? defaut : v;
        }

        static String url() {
            return "jdbc:postgresql://" + HOTE + ":" + PORT + "/" + NOM
                    + "?connectTimeout=5&socketTimeout=10";
        }

        /** Étape 1 : ouverture d'une connexion. L'appelant la ferme (étape 5) avec try-with-resources. */
        static Connection ouvrir() throws SQLException {
            return DriverManager.getConnection(url(), UTILISATEUR, MOT_DE_PASSE);
        }
    }

    // ------------------------------------------------------------------
    // 2) Le temps : l'heure « actuelle » du serveur.
    //    Pour les tests, on peut la figer :  -Dclub.maintenant=2026-10-12T17:50:00
    // ------------------------------------------------------------------
    static LocalDateTime maintenant() {
        String fige = System.getProperty("club.maintenant");
        if (fige != null && !fige.isBlank()) {
            return LocalDateTime.parse(fige);
        }
        return LocalDateTime.now().withNano(0);
    }

    // ------------------------------------------------------------------
    // 3) Objets qui représentent ce que la base nous renvoie
    //    (un « record » est une classe de données : Java fabrique seul le constructeur)
    // ------------------------------------------------------------------
    enum EtatAbonnement { VALIDE, DELAI_GRACE, REFUSE }

    record InfoBorne(int id, boolean active) { }

    record InfoAdherent(String etatBadge, String statutAdmin,
                        LocalDate finPenalite, LocalDate certificatExpire) { }

    record InfoAbonnement(String statut, LocalDate debut, LocalDate fin, int delaiGraceJours) { }

    // ------------------------------------------------------------------
    // 4) Les requêtes SQL (DML uniquement). TOUT le SQL est dans cette classe.
    //    Étape 2 : requêtes préparées. Les valeurs passent par des « ? » :
    //    elles ne sont JAMAIS collées dans le texte SQL -> pas d'injection SQL.
    //    Étape 3 : le ResultSet.  Étape 4 : le « fetch » (rs.next()).
    // ------------------------------------------------------------------
    static final class Requetes {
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

        /** Les abonnements de l'adhérent (c'est Java qui décide lequel est valable). */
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
                  + "WHERE r.id_adherent = ? AND r.statut IN ('confirmée', 'présente') "
                  + "AND (s.date_seance + s.heure_debut) - (? * INTERVAL '1 minute') <= CAST(? AS timestamp) "
                  + "AND CAST(? AS timestamp) <= (s.date_seance + s.heure_fin) "
                  + "LIMIT 1")) {
                ps.setString(1, idAdherent);
                ps.setInt(2, MINUTES_AVANT_SEANCE);
                ps.setObject(3, maintenant);
                ps.setObject(4, maintenant);
                try (ResultSet rs = ps.executeQuery()) {
                    return rs.next();
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // 5) Les règles métier (pures : pas de réseau, pas de SQL)
    // ------------------------------------------------------------------

    /** Quel est l'état des abonnements de l'adhérent à la date donnée ? */
    static EtatAbonnement evaluerAbonnement(List<InfoAbonnement> abonnements, LocalDate aujourdhui) {
        EtatAbonnement meilleur = EtatAbonnement.REFUSE;
        for (InfoAbonnement a : abonnements) {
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
    static boolean refuseParStatutAdmin(InfoAdherent a, LocalDate aujourdhui) {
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
    static boolean certificatInvalide(InfoAdherent a, LocalDate aujourdhui) {
        return a.certificatExpire() == null || aujourdhui.isAfter(a.certificatExpire());
    }

    // ------------------------------------------------------------------
    // 6) Le traitement d'UNE connexion (une instance de Session par client)
    // ------------------------------------------------------------------
    static class Session {
        private final Socket socket;
        private InputStream entree;
        private OutputStream sortie;
        private long finSession;                          // heure limite de la connexion (ms)

        // état de la conversation avec CE client
        private InfoBorne borne = null;                   // rempli par IDENTIFIER
        private String enAttenteDelaiGrace = null;        // adhérent à qui on a proposé le délai de grâce
        private String adherentCourant = null;            // adhérent dont l'accès vient d'être autorisé
        private int nbErreurs = 0;

        Session(Socket socket) {
            this.socket = socket;
        }

        /** Sert ce client jusqu'à sa déconnexion. Ne lance jamais d'exception réseau vers l'extérieur. */
        void servir() {
            String client = socket.getRemoteSocketAddress().toString();
            log("connexion de " + client);
            finSession = System.currentTimeMillis() + DUREE_SESSION_MAX;
            try {
                entree = new BufferedInputStream(socket.getInputStream());
                sortie = socket.getOutputStream();

                int nbCommandes = 0;
                while (true) {
                    String ligne;
                    try {
                        ligne = lireLigne();
                    } catch (LigneTropLongueException e) {
                        log("ligne trop longue : client déconnecté");
                        repondre("ERREUR(ligne_trop_longue)");
                        viderEntree();
                        break;
                    }
                    if (ligne == null) {
                        log("le client a fermé la connexion");
                        break;
                    }
                    ligne = ligne.trim();
                    if (ligne.isEmpty()) {
                        continue;
                    }
                    if (++nbCommandes > MAX_COMMANDES) {
                        repondre("ERREUR(trop_de_commandes)");
                        break;
                    }
                    log("<- " + ligne);
                    boolean continuer;
                    try {
                        continuer = traiter(ligne);
                    } catch (SQLException e) {
                        log("erreur base de données : " + e.getMessage());
                        repondre("ERREUR(serveur_indisponible)");   // aucun détail technique pour le client
                        continuer = true;
                    }
                    if (!continuer || nbErreurs >= MAX_ERREURS) {
                        break;
                    }
                }
            } catch (SocketTimeoutException e) {
                log("délai dépassé : client déconnecté (" + e.getMessage() + ")");
            } catch (SocketException e) {
                log("déconnexion brutale du client : " + e.getMessage());     // connexion coupée / réinitialisée
            } catch (IOException e) {
                log("erreur réseau : " + e.getMessage());
            }
            log("connexion fermée (" + client + ")");
        }

        static class LigneTropLongueException extends IOException {
            private static final long serialVersionUID = 1L;
        }

        /**
         * Avant de fermer après une faute du client : on dit « j'ai fini de parler »
         * (le message d'erreur part), puis on jette ce qu'il continue d'envoyer, pendant un temps limité.
         * Sans cela, la fermeture brutale peut effacer notre message d'erreur chez lui.
         */
        private void viderEntree() {
            try {
                socket.shutdownOutput();
                socket.setSoTimeout(300);
                byte[] poubelle = new byte[4096];
                int total = 0;
                while (total < 65536) {
                    int n = entree.read(poubelle);
                    if (n < 0) {
                        break;
                    }
                    total += n;
                }
            } catch (IOException ignore) {
                // peu importe : on ferme de toute façon
            }
        }

        /**
         * Lit UNE ligne, avec des protections :
         *  - jamais plus de TAILLE_MAX_LIGNE octets en mémoire (on BORNE la lecture),
         *  - délai d'inactivité (plus court tant que la borne n'est pas identifiée),
         *  - une fois la ligne commencée, elle doit être terminée en DELAI_LIGNE_MAX ms,
         *  - la connexion entière ne dure pas plus de DUREE_SESSION_MAX ms.
         * Retourne null si le client a fermé la connexion (une ligne incomplète est abandonnée).
         */
        private String lireLigne() throws IOException {
            ByteArrayOutputStream tampon = new ByteArrayOutputStream();
            int inactivite = (borne == null) ? DELAI_AVANT_IDENT : DELAI_INACTIVITE;
            boolean commence = false;
            long limiteLigne = 0;
            while (true) {
                long resteSession = finSession - System.currentTimeMillis();
                if (resteSession <= 0) {
                    throw new SocketTimeoutException("durée maximale de connexion atteinte");
                }
                long attente = Math.min(inactivite, resteSession);
                if (commence) {
                    long resteLigne = limiteLigne - System.currentTimeMillis();
                    if (resteLigne <= 0) {
                        throw new SocketTimeoutException("ligne trop lente à arriver");
                    }
                    attente = Math.min(attente, resteLigne);
                }
                socket.setSoTimeout((int) attente);
                int c = entree.read();
                if (c == -1) {
                    if (commence) {
                        log("ligne incomplète abandonnée (le client est parti en cours d'envoi)");
                    }
                    return null;
                }
                if (c == '\n') {
                    return tampon.toString(StandardCharsets.UTF_8);
                }
                if (!commence) {
                    commence = true;
                    limiteLigne = System.currentTimeMillis() + DELAI_LIGNE_MAX;
                }
                if (c != '\r') {
                    if (tampon.size() >= TAILLE_MAX_LIGNE) {
                        throw new LigneTropLongueException();
                    }
                    tampon.write(c);
                }
            }
        }

        /** Envoie une ligne au client. */
        private void repondre(String message) throws IOException {
            log("-> " + message);
            if (message.startsWith("ERREUR")) {
                nbErreurs++;
            }
            sortie.write((message + "\n").getBytes(StandardCharsets.UTF_8));
            sortie.flush();
        }

        /**
         * Analyse une commande. Retourne false pour fermer la connexion.
         * Le format attendu est celui des diagrammes applicatifs du rapport :
         *     IDENTIFIER(idBorne)    ACCES(id_adherent)    ACCES_ETAGE()
         *     DECISION_DELAI_GRACE(oui)    SORTIE(id_adherent, horodatage)
         * Les espaces autour des parenthèses et des virgules sont tolérés.
         */
        private boolean traiter(String ligne) throws IOException, SQLException {
            String commande;
            String[] args;
            Matcher m = MOTIF_COMMANDE.matcher(ligne);
            if (m.matches()) {
                commande = m.group(1).toUpperCase(Locale.ROOT);
                String interieur = m.group(2).trim();
                args = interieur.isEmpty() ? new String[0] : interieur.split(",", -1);
                for (int i = 0; i < args.length; i++) {
                    args[i] = args[i].trim();
                }
            } else if (ACCEPTER_FORMAT_ESPACE && MOTIF_COMMANDE_ESPACE.matcher(ligne).matches()) {
                Matcher e = MOTIF_COMMANDE_ESPACE.matcher(ligne);
                e.matches();
                commande = e.group(1).toUpperCase(Locale.ROOT);
                String reste = e.group(2) == null ? "" : e.group(2).trim();
                args = reste.isEmpty() ? new String[0] : reste.split("[\\s,]+");
            } else {
                repondre("ERREUR(syntaxe)");
                return true;
            }

            if (commande.equals("IDENTIFIER")) {
                return traiterIdentifier(args);
            }
            // Toute autre commande exige d'avoir été identifié d'abord
            if (borne == null) {
                repondre("ERREUR(identification_requise)");
                return true;
            }
            switch (commande) {
                case "ACCES":
                    return traiterAcces(args);
                case "DECISION_DELAI_GRACE":
                    return traiterDecisionDelaiGrace(args);
                case "ACCES_ETAGE":
                    return traiterAccesEtage(args);
                case "SORTIE":
                    return traiterSortie(args);
                default:
                    repondre("ERREUR(commande_inconnue)");
                    return true;
            }
        }

        // ---------------- IDENTIFIER idBorne ----------------
        private boolean traiterIdentifier(String[] args) throws IOException, SQLException {
            if (args.length != 1 || !MOTIF_ID_BORNE.matcher(args[0]).matches()) {
                repondre("ERREUR(syntaxe)");
                return true;
            }
            if (borne != null) {
                repondre("ERREUR(sequence)");               // déjà identifiée
                return true;
            }
            InfoBorne b;
            try (Connection cx = Base.ouvrir()) {          // étape 1 ... étape 5 (fermeture automatique)
                b = Requetes.chercherBorne(cx, Integer.parseInt(args[0]));
            }
            if (b == null) {
                repondre("BORNE_INCONNUE");
                return false;                              // plus rien à faire : on ferme
            }
            if (!b.active()) {
                repondre("BORNE_INACTIVE");
                return false;
            }
            borne = b;
            repondre("BORNE_OK");
            return true;
        }

        // ---------------- ACCES id_adherent (borne 1) ----------------
        private boolean traiterAcces(String[] args) throws IOException, SQLException {
            adherentCourant = null;                        // une nouvelle demande annule la précédente
            enAttenteDelaiGrace = null;
            if (!verifierIdAdherent(args, 1)) {
                return true;
            }
            String id = args[0];
            LocalDate aujourdhui = maintenant().toLocalDate();

            try (Connection cx = Base.ouvrir()) {          // étape 1 ... étape 5 (fermeture automatique)
                InfoAdherent a = Requetes.chercherAdherent(cx, id);
                if (a == null) {
                    repondre("ACCES_REFUSE(motif=adherent_inconnu)");
                    return true;
                }
                // Les vérifications s'enchaînent dans l'ordre du rapport :
                // abonnement, statut administratif, certificat.
                EtatAbonnement etat = evaluerAbonnement(Requetes.chercherAbonnements(cx, id), aujourdhui);
                if (etat == EtatAbonnement.REFUSE) {
                    repondre("ACCES_REFUSE(motif=abonnement)");
                    return true;
                }
                boolean dejaDansLeClub = Requetes.entreeSessionOuverte(cx, id) != null;
                if (refuseParStatutAdmin(a, aujourdhui) || dejaDansLeClub) {   // inclut la double entrée
                    repondre("ACCES_REFUSE(motif=statut_admin)");
                    return true;
                }
                if (certificatInvalide(a, aujourdhui)) {
                    repondre("ACCES_REFUSE(motif=certificat)");
                    return true;
                }
                if (etat == EtatAbonnement.DELAI_GRACE) {
                    enAttenteDelaiGrace = id;              // on attend la décision de l'adhérent
                    repondre("DELAI_GRACE_PROPOSE");
                    return true;
                }
                return autoriserEntree(cx, id, false, "ACCES_AUTORISE");
            }
        }

        // ---------------- DECISION_DELAI_GRACE oui|non ----------------
        private boolean traiterDecisionDelaiGrace(String[] args) throws IOException, SQLException {
            if (enAttenteDelaiGrace == null) {
                repondre("ERREUR(sequence)");               // aucune proposition en cours
                return true;
            }
            if (args.length != 1 || !(args[0].equalsIgnoreCase("oui") || args[0].equalsIgnoreCase("non"))) {
                repondre("ERREUR(syntaxe)");
                return true;
            }
            String id = enAttenteDelaiGrace;
            enAttenteDelaiGrace = null;
            if (args[0].equalsIgnoreCase("non")) {
                repondre("ACCES_REFUSE(motif=abonnement)");
                return true;
            }
            try (Connection cx = Base.ouvrir()) {
                return autoriserEntree(cx, id, true, "ACCES_AUTORISE_AVERTISSEMENT");
            }
        }

        // ---------------- ACCES_ETAGE (borne 1) ----------------
        private boolean traiterAccesEtage(String[] args) throws IOException, SQLException {
            if (!verifierNbArguments(args, 0)) {
                return true;
            }
            if (adherentCourant == null) {
                repondre("ERREUR(sequence)");               // personne n'a été autorisé à entrer
                return true;
            }
            boolean reserve;
            try (Connection cx = Base.ouvrir()) {
                reserve = Requetes.aReservationSurCreneau(cx, adherentCourant, maintenant());
            }
            repondre(reserve ? "ETAGE_AUTORISE" : "ETAGE_VERROUILLE");
            return true;
        }

        // ---------------- SORTIE id_adherent horodatage (borne 1) ----------------
        private boolean traiterSortie(String[] args) throws IOException, SQLException {
            if (!verifierIdAdherent(args, 2)) {
                return true;
            }
            String id = args[0];
            LocalDateTime heureSortie;
            try {
                heureSortie = LocalDateTime.parse(args[1]);   // format ISO : 2026-10-25T19:41:00
            } catch (DateTimeParseException e) {
                repondre("ERREUR(horodatage_invalide)");
                return true;
            }
            if (heureSortie.getYear() < 2000 || heureSortie.getYear() > 2100) {
                repondre("ERREUR(horodatage_invalide)");
                return true;
            }
            try (Connection cx = Base.ouvrir()) {
                LocalDateTime heureEntree = Requetes.entreeSessionOuverte(cx, id);
                if (heureEntree == null) {
                    repondre("ERREUR(aucune_session_ouverte)");
                    return true;
                }
                if (!heureSortie.isAfter(heureEntree)) {
                    repondre("ERREUR(horodatage_invalide)");    // la sortie doit être après l'entrée
                    return true;
                }
                if (!Requetes.cloturerPresence(cx, id, heureSortie)) {
                    repondre("ERREUR(aucune_session_ouverte)");
                    return true;
                }
                adherentCourant = null;
                repondre("SORTIE_ENREGISTREE(" + formaterDuree(Duration.between(heureEntree, heureSortie)) + ")");
                return true;
            }
        }

        // ---------------- utilitaires ----------------
        private boolean autoriserEntree(Connection cx, String id, boolean delaiGrace, String reponse)
                throws IOException, SQLException {
            if (!Requetes.ouvrirPresence(cx, id, maintenant(), delaiGrace)) {
                repondre("ACCES_REFUSE(motif=statut_admin)");   // double entrée détectée par la base
                return true;
            }
            adherentCourant = id;
            repondre(reponse);
            return true;
        }

        private boolean verifierNbArguments(String[] args, int attendu) throws IOException {
            if (args.length != attendu) {
                repondre("ERREUR(syntaxe)");
                return false;
            }
            return true;
        }

        /** Vérifie le nombre d'arguments et le format de l'id_adherent (args[0]). */
        private boolean verifierIdAdherent(String[] args, int nbAttendus) throws IOException {
            if (args.length != nbAttendus || !MOTIF_ID_ADHERENT.matcher(args[0]).matches()) {
                repondre("ERREUR(syntaxe)");
                return false;
            }
            return true;
        }

        private static String formaterDuree(Duration d) {
            long s = d.getSeconds();
            return String.format("%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60);
        }
    }

    /** Journal : on nettoie ce que le client a écrit (pas de caractères de contrôle) et on le raccourcit. */
    static void log(String texte) {
        String propre = texte.replaceAll("[^\\x20-\\x7E\\u00A0-\\u00FF]", "?");
        if (propre.length() > 200) {
            propre = propre.substring(0, 200) + "...";
        }
        System.out.println(propre);
    }

    // ------------------------------------------------------------------
    // 7) Le programme principal : accepter les clients, un par un
    // ------------------------------------------------------------------
    public static void main(String[] args) throws IOException {
        int port = PORT_PAR_DEFAUT;
        if (args.length > 0) {
            try {
                port = Integer.parseInt(args[0]);
            } catch (NumberFormatException e) {
                System.err.println("Port invalide : " + args[0]);
                System.exit(1);
            }
            if (port < 1 || port > 65535) {
                System.err.println("Port invalide (1 à 65535) : " + port);
                System.exit(1);
            }
        }

        // Vérifications au démarrage : on préfère échouer tout de suite, avec un message clair.
        if (Base.MOT_DE_PASSE == null) {
            System.err.println("Variable d'environnement CLUB_DB_PASSWORD manquante (mot de passe de "
                    + Base.UTILISATEUR + ").");
            System.exit(1);
        }
        if (!Base.PORT.matches("[0-9]{1,5}")) {
            System.err.println("CLUB_DB_PORT invalide : " + Base.PORT);
            System.exit(1);
        }
        try {
            maintenant();
        } catch (DateTimeParseException e) {
            System.err.println("Valeur invalide pour -Dclub.maintenant (format 2026-10-12T17:50:00).");
            System.exit(1);
        }
        try (Connection test = Base.ouvrir()) {
            Requetes.chercherBorne(test, 1);
            System.out.println("Connexion à PostgreSQL (" + Base.HOTE + ":" + Base.PORT + "/" + Base.NOM + ") : OK");
        } catch (SQLException e) {
            System.err.println("Impossible de joindre PostgreSQL : " + e.getMessage());
            System.exit(1);
        }
        if (System.getProperty("club.maintenant") != null) {
            System.out.println("ATTENTION : heure figée à " + maintenant() + " (mode test)");
        }

        try (ServerSocket serveur = new ServerSocket()) {
            serveur.setReuseAddress(true);
            serveur.bind(new InetSocketAddress(port), FILE_ATTENTE_SYSTEME);
            System.out.println("Serveur en écoute sur le port " + port + " (Ctrl+C pour arrêter)");

            while (true) {
                Socket client;
                try {
                    client = serveur.accept();                 // attend un client (bloque)
                } catch (IOException e) {
                    System.err.println("accept() a échoué : " + e.getMessage());
                    try {
                        Thread.sleep(100);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                    continue;
                }
                // On sert ce client jusqu'au bout, puis on revient attendre le suivant.
                try (Socket s = client) {
                    s.setKeepAlive(true);                      // détecte un client disparu sans prévenir
                    new Session(s).servir();
                } catch (Throwable t) {
                    // Quoi qu'il arrive avec UN client, le serveur doit continuer pour les suivants.
                    System.err.println("erreur inattendue avec un client : " + t);
                }
            }
        }
    }
}