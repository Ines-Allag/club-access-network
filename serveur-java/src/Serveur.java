import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;//OBJET DE LA CLASSE SOCKET , contient les informations de connexion et des methodes
import java.sql.Connection;
import java.sql.SQLException;
import java.time.format.DateTimeParseException;

/** what does this code do?
  Ce fichier ne contient que le ^démarrage^ et ^l'acceptation^ des clients ONLY !:
    - Session.java  : le protocole applicatif
    - Requetes.java : le SQL
    - Base.java     : la connexion à PostgreSQL
    - Regles.java   : les règles métier

  Le serveur traite UN client à la fois (pas de multi-thread le prof a dit que c pour le s6).
  Les clients suivants attendent leur tour dans la file d'attente du système ;
  les délais d'inactivité de Session empêchent qu'un clientmuet ou défaillant bloque les suivants indéfiniment.

 */
public class Serveur {

    static final int PORT_PAR_DEFAUT      = 9000;   // port d'écoute par défaut, modifiable : java Serveur 9100
    static final int FILE_ATTENTE_SYSTEME = 10;     // clients pouvant attendre leur tour

    /** Journal : on nettoie ce que le client a écrit like qui s'est connecte , ce qu'il a demande et ce qu'on lui a repondu */
    static void log(String texte) {
        String propre = texte.replaceAll("[^\\x20-\\x7E\\u00A0-\\u00FF]", "?");
        if (propre.length() > 200) {
            propre = propre.substring(0, 200) + "...";
        }
        System.out.println(propre);
    }

    public static void main(String[] args) throws IOException {
        int port = PORT_PAR_DEFAUT;
        if (args.length > 0) { // here it is a check , like if you add un numero de 0 à 65535 apres la commande pour run le serveur (java -cp ....Serveur 1900 par exemple) ca va changer le numero de port , sinn ca utilises celui par defaut
            try {
                port = Integer.parseInt(args[0]);
            } catch (NumberFormatException e) {
                System.err.println("Port invalide : " + args[0]); //genre abc apres Serveur
                System.exit(1);
            }
            if (port < 1 || port > 65535) {
                System.err.println("Port invalide (1 à 65535) : " + port);// genre Serveur 2000000
                System.exit(1);
            }
        }

        verifierConfiguration(); //Verifie que les valeurs des variable d env sont bien ecrites , apres like it tries to connect to la base

        try (ServerSocket serveur = new ServerSocket()) { // serveurSocket first type : on ouvre UN PORT pas la connexion et on attends
            serveur.setReuseAddress(true);
            serveur.bind(new InetSocketAddress(port), FILE_ATTENTE_SYSTEME); //Inet c pas une socket c juste un num de port
            System.out.println("Serveur en écoute sur le port " + port + " (Ctrl+C pour arrêter)");

            while (true) {
                Socket client;
                try {
                    client = serveur.accept();  // attend un client (bloque ici until there is un client ), et si ya un client ca lui donne une deuxieme type de socket !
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
                    s.setKeepAlive(true);                      // détecte un client disparu sans prévenir , honeslty thank god it exists
                    new Session(s).servir();
                } catch (Throwable t) {
                    // Quoi qu'il arrive avec UN client, le serveur doit continuer pour les suivants!
                    System.err.println("erreur inattendue avec un client : " + t);
                }
            }
        }
    }

    /* Vérifications au démarrage : on préfère échouer tout de suite, avec un message clair , donc on verifie les var d'env. */
    private static void verifierConfiguration() {
        if (Base.MOT_DE_PASSE == null) {
            System.err.println("Variable d'environnement CLUB_DB_PASSWORD manquante (mot de passe de "
                    + Base.UTILISATEUR + ").");
            System.exit(1);
        }
        if (!Base.PORT.matches("[0-9]{1,5}")) {
            System.err.println("CLUB_DB_PORT invalide : " + Base.PORT);
            System.exit(1);
        }
        if (!Base.DELAI.matches("[0-9]{1,3}") || Integer.parseInt(Base.DELAI) < 1) {
            System.err.println("CLUB_DB_TIMEOUT invalide (nombre de secondes) : " + Base.DELAI);
            System.exit(1);
        }
        if (Base.SSLMODE != null
                && !Base.SSLMODE.matches("disable|allow|prefer|require|verify-ca|verify-full")) {
            System.err.println("CLUB_DB_SSLMODE invalide : " + Base.SSLMODE);
            System.exit(1);
        }
        try {
            Regles.maintenant();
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
            System.out.println("ATTENTION : heure figée à " + Regles.maintenant() + " (mode test)");
        }
    }
}