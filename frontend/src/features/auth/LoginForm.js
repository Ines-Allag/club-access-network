"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Toast } from "@/components/ui";
import { ROUTE_APRES_AUTH, connexion } from "./api";
import { validerConnexion } from "./rules";
import { useForm } from "./useForm";

export default function LoginForm() {
  const router = useRouter();
  const { values, setErrors, bind } = useForm({ email: "", mot_de_passe: "" });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function onSubmit(event) {
    event.preventDefault();
    setMessage("");

    const erreurs = validerConnexion(values);
    if (Object.keys(erreurs).length) {
      setErrors(erreurs);
      return;
    }

    setLoading(true);
    const result = await connexion(values);
    setLoading(false);

    if (!result.ok) {
      setErrors(result.errors);
      setMessage(result.message);
      return;
    }
    router.push(ROUTE_APRES_AUTH);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {message && <Toast tone="error">{message}</Toast>}
      <Field label="Adresse email" type="email" icon="mail" placeholder="marie@exemple.fr" autoComplete="email" {...bind("email")} />
      <Field label="Mot de passe" type="password" icon="lock" placeholder="••••••••" autoComplete="current-password" {...bind("mot_de_passe")} />
      <Button type="submit" size="lg" full loading={loading} loadingText="Connexion…">
        Se connecter
      </Button>
    </form>
  );
}