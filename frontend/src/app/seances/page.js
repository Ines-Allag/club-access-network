"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const DEMO = true; // passer à false quand le backend existe
const DEMO_CONNECTE = true; // en démo : mettre false pour voir l'état "non connecté"

// Données fictives (en vrai : GET /api/seances/)
const SEANCES_DEMO = [
  { id: 1, cours: "Yoga débutant", niveau: "débutant", date: "2026-12-07", debut: "18:00", fin: "19:00", salle: "Salle Zen", coach: "Coach 2", capacite: 20, inscrits: 12, statut_reservation: null },
  { id: 2, cours: "Pilates", niveau: "intermédiaire", date: "2026-12-09", debut: "12:30", fin: "13:30", salle: "Salle Zen", coach: "Coach 2", capacite: 18, inscrits: 17, statut_reservation: null },
  { id: 3, cours: "Cross-training", niveau: "avancé", date: "2026-12-10", debut: "19:00", fin: "20:00", salle: "Salle Polyvalente", coach: "Coach 3", capacite: 15, inscrits: 15, statut_reservation: null },
  { id: 4, cours: "Zumba", niveau: "débutant", date: "2026-12-11", debut: "18:30", fin: "19:30", salle: "Salle Cours Collectifs", coach: "Coach 2", capacite: 30, inscrits: 8, statut_reservation: null },
  { id: 5, cours: "Cardio Cycling", niveau: "intermédiaire", date: "2026-12-12", debut: "10:00", fin: "10:45", salle: "Salle Cardio", coach: "Coach 1", capacite: 20, inscrits: 5, statut_reservation: null },
  { id: 6, cours: "Aquagym", niveau: "débutant", date: "2026-12-13", debut: "11:00", fin: "12:00", salle: "Bassin", coach: "Coach 3", capacite: 20, inscrits: 9, statut_reservation: null },
];

const formatDate = (iso) =>
  new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long",
  });

export default function SeancesPage() {
  const [seances, setSeances] = useState([]);
  const [connecte, setConnecte] = useState(null); // null = on ne sait pas encore
  const [loadingId, setLoadingId] = useState(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (DEMO) {
      setConnecte(DEMO_CONNECTE);
      setSeances(SEANCES_DEMO);
      return;
    }
    // Qui est connecté ? (200 = oui, 401 = non)
    fetch(`${API_URL}/api/me/`, { credentials: "include" })
      .then((r) => setConnecte(r.ok))
      .catch(() => setConnecte(false));
    // Liste des séances (avec statut_reservation de la personne connectée)
    fetch(`${API_URL}/api/seances/`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setSeances(d.seances || []))
      .catch(() => setMessage("Impossible de charger les séances."));
  }, []);

  function marquerEnAttente(id) {
    setSeances((liste) =>
      liste.map((s) => (s.id === id ? { ...s, statut_reservation: "en attente", inscrits: s.inscrits + 1 } : s))
    );
  }

  async function reserver(s) {
    setMessage("");
    setNotice("");
    setLoadingId(s.id);
    try {
      if (DEMO) {
        marquerEnAttente(s.id);
        setNotice("Un email de confirmation a été envoyé à m***@mail.fr. Clique sur le lien dans les 30 minutes pour valider ta place.");
        return;
      }
      const res = await fetch(`${API_URL}/api/reservations/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id_seance: s.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setConnecte(false);
        setMessage("Connecte-toi pour réserver une séance.");
        return;
      }
      if (!res.ok) {
        setMessage(data.error || "Réservation impossible.");
        return;
      }
      marquerEnAttente(s.id);
      setNotice(
        `Un email de confirmation a été envoyé à ${data.email}. Clique sur le lien dans les 30 minutes pour valider ta place.`
      );
    } catch {
      setMessage("Serveur indisponible. Réessayez plus tard.");
    } finally {
      setLoadingId(null);
    }
  }

  function bouton(s, complet) {
    if (connecte === false) {
      return <Link href="/login" className="btn btn-full">Connecte-toi pour réserver</Link>;
    }
    if (s.statut_reservation === "confirmée") {
      return <button className="btn btn-full" disabled>Réservée ✓</button>;
    }
    if (s.statut_reservation === "en attente") {
      return <button className="btn btn-full" disabled>En attente de confirmation</button>;
    }
    return (
      <button
        className="btn btn-full"
        disabled={complet || connecte === null || loadingId === s.id}
        onClick={() => reserver(s)}
      >
        {complet ? "Complet" : loadingId === s.id ? "..." : "Réserver"}
      </button>
    );
  }

  return (
    <section className="page">
      <h1>RÉSERVER UNE SÉANCE</h1>
      <p className="section-sub">
        {connecte === false
          ? "Connecte-toi pour réserver ta place."
          : "Choisis ta séance. Tu recevras un email pour confirmer ta réservation."}
      </p>
      {DEMO && <p className="demo-banner">Mode démo : aucune donnée n&apos;est enregistrée.</p>}
      {message && <p className="form-error">{message}</p>}
      {notice && (
        <div className="notice">
          <p>{notice}</p>
          {DEMO && (
            <Link href="/seances/confirmation?token=demo" className="link-btn">
              Démo : simuler le clic sur le lien du mail
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-3">
        {seances.map((s) => {
          const restantes = s.capacite - s.inscrits;
          const complet = restantes <= 0 && !s.statut_reservation;
          return (
            <article key={s.id} className="card card-dark">
              <h3>{s.cours}</h3>
              <p className="meta">{formatDate(s.date)} · {s.debut}–{s.fin}</p>
              <p>{s.salle} · avec {s.coach}</p>
              <p className="coach-role">{s.niveau}</p>
              <p>{complet ? "Complet" : `${Math.max(restantes, 0)} place${restantes > 1 ? "s" : ""} restante${restantes > 1 ? "s" : ""}`}</p>
              {bouton(s, complet)}
            </article>
          );
        })}
      </div>
    </section>
  );
}