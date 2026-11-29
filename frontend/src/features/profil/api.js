import { nettoyerTel } from "@/features/auth/rules";
import { refresh } from "@/features/auth/session";
import { lireAbonnementsEnCache, listerAbonnements } from "@/features/paiement/api";
import { annulerReservation, lireSeancesEnCache, listerSeances } from "@/features/seances/api";
import { apiFetch, cachedGet, getCache, invalidateCache } from "@/lib/http";

export async function modifierProfil(modifs) {
  const payload = {
    prenom: modifs.prenom.trim(),
    nom: modifs.nom.trim(),
    telephone: nettoyerTel(modifs.telephone),
    code_postal: modifs.code_postal.trim(),
    ville: modifs.ville.trim(),
    canal_contact_favoris: modifs.canal_contact_favoris,
  };
  const res = await apiFetch("/api/profil/", { method: "PATCH", body: JSON.stringify(payload) }, { auth: true });
  if (!res.ok) return res;
  await refresh();
  return { ok: true, user: res.data };
}

export function lireCertificatEnCache() {
  return getCache("certificat");
}

export async function lireCertificat({ force = false } = {}) {
  const res = await cachedGet(
    "certificat",
    async () => {
      const r = await apiFetch("/api/profil/certificat/", { method: "GET" }, { auth: true });
      if (!r.ok) return r;
      return { ok: true, data: r.data.certificat ?? r.data };
    },
    { ttlMs: 60000, force }
  );
  if (!res.ok) return res;
  return { ok: true, certificat: res.data, changed: res.changed };
}

export async function deposerCertificat(file) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch("/api/profil/certificat/", { method: "POST", body: formData }, { auth: true });
  if (!res.ok) return res;
  invalidateCache("certificat");
  return {
    ok: true,
    certificat: res.data.certificat ?? res.data,
  };
}

export { lireAbonnementsEnCache, lireSeancesEnCache };
export const chargerAbonnements = (opts) => listerAbonnements(opts);
export const chargerSeances = (opts) => listerSeances(opts);
export const annulerMaReservation = (idSeance) => annulerReservation(idSeance);