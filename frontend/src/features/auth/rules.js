export const RE_NOM = /^[A-Za-zÀ-ÖØ-öø-ÿ' -]{2,30}$/;
export const RE_TEL = /^0[1-9][0-9]{8}$/;
export const RE_CP = /^[0-9]{5}$/;
export const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const AGE_MIN = 15;
export const AGE_MAX = 110;
export const MDP_MIN = 8;

export const GENRES = [
  { value: "F", label: "Femme" },
  { value: "M", label: "Homme" },
];

export const CANAUX = [
  { value: "email", label: "Email" },
  { value: "telephone", label: "Téléphone" },
];

export const ETAPES_INSCRIPTION = [
  { titre: "Identité", champs: ["prenom", "nom", "genre", "date_naissance"] },
  { titre: "Contact", champs: ["email", "telephone", "code_postal", "ville", "canal_contact_favoris"] },
  { titre: "Sécurité", champs: ["mot_de_passe", "confirmation", "cgu"] },
];

export const nettoyerTel = (t = "") => t.replace(/[\s.-]/g, "");

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const ilYa = (annees) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - annees);
  return iso(d);
};

export const bornesNaissance = () => ({ min: ilYa(AGE_MAX), max: ilYa(AGE_MIN) });

const VALIDATEURS = {
  prenom: (v) => (RE_NOM.test(v.trim()) ? "" : "Prénom invalide (2 à 30 lettres)."),
  nom: (v) => (RE_NOM.test(v.trim()) ? "" : "Nom invalide (2 à 30 lettres)."),
  genre: (v) => (v ? "" : "Sélectionnez une option."),
  date_naissance: (v) => {
    if (!v) return "Indiquez votre date de naissance.";
    const { min, max } = bornesNaissance();
    return v > min && v <= max ? "" : `Vous devez avoir entre ${AGE_MIN} et ${AGE_MAX} ans.`;
  },
  email: (v) => (RE_EMAIL.test(v.trim()) ? "" : "Adresse email invalide."),
  telephone: (v) => (RE_TEL.test(nettoyerTel(v)) ? "" : "Téléphone invalide (10 chiffres, ex : 06 12 34 56 78)."),
  code_postal: (v) => (RE_CP.test(v.trim()) ? "" : "Code postal invalide (5 chiffres)."),
  ville: (v) => (v.trim() && v.trim().length <= 45 ? "" : "La ville est obligatoire."),
  mot_de_passe: (v) => (v.length >= MDP_MIN ? "" : `${MDP_MIN} caractères minimum.`),
  confirmation: (v, values) => (v === values.mot_de_passe ? "" : "Les mots de passe ne correspondent pas."),
  cgu: (v) => (v ? "" : "Vous devez accepter les conditions."),
};

export function valider(champs, values) {
  const erreurs = {};
  for (const champ of champs) {
    const message = VALIDATEURS[champ]?.(values[champ] ?? "", values);
    if (message) erreurs[champ] = message;
  }
  return erreurs;
}

export function validerConnexion(values) {
  const erreurs = valider(["email"], values);
  if (!values.mot_de_passe) erreurs.mot_de_passe = "Saisissez votre mot de passe.";
  return erreurs;
}

const LABELS_FORCE = ["trop courte", "faible", "moyenne", "bonne", "excellente"];

export function forceMotDePasse(mdp) {
  if (mdp.length < MDP_MIN) return { score: 0, label: LABELS_FORCE[0] };
  let score = 1;
  if (mdp.length >= 12) score++;
  if (/[a-z]/.test(mdp) && /[A-Z]/.test(mdp) && /\d/.test(mdp)) score++;
  if (/[^A-Za-z0-9]/.test(mdp)) score++;
  return { score, label: LABELS_FORCE[score] };
}