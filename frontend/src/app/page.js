import Link from "next/link";

// Remises (cohérent avec ABONNEMENT.montant : tarif, -10 % ou -20 %)
const REMISE_ETUDIANT = 0.1;
const REMISE_ENTREPRISE = 0.2;

// Formate un prix en euros : 29.9 -> "29,90 €"
const euro = (n) =>
  n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

// Même valeurs que type_abonnement et le tarif du dictionnaire
const offres = [
  {
    id: "mensuel",
    nom: "Mensuel",
    prix: 29.9,
    periode: "/ mois",
    sousTitre: "Sans engagement long",
    points: ["Accès 24h/24, 7j/7", "Salle de musculation et cardio", "Réservation des séances collectives"],
  },
  {
    id: "trimestriel",
    nom: "Trimestriel",
    prix: 79.9,
    periode: "/ trimestre",
    sousTitre: "Soit 26,63 € par mois",
    points: ["Tout le Mensuel", "Plus économique sur 3 mois", "Délai de grâce de 7 jours"],
    vedette: true,
  },
  {
    id: "annuel",
    nom: "Annuel",
    prix: 299.9,
    periode: "/ an",
    sousTitre: "Soit 24,99 € par mois",
    points: ["Tout le Trimestriel", "Notre meilleur tarif", "Délai de grâce de 7 jours"],
  },
];

const valeurs = [
  {
    titre: "Inclusion",
    texte: "Quel que soit ton niveau, ton corps ou ton parcours, tu as ta place chez Stronger.",
  },
  {
    titre: "Zéro discrimination",
    texte: "Aucune forme de discrimination n'est tolérée. Ici, on se respecte, on s'encourage.",
  },
  {
    titre: "Un lieu sûr",
    texte: "Un espace bienveillant où chacun et chacune peut s'entraîner en toute sécurité.",
  },
];

// specialite : valeurs de l'ENUM de COACH
const coachs = [
  { nom: "Coach 1", role: "Musculation", texte: "Il t'accompagne de ton premier à ton millième entraînement." },
  { nom: "Coach 2", role: "Yoga & Pilates", texte: "Elle t'aide à gagner en souplesse, en gainage et en sérénité." },
  { nom: "Coach 3", role: "Cross-training", texte: "Il te pousse à dépasser tes limites, sans jamais te laisser seul." },
];

// Champs de la table COURS : nom, niveau, jour_semaine, capacite_max
const seances = [
  { nom: "Yoga débutant", desc: "Souplesse, équilibre et détente.", niveau: "débutant", jour: "Lundi", capacite: 20 },
  { nom: "Pilates", desc: "Gainage, posture et respiration.", niveau: "intermédiaire", jour: "Mercredi", capacite: 18 },
  { nom: "Cross-training", desc: "Circuits intenses, force et endurance.", niveau: "avancé", jour: "Jeudi", capacite: 15 },
  { nom: "Zumba", desc: "Danse latine et cardio, dans la bonne humeur.", niveau: "débutant", jour: "Vendredi", capacite: 30 },
  { nom: "Cardio Cycling", desc: "Vélo en musique, rythme et intensité.", niveau: "intermédiaire", jour: "Samedi", capacite: 20 },
  { nom: "Aquagym", desc: "Travail tout en douceur, sans impact sur les articulations.", niveau: "débutant", jour: "Dimanche", capacite: 20 },
];

const partenaires = ["Orange", "Thales", "Capgemini", "SNCF"];

export default function Home() {
  return (
    <>
      {/* HERO */}
      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">Ouvert 24h/24 · 7j/7</p>
          <h1>
            STRONGER.
            <br />
            STAY STRONG.
          </h1>
          <p className="hero-sub">
            La salle de sport pour toutes celles et ceux qui ont de la discipline.
          </p>
          <div className="hero-buttons">
            <Link href="#offres" className="btn">Voir les offres</Link>
            <Link href="/signup" className="btn btn-outline">Rejoindre la salle</Link>
          </div>
        </div>
      </section>

      {/* OFFRES */}
      <section id="offres" className="section">
        <h2>NOS OFFRES</h2>
        <p className="section-sub">Choisis la formule qui te correspond.</p>
        <div className="grid grid-3">
          {offres.map((o) => (
            <article key={o.id} className={`card ${o.vedette ? "card-featured" : ""}`}>
              {o.vedette && <span className="badge">Populaire</span>}
              <h3>{o.nom}</h3>
              <p className="price">
                {o.prix} <span>{o.periode}</span>
              </p>
              <ul>
                {o.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <Link href={`/paiement?offre=${o.id}`} className="btn btn-full">
                Purchase
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* VALEURS */}
      <section id="valeurs" className="section section-alt">
        <h2>NOS VALEURS</h2>
        <p className="section-sub">
          Nos portes sont toujours ouvertes, pour toutes celles et ceux qui ont de la discipline.
        </p>
        <div className="grid grid-3">
          {valeurs.map((v) => (
            <article key={v.titre} className="card card-dark">
              <h3>{v.titre}</h3>
              <p>{v.texte}</p>
            </article>
          ))}
        </div>
        <p className="big-note">7J/7 · 24H/24 · POUR TOUS</p>
      </section>

      {/* COACHS */}
      <section id="coachs" className="section">
        <h2>NOS COACHS</h2>
        <p className="section-sub">Des professionnels à tes côtés, à chaque étape.</p>
        <div className="grid grid-3">
          {coachs.map((c) => (
            <article key={c.nom} className="card coach">
              <div className="coach-photo" aria-hidden="true" />
              <h3>{c.nom}</h3>
              <p className="coach-role">{c.role}</p>
              <p>{c.texte}</p>
            </article>
          ))}
        </div>
      </section>

      {/* SÉANCES COLLECTIVES */}
      <section id="seances" className="section section-alt">
        <h2>SÉANCES COLLECTIVES</h2>
        <p className="section-sub">
          Cross-training, cardio box, renforcement… Motive-toi en groupe, dans une ambiance qui donne envie de revenir.
        </p>
        <Link href="/seances" className="btn">Réserver une séance</Link>
      </section>

            {/* ÉTUDIANTS & ENTREPRISES */}
      <section id="etudiants-entreprises" className="section">
        <h2>ÉTUDIANTS &amp; ENTREPRISES</h2>
        <p className="section-sub">
          Des tarifs réduits pour celles et ceux qui nous rejoignent avec leur statut.
        </p>

        <div className="showcase">
          {/* Étudiants */}
          <article className="showcase-card">
            <div
              className="showcase-img"
              style={{
                backgroundImage:
                  "linear-gradient(to top, rgba(0,0,0,0.9), rgba(0,0,0,0.15)), url(/images/etudiants.jpg), linear-gradient(135deg, #3a3d00, #151515)",
              }}
            >
              <span className="showcase-tag">Étudiants</span>
              <p className="showcase-discount">-{REMISE_ETUDIANT * 100} %</p>
              <p>sur tous nos abonnements, toute l&apos;année</p>
            </div>
            <div className="showcase-body">
              <ul className="partners">
                {offres.map((o) => (
                  <li key={o.id}>
                    <span>{o.nom}</span>
                    <strong>{euro(o.prix * (1 - REMISE_ETUDIANT))}</strong>
                  </li>
                ))}
              </ul>
              <p className="meta">Vérification de ton email académique au moment du paiement</p>
            </div>
          </article>

          {/* Entreprises partenaires */}
          <article className="showcase-card">
            <div
              className="showcase-img"
              style={{
                backgroundImage:
                  "linear-gradient(to top, rgba(0,0,0,0.9), rgba(0,0,0,0.15)), url(/images/entreprises.jpg), linear-gradient(135deg, #3a3d00, #151515)",
              }}
            >
              <span className="showcase-tag">Entreprises partenaires</span>
              <p className="showcase-discount">-{REMISE_ENTREPRISE * 100} %</p>
              <p>pour les salariés de nos entreprises partenaires</p>
            </div>
            <div className="showcase-body">
              <div className="partner-grid">
                {partenaires.map((p) => (
                  <div key={p} className="partner-tile">
                    {p}
                    <span>-{REMISE_ENTREPRISE * 100} %</span>
                  </div>
                ))}
              </div>
              <ul className="partners">
                {offres.map((o) => (
                  <li key={o.id}>
                    <span>{o.nom}</span>
                    <strong>{euro(o.prix * (1 - REMISE_ENTREPRISE))}</strong>
                  </li>
                ))}
              </ul>
              <p className="meta">Vérification de ton email professionnel au moment du paiement</p>
            </div>
          </article>
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" className="section section-alt">
        <h2>CONTACT</h2>
        <div className="grid grid-3 contact">
          <div>
            <h3>Adresse</h3>
            <p>12 rue de l&apos;Exemple<br />95000 Cergy</p>
          </div>
          <div>
            <h3>Téléphone</h3>
            <p>01 23 45 67 89</p>
          </div>
          <div>
            <h3>Email</h3>
            <p>contact@stronger.fr</p>
          </div>
        </div>
      </section>
    </>
  );
}