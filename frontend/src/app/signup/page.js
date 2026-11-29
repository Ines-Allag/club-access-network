import AuthShell from "@/features/auth/AuthShell";
import SignupForm from "@/features/auth/SignupForm";

export const metadata = { title: "Inscription – Stronger" };

export default function SignupPage() {
  return (
    <AuthShell
      titreVisuel="Votre force commence ici."
      eyebrow="Créer mon compte"
      titre="Rejoindre STRONGER"
      intro="Quelques informations et vous pourrez commencer."
      bascule={{ texte: "Déjà un compte ?", label: "Se connecter", href: "/login" }}
    >
      <SignupForm />
    </AuthShell>
  );
}