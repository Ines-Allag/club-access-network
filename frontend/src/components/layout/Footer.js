import Link from "next/link";
import { Icon } from "@/components/ui";
import { CLUB } from "@/lib/club";

export default function Footer() {
  const tel = CLUB.telephone.replace(/\s/g, "");
  return (
    <footer className="footer">
      <div className="footer-grid">
        <div className="footer-brand">
          <Link href="/" className="logo">STRONGER<span>.</span></Link>
          <p>Plus qu&apos;une salle. Un espace pour devenir plus fort, ensemble.</p>
          <div className="socials">
            {CLUB.reseaux.map((r) => (
              <a key={r.nom} href={r.url} target="_blank" rel="noopener noreferrer" aria-label={r.nom}>
                <Icon name={r.icone} size={18} />
              </a>
            ))}
          </div>
        </div>

        <div>
          <h4>Explorer</h4>
          <ul className="footer-links">
            <li><Link href="/#offres">Nos offres</Link></li>
            <li><Link href="/seances">Les séances</Link></li>
            <li><Link href="/profil">Mon profil</Link></li>
          </ul>
        </div>

        <div>
          <h4>Nous trouver</h4>
          <address>
            <p>{CLUB.adresse[0]}<br />{CLUB.adresse[1]}</p>
            <p>
              <a href={`tel:${tel}`}>{CLUB.telephone}</a><br />
              <a href={`mailto:${CLUB.email}`}>{CLUB.email}</a>
            </p>
          </address>
        </div>

        <div>
          <h4>Horaires</h4>
          <p><b>Salle</b><br />{CLUB.horaires.salle}</p>
          <p><b>Accueil</b><br />{CLUB.horaires.accueil[0]}<br />{CLUB.horaires.accueil[1]}</p>
        </div>
      </div>

      <div className="footer-bottom">
        <p>© {new Date().getFullYear()} STRONGER · Mentions légales · Confidentialité</p>
        <p>Une salle ouverte à toutes et à tous, sans aucune discrimination.</p>
      </div>
    </footer>
  );
}