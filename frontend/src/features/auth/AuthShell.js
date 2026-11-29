import Link from "next/link";
import { Badge, Icon } from "@/components/ui";

const ARGUMENTS = ["Accès 24h/24, 7j/7", "Une équipe sans jugement", "Des séances pour tous les niveaux"];

export default function AuthShell({ titreVisuel, eyebrow, titre, intro, bascule, children }) {
  return (
    <section className="auth-page">
      <div className="auth-visual">
        <div>
          <Badge tone="yellow">Communauté STRONGER</Badge>
          <h1>{titreVisuel}</h1>
          <ul>
            {ARGUMENTS.map((a) => (
              <li key={a}><Icon name="check" />{a}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="auth-form-wrap">
        <div className="auth-form">
          <p className="eyebrow">{eyebrow}</p>
          <h2>{titre}</h2>
          <p className="muted">{intro}</p>
          {children}
          <p className="auth-switch">
            {bascule.texte} <Link href={bascule.href}>{bascule.label}</Link>
          </p>
        </div>
      </div>
    </section>
  );
}