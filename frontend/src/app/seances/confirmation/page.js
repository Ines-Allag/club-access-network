"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const DEMO = true; // passer à false quand le backend existe

function Confirmation() {
  const token = useSearchParams().get("token");
  const [etat, setEtat] = useState("chargement"); // chargement | ok | erreur
  const [message, setMessage] = useState("");
  const dejaAppele = useRef(false); // le lien est à usage unique : on n'appelle qu'une fois

  useEffect(() => {
    if (dejaAppele.current) return;
    dejaAppele.current = true;

    if (!token) {
      setEtat("erreur");
      setMessage("Lien de confirmation invalide.");
      return;
    }
    if (DEMO) {
      setEtat("ok");
      return;
    }
    fetch(`${API_URL}/api/reservations/confirmer/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok) setEtat("ok");
        else {
          setEtat("erreur");
          setMessage(data.error || "Ce lien est invalide ou a expiré.");
        }
      })
      .catch(() => {
        setEtat("erreur");
        setMessage("Serveur indisponible. Réessayez plus tard.");
      });
  }, [token]);

  return (
    <section className="auth-page">
      <div className="auth-card">
        {etat === "chargement" && <h1>Confirmation...</h1>}
        {etat === "ok" && (
          <>
            <h1>Réservation confirmée ✓</h1>
            <p className="auth-sub">Ta place est réservée. À très vite chez Stronger !</p>
            <Link href="/seances" className="btn btn-full">Voir les séances</Link>
          </>
        )}
        {etat === "erreur" && (
          <>
            <h1>Oups</h1>
            <p className="form-error">{message}</p>
            <Link href="/seances" className="btn btn-full">Retour aux séances</Link>
          </>
        )}
      </div>
    </section>
  );
}

export default function ConfirmationPage() {
  return (
    <Suspense fallback={<p className="page">Chargement...</p>}>
      <Confirmation />
    </Suspense>
  );
}