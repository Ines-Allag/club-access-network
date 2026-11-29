import { apiFetch, cachedGet, getAccessToken, getCache, invalidateCache } from "@/lib/http";

const cacheKeySeances = () => `seances:${getAccessToken() ? "auth" : "anon"}`;

export function lireSeancesEnCache() {
  return getCache(cacheKeySeances());
}

export async function listerSeances({ force = false } = {}) {
  const res = await cachedGet(
    cacheKeySeances(),
    async () => {
      const r = await apiFetch("/api/seances/", { method: "GET" }, { auth: "optional" });
      if (!r.ok) return r;
      const seances = Array.isArray(r.data) ? r.data : (r.data.seances ?? []);
      return { ok: true, data: seances };
    },
    { ttlMs: 25000, force }
  );
  if (!res.ok) return res;
  return { ok: true, seances: res.data, changed: res.changed };
}

export async function reserverSeance(idSeance) {
  const res = await apiFetch(
    "/api/reservations/",
    { method: "POST", body: JSON.stringify({ id_seance: idSeance }) },
    { auth: true }
  );
  if (!res.ok) return res;
  invalidateCache("seances:");
  return { ok: true, email: res.data.email };
}

export async function confirmerReservation(token) {
  const res = await apiFetch(
    "/api/reservations/confirmer/",
    { method: "POST", body: JSON.stringify({ token }) },
    { auth: false }
  );
  if (!res.ok) return res;
  invalidateCache("seances:");
  return { ok: true, seance: res.data.seance ?? null };
}

export async function annulerReservation(idSeance) {
  const res = await apiFetch(`/api/reservations/${idSeance}/`, { method: "DELETE" }, { auth: true });
  if (!res.ok) return res;
  invalidateCache("seances:");
  return { ok: true };
}