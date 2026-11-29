import { listerSeances } from "@/features/seances/api";
import { ENTREPRISES_PARTENAIRES } from "@/features/paiement/api";
import { apiFetch, cachedGet } from "@/lib/http";

export async function chargerSeancesApercu({ force = false } = {}) {
  const res = await listerSeances({ force });
  if (!res.ok) return res;
  return { ok: true, seances: res.seances.slice(0, 4), changed: res.changed };
}

export async function chargerPartenaires() {
  const res = await cachedGet(
    "partenaires",
    async () => {
      const r = await apiFetch("/api/partenaires/", { method: "GET" }, { auth: false });
      if (r.ok) {
        const liste = Array.isArray(r.data) ? r.data : (r.data.partenaires ?? []);
        return { ok: true, data: liste };
      }
      return { ok: true, data: ENTREPRISES_PARTENAIRES };
    },
    { ttlMs: 300000 }
  );
  return { ok: true, partenaires: res.data };
}