import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.net.SocketException;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Le protocole applicatif : le traitement d'UNE connexion (une instance de Session par client).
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
 * FERMER()                               AU_REVOIR (puis fermeture de la connexion)
 *
 * Une ligne = un message, au format EXACT des diagrammes applicatifs du rapport.
 * Une instance de Session par client : l'état de la conversation
 * (borne identifiée, délai de grâce en attente...) est propre à chaque connexion.
 * Le serveur traite un client à la fois : les délais ci-dessous évitent qu'un client
 * muet bloque les suivants.
 */
class Session {

    // --- Protection contre les clients malveillants ou défaillants ---
    static final int TAILLE_MAX_LIGNE   = 1024;       // octets max par message (anti-débordement de buffer)
    static final int DELAI_AVANT_IDENT  = 15_000;     // ms laissées pour envoyer IDENTIFIER
    static final int DELAI_INACTIVITE   = 60_000;     // ms de silence tolérées ensuite (saisie manuelle sous netcat)
    static final int DELAI_LIGNE_MAX    = 10_000;     // ms max pour finir d'écrire UNE ligne
    static final int DUREE_SESSION_MAX  = 300_000;    // ms : durée maximale d'une connexion
    static final int MAX_COMMANDES      = 100;        // lignes max par connexion (lignes vides comprises)
    static final int MAX_ERREURS        = 10;         // erreurs max avant déconnexion

    // Format EXACT des diagrammes applicatifs :  NOM(argument1, argument2)   ou   NOM()
    static final Pattern MOTIF_COMMANDE    = Pattern.compile("^([A-Za-z_]+)\\s*\\((.*)\\)$");
    // Ancien format « NOM argument » : refusé, sauf si on met ACCEPTER_FORMAT_ESPACE à true
    static final boolean ACCEPTER_FORMAT_ESPACE = false;
    static final Pattern MOTIF_COMMANDE_ESPACE = Pattern.compile("^([A-Za-z_]+)(?:\\s+(.*))?$");
    static final Pattern MOTIF_ID_ADHERENT = Pattern.compile("^[A-Za-z0-9]{12}$");
    static final Pattern MOTIF_ID_BORNE    = Pattern.compile("^[0-9]{1,9}$");

    private final Socket socket;
    private final String client;                      // adresse du client, pour le journal
    private InputStream entree;
    private OutputStream sortie;
    private long finSession;                          // heure limite de la connexion (ms)

    // état de la conversation avec CE client
    private Requetes.InfoBorne borne = null;          // rempli par IDENTIFIER
    private String enAttenteDelaiGrace = null;        // adhérent à qui on a proposé le délai de grâce
    private String adherentCourant = null;            // adhérent dont l'accès vient d'être autorisé
    private int nbErreurs = 0;

    Session(Socket socket) {
        this.socket = socket;
        this.client = String.valueOf(socket.getRemoteSocketAddress());
    }

    /** Sert ce client jusqu'à sa déconnexion. Ne lance jamais d'exception réseau vers l'extérieur. */
    void servir() {
        log("connexion");
        finSession = System.currentTimeMillis() + DUREE_SESSION_MAX;
        try {
            entree = new BufferedInputStream(socket.getInputStream());
            sortie = socket.getOutputStream();

            int nbLignes = 0;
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
                if (++nbLignes > MAX_COMMANDES) {       // les lignes vides comptent aussi (anti-DoS)
                    repondre("ERREUR(trop_de_commandes)");
                    break;
                }
                ligne = ligne.trim();
                if (ligne.isEmpty()) {
                    continue;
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
            try {
                repondre("ERREUR(delai_depasse)");
            } catch (IOException ignore) {
                // le client est peut-être déjà parti : peu importe
            }
        } catch (SocketException e) {
            log("déconnexion brutale du client : " + e.getMessage());     // connexion coupée / réinitialisée
        } catch (IOException e) {
            log("erreur réseau : " + e.getMessage());
        }
        log("connexion fermée");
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

    private void log(String texte) {
        Serveur.log("[" + client + "] " + texte);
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
            case "FERMER":
                return traiterFermer(args);
            default:
                repondre("ERREUR(commande_inconnue)");
                return true;
        }
    }

    // ---------------- IDENTIFIER(idBorne) ----------------
    private boolean traiterIdentifier(String[] args) throws IOException, SQLException {
        if (args.length != 1 || !MOTIF_ID_BORNE.matcher(args[0]).matches()) {
            repondre("ERREUR(syntaxe)");
            return true;
        }
        if (borne != null) {
            repondre("ERREUR(sequence)");               // déjà identifiée
            return true;
        }
        Requetes.InfoBorne b;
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

    // ---------------- ACCES(id_adherent) ----------------
    private boolean traiterAcces(String[] args) throws IOException, SQLException {
        adherentCourant = null;                        // une nouvelle demande annule la précédente
        enAttenteDelaiGrace = null;
        if (!verifierIdAdherent(args, 1)) {
            return true;
        }
        String id = args[0];
        LocalDate aujourdhui = Regles.maintenant().toLocalDate();

        try (Connection cx = Base.ouvrir()) {          // étape 1 ... étape 5 (fermeture automatique)
            Requetes.InfoAdherent a = Requetes.chercherAdherent(cx, id);
            if (a == null) {
                repondre("ACCES_REFUSE(motif=adherent_inconnu)");
                return true;
            }
            // Les vérifications s'enchaînent dans l'ordre du rapport :
            // abonnement, statut administratif, certificat.
            Regles.EtatAbonnement etat =
                    Regles.evaluerAbonnement(Requetes.chercherAbonnements(cx, id), aujourdhui);
            if (etat == Regles.EtatAbonnement.REFUSE) {
                repondre("ACCES_REFUSE(motif=abonnement)");
                return true;
            }
            boolean dejaDansLeClub = Requetes.entreeSessionOuverte(cx, id) != null;
            if (Regles.refuseParStatutAdmin(a, aujourdhui) || dejaDansLeClub) {   // inclut la double entrée
                repondre("ACCES_REFUSE(motif=statut_admin)");
                return true;
            }
            if (Regles.certificatInvalide(a, aujourdhui)) {
                repondre("ACCES_REFUSE(motif=certificat)");
                return true;
            }
            if (etat == Regles.EtatAbonnement.DELAI_GRACE) {
                enAttenteDelaiGrace = id;              // on attend la décision de l'adhérent
                repondre("DELAI_GRACE_PROPOSE");
                return true;
            }
            return autoriserEntree(cx, id, false, "ACCES_AUTORISE");
        }
    }

    // ---------------- DECISION_DELAI_GRACE(oui|non) ----------------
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

    // ---------------- ACCES_ETAGE() ----------------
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
            reserve = Requetes.aReservationSurCreneau(cx, adherentCourant, Regles.maintenant());
        }
        repondre(reserve ? "ETAGE_AUTORISE" : "ETAGE_VERROUILLE");
        return true;
    }

    // ---------------- SORTIE(id_adherent, horodatage) ----------------
    private boolean traiterSortie(String[] args) throws IOException, SQLException {
        if (!verifierIdAdherent(args, 2)) {
            return true;
        }
        String id = args[0];
        LocalDateTime heureSortie;
        try {
            // format ISO 2026-10-25T19:41:00 ; on tolère aussi « 2026-10-25 19:41:00 » (saisie sous netcat)
            heureSortie = LocalDateTime.parse(args[1].replace(' ', 'T'));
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

    // ---------------- FERMER() ----------------
    private boolean traiterFermer(String[] args) throws IOException {
        if (!verifierNbArguments(args, 0)) {
            return true;
        }
        repondre("AU_REVOIR");
        return false;                                  // fin de l'échange : on ferme
    }

    // ---------------- utilitaires ----------------
    private boolean autoriserEntree(Connection cx, String id, boolean delaiGrace, String reponse)
            throws IOException, SQLException {
        if (!Requetes.ouvrirPresence(cx, id, Regles.maintenant(), delaiGrace)) {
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