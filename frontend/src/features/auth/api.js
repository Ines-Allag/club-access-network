import { apiFetch, invalidateCache, setTokens } from "@/lib/http";
import { nettoyerTel } from "./rules";
import { refresh } from "./session";

export const ROUTE_APRES_AUTH = "/profil";

function versPayload(v) {
  return {
    prenom: v.prenom.trim(),
    nom: v.nom.trim(),
    genre: v.genre,
    date_naissance: v.date_naissance,
    email: v.email.trim().toLowerCase(),
    telephone: nettoyerTel(v.telephone),
    code_postal: v.code_postal.trim(),
    ville: v.ville.trim(),
    canal_contact_favoris: v.canal_contact_favoris,
    mot_de_passe: v.mot_de_passe,
  };
}

export async function connexion({ email, mot_de_passe }) {
  const body = { email: email.trim().toLowerCase(), mot_de_passe };
  const res = await apiFetch("/api/connexion/", { method: "POST", body: JSON.stringify(body) }, { auth: false });
  if (!res.ok) {
    return {
      ok: false,
      errors: res.errors,
      message: res.message || "E-mail ou mot de passe incorrect.",
    };
  }
  invalidateCache();
  setTokens({ access: res.data.access, refresh: res.data.refresh });
  await refresh();
  return { ok: true, user: res.data };
}

export async function inscription(values) {
  const payload = versPayload(values);
  const res = await apiFetch("/api/inscription/", { method: "POST", body: JSON.stringify(payload) }, { auth: false });
  if (!res.ok) return res;
  return connexion({ email: payload.email, mot_de_passe: payload.mot_de_passe });
}