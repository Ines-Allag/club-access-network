"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Check, Field, RadioGroup, Stepper, Toast } from "@/components/ui";
import { ROUTE_APRES_AUTH, inscription } from "./api";
import { CANAUX, ETAPES_INSCRIPTION, GENRES, bornesNaissance, forceMotDePasse, valider } from "./rules";
import { useForm } from "./useForm";

const INITIAL = {
  prenom: "",
  nom: "",
  genre: "",
  date_naissance: "",
  email: "",
  telephone: "",
  code_postal: "",
  ville: "",
  canal_contact_favoris: "email",
  mot_de_passe: "",
  confirmation: "",
  cgu: false,
};

const MESSAGE_VERIFIER = "Vérifiez les champs indiqués avant de continuer.";

function PasswordStrength({ password }) {
  if (!password) return null;
  const { score, label } = forceMotDePasse(password);
  return (
    <div className="strength" data-score={score} aria-live="polite">
      <span /><span /><span /><span />
      <small>Force : {label}</small>
    </div>
  );
}

export default function SignupForm() {
  const router = useRouter();
  const { values, errors, setErrors, onChange, bind } = useForm(INITIAL);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const derniere = step === ETAPES_INSCRIPTION.length - 1;
  const naissance = bornesNaissance();
  const confirmationOk = values.confirmation !== "" && values.confirmation === values.mot_de_passe;

  async function onSubmit(event) {
    event.preventDefault();
    setMessage("");

    const erreurs = valider(ETAPES_INSCRIPTION[step].champs, values);
    if (Object.keys(erreurs).length) {
      setErrors(erreurs);
      setMessage(MESSAGE_VERIFIER);
      return;
    }
    if (!derniere) {
      setStep(step + 1);
      return;
    }

    setLoading(true);
    const result = await inscription(values);
    setLoading(false);

    if (result.ok) {
      router.push(ROUTE_APRES_AUTH);
      return;
    }
    setErrors(result.errors);
    setMessage(result.message || MESSAGE_VERIFIER);
    const retour = ETAPES_INSCRIPTION.findIndex((e) => e.champs.some((c) => result.errors[c]));
    if (retour >= 0) setStep(retour);
  }

  function retour() {
    setStep(step - 1);
    setErrors({});
    setMessage("");
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Stepper items={ETAPES_INSCRIPTION.map((e) => e.titre)} active={step} />
      {message && <Toast tone="error">{message}</Toast>}

      {step === 0 && (
        <div className="form-grid">
          <Field label="Prénom" placeholder="Marie" autoComplete="given-name" maxLength={30} {...bind("prenom")} />
          <Field label="Nom" placeholder="Bernard" autoComplete="family-name" maxLength={30} {...bind("nom")} />
          <RadioGroup className="span-2" label="Genre" options={GENRES} {...bind("genre")} />
          <Field label="Date de naissance" type="date" min={naissance.min} max={naissance.max} autoComplete="bday" {...bind("date_naissance")} />
        </div>
      )}

      {step === 1 && (
        <div className="form-grid">
          <Field label="Adresse email" type="email" placeholder="marie@exemple.fr" autoComplete="email" {...bind("email")} />
          <Field label="Téléphone" type="tel" inputMode="tel" placeholder="06 12 34 56 78" autoComplete="tel" {...bind("telephone")} />
          <Field label="Code postal" inputMode="numeric" maxLength={5} placeholder="95000" autoComplete="postal-code" {...bind("code_postal")} />
          <Field label="Ville" placeholder="Cergy" maxLength={45} autoComplete="address-level2" {...bind("ville")} />
          <RadioGroup className="span-2" label="Canal de contact préféré" options={CANAUX} {...bind("canal_contact_favoris")} />
        </div>
      )}

      {step === 2 && (
        <>
          <Field label="Mot de passe" type="password" icon="lock" placeholder="8 caractères minimum" autoComplete="new-password" {...bind("mot_de_passe")} />
          <PasswordStrength password={values.mot_de_passe} />
          <Field
            label="Confirmer le mot de passe"
            type="password"
            icon="lock"
            placeholder="Répétez votre mot de passe"
            autoComplete="new-password"
            {...bind("confirmation")}
            success={confirmationOk ? "Les mots de passe correspondent" : undefined}
          />
          <div className={`field ${errors.cgu ? "field--error" : ""}`}>
            <Check name="cgu" checked={values.cgu} onChange={onChange}>
              J’accepte les conditions générales et la politique de confidentialité.
            </Check>
            {errors.cgu && <p className="field__help" role="alert">{errors.cgu}</p>}
          </div>
        </>
      )}

      <div className="wizard-actions">
        {step > 0 && <Button variant="ghost" onClick={retour}>Retour</Button>}
        <Button type="submit" full={step === 0} loading={loading} loadingText="Création…">
          {derniere ? "Créer mon compte" : "Continuer"}
        </Button>
      </div>
    </form>
  );
}