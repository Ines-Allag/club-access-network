import { Badge, Button, Card, Icon } from "@/components/ui";
import { CLUB } from "@/lib/club";
import { euro } from "@/lib/format";
import { OFFRES, REMISE_ENTREPRISE, REMISE_ETUDIANT, getOffre, prixParMois } from "@/lib/offres";
import { ENTREPRISES_PARTENAIRES } from "@/features/paiement/api";
import Faq from "./Faq";
import SeancesApercu from "./SeancesApercu";
import SectionHead from "./SectionHead";
import TemoignageSlider from "./TemoignageSlider";
import { ACCES, COACHS, FAQ, VALEURS } from "./content";

export { SeancesApercu };

const pct = (remise) => `−${Math.round(remise * 100)} %`;

export function Hero() {
  return (
    <section className="hero">
      <div className="hero__content container">
        <Badge tone="yellow">Ouvert {CLUB.horaires.salle}</Badge>
        <h1>
          Stronger.
          <br />
          <span>Stay strong.</span>
        </h1>
        <p>Un club engagé et accessible où chaque parcours compte. Venez comme vous êtes, repartez plus fort.</p>
        <div className="hero__actions">
          <Button href="/#offres" size="lg" icon="arrow">Découvrir nos offres</Button>
          <Button href="/seances" size="lg" variant="outline">Voir les séances</Button>
        </div>
        <div className="hero__stats">
          <div><strong>24/7</strong><span>Accès illimité</span></div>
          <div><strong>{OFFRES.length}</strong><span>Formules simples</span></div>
          <div><strong>100%</strong><span>Coachs certifiés</span></div>
        </div>
      </div>
      <div className="hero__scroll" aria-hidden="true">Défiler <span /></div>
    </section>
  );
}

export function Offres() {
  return (
    <section className="section container" id="offres">
      <SectionHead
        eyebrow="Nos abonnements"
        title="Une formule pour chaque rythme."
        text="Des prix clairs, zéro frais caché. Choisissez votre engagement et commencez aujourd’hui."
      />
      <div className="pricing-grid">
        {OFFRES.map((o) => (
          <Card key={o.id} featured={o.vedette} className="price-card">
            {o.vedette && <Badge tone="yellow">Populaire</Badge>}
            <p className="price-card__name">{o.nom}</p>
            <div className="price">
              <strong>{euro(o.prix)}</strong>
              <span>{o.periode}</span>
            </div>
            <p className="muted">{o.mois > 1 ? `soit ${euro(prixParMois(o))} par mois` : o.sousTitre}</p>
            <ul>
              {o.points.map((p) => (
                <li key={p}>
                  <span><Icon name="check" size={16} /></span>
                  {p}
                </li>
              ))}
            </ul>
            <Button href={`/paiement?offre=${o.id}`} variant={o.vedette ? "primary" : "outline"} full>
              Choisir cette formule
            </Button>
          </Card>
        ))}
      </div>
      <p className="section-note">
        Tarif réduit étudiant {pct(REMISE_ETUDIANT)} · Entreprise partenaire {pct(REMISE_ENTREPRISE)}
      </p>
    </section>
  );
}

export function Valeurs() {
  return (
    <section className="section section--alt">
      <div className="container">
        <SectionHead
          eyebrow="Notre engagement"
          title="La force n’a pas d’étiquette."
          text="Ici, la performance se mesure au courage d’essayer, pas au regard des autres."
        />
        <div className="value-grid">
          {VALEURS.map((v) => (
            <Card dark key={v.titre}>
              <span className="icon-tile"><Icon name={v.icone} size={28} /></span>
              <h3>{v.titre}</h3>
              <p>{v.texte}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Coachs() {
  return (
    <section className="section container" id="coachs">
      <SectionHead
        eyebrow="L’équipe"
        title="À vos côtés, vraiment."
        text="Trois personnalités, une même mission : vous aider à progresser sans jugement."
      />
      <div className="coach-grid">
        {COACHS.map((c, i) => (
          <article key={c.id} className={`coach-card coach-card--${c.id}`}>
            <div className="coach-card__index">0{i + 1}</div>
            <div className="coach-card__info">
              <Badge>{c.specialite}</Badge>
              <h3>{c.nom}</h3>
              <p>« {c.citation} »</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function TarifsReduits() {
  const prixEtudiant = prixParMois(getOffre("annuel"), REMISE_ETUDIANT);
  return (
    <section className="section container" id="tarifs-reduits">
      <SectionHead eyebrow="Tarifs solidaires" title="Plus accessible, toujours aussi fort." />
      <div className="discount-grid">
        <Card className="discount-card">
          <Badge>Étudiants</Badge>
          <div className="discount-card__content">
            <h2>{pct(REMISE_ETUDIANT)}</h2>
            <p>Sur la formule de votre choix, avec un justificatif étudiant valide.</p>
          </div>
          <Button href="/paiement?tarif=etudiant" variant="outline">En profiter</Button>
          <div className="discount-card__footer discount-price">
            <span>À partir de</span>
            <strong>{euro(prixEtudiant)} <small>/ mois</small></strong>
          </div>
        </Card>

        <Card className="discount-card discount-card--yellow">
          <Badge tone="dark">Entreprises partenaires</Badge>
          <div className="discount-card__content">
            <h2>{pct(REMISE_ENTREPRISE)}</h2>
            <p>Un avantage exclusif pour les équipes de nos entreprises partenaires.</p>
          </div>
          <Button href="/paiement?tarif=entreprise" variant="outline">Vérifier mon éligibilité</Button>
          <div className="discount-card__footer partners">
            {ENTREPRISES_PARTENAIRES.map((p) => <span key={p}>{p}</span>)}
          </div>
        </Card>
      </div>
    </section>
  );
}

export function Temoignage() {
  return <TemoignageSlider />;
}

export function FaqSection() {
  return (
    <section className="section container narrow">
      <SectionHead eyebrow="Vos questions" title="Tout savoir avant de commencer." />
      <Faq items={FAQ} />
    </section>
  );
}

export function Contact() {
  const tel = CLUB.telephone.replace(/\s/g, "");
  return (
    <section className="contact" id="contact">
      <div className="contact__map" aria-hidden="true">
        <div className="map-lines" />
        <span className="map-pin"><Icon name="map" size={26} /></span>
        <span className="map-label"><b>{CLUB.nom}</b><small>{CLUB.adresse[0]}</small></span>
      </div>
      <div className="contact__info">
        <Badge tone="yellow">{CLUB.adresse[1]}</Badge>
        <h2>On se retrouve ici.</h2>
        <p>{ACCES}</p>
        <div className="contact-list">
          <p><Icon name="map" />{CLUB.adresse[0]}, {CLUB.adresse[1]}</p>
          <p><Icon name="phone" /><a href={`tel:${tel}`}>{CLUB.telephone}</a></p>
          <p><Icon name="mail" /><a href={`mailto:${CLUB.email}`}>{CLUB.email}</a></p>
          <p><Icon name="clock" />Salle ouverte {CLUB.horaires.salle}</p>
        </div>
        <Button href={`mailto:${CLUB.email}`} icon="arrow">Nous contacter</Button>
      </div>
    </section>
  );
}