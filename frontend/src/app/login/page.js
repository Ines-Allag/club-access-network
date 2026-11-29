import AuthShell from "@/features/auth/AuthShell";
import LoginForm from "@/features/auth/LoginForm";

export const metadata = { title: "Connexion – Stronger" };

export default function LoginPage() {
  return (
    <AuthShell
      titreVisuel="Bon retour parmi nous."
      eyebrow="Espace membre"
      titre="Connexion"
      intro="Ravi de vous revoir. Entrez vos identifiants."
      bascule={{ texte: "Pas encore membre ?", label: "Créer un compte", href: "/signup" }}
    >
      <LoginForm />
    </AuthShell>
  );
}