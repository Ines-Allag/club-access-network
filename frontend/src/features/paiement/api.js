import { apiFetch, cachedGet, getCache, invalidateCache } from "@/lib/http";

export const ENTREPRISES_PARTENAIRES = ["Orange", "Thales", "Capgemini", "SNCF"];
export const TYPES_CONTRAT = ["CDI", "CDD", "Alternance", "Stage"];

export function lireAbonnementsEnCache() {
  return getCache("abonnements");
}

export async function listerAbonnements({ force = false } = {}) {
  const res = await cachedGet(
    "abonnements",
    async () => {
      const r = await apiFetch("/api/abonnements/", { method: "GET" }, { auth: true });
      if (!r.ok) return r;
      const abonnements = Array.isArray(r.data) ? r.data : (r.data.abonnements ?? []);
      return { ok: true, data: abonnements };
    },
    { ttlMs: 30000, force }
  );
  if (!res.ok) return res;
  return { ok: true, abonnements: res.data, changed: res.changed };
}

export async function envoyerCodeVerification(payload) {
  const res = await apiFetch(
    "/api/verification/envoyer/",
    { method: "POST", body: JSON.stringify(payload) },
    { auth: true }
  );
  if (!res.ok) return res;
  return {
    ok: true,
    email: res.data.email ?? payload.email,
    expireDansMinutes: res.data.expireDansMinutes ?? 10,
  };
}

export async function confirmerCodeVerification(payload) {
  const res = await apiFetch(
    "/api/verification/confirmer/",
    { method: "POST", body: JSON.stringify(payload) },
    { auth: true }
  );
  if (!res.ok) return res;
  return { ok: true, remise: res.data.remise };
}

export async function souscrireAbonnement(payload) {
  const res = await apiFetch(
    "/api/abonnements/",
    { method: "POST", body: JSON.stringify(payload) },
    { auth: true }
  );
  if (!res.ok) return res;
  invalidateCache("abonnements");
  return { ok: true, abonnement: res.data.abonnement ?? res.data };
}