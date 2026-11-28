import AuthForm from "@/components/AuthForm";

export const metadata = { title: "Connexion – Stronger" };

export default function LoginPage() {
  return <AuthForm mode="login" />;
}