"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { OFFRES, euro, REMISE_ETUDIANT, REMISE_ENTREPRISE } from "@/lib/offres";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const DEMO = true; // passer à false quand le backend existe
const CODE_DEMO = "123456";

// Démo seulement : en vrai ces données viennent de ENTREPRISE_PARTENAIRE
const PARTENAIRES = [
  { nom: "Orange", domaine: "orange.com" },
  { nom: "Thales", domaine: "thalesgroup.com" },
  { nom: "Capgemini", domaine: "capgemini.com" },
  { nom: "SNCF", domaine: "sncf.fr" },
];
const CONTRATS = ["CDI", "CDD", "Alternance", "Stage"];

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Algorithme de Luhn : vérifie qu'un numéro de carte est plausible
function luhn(num) {
  let somme = 0;
  let double = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = parseInt(num[i], 10);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    somme += n;
    double = !double;
  }
  return somme % 10 === 0;
}

const formatCarte = (v) => v.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
const formatExpiration = (v) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length >= 3 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

function PaiementForm() {
  const params = useSearchParams();
  const offreInitiale = OFFRES.some((o) => o.id === params.get("offre")) ? params.get("offre") : "mensuel";

  const [offreId, setOffreId] = useState(offreInitiale);
  const [changer, setChanger] = useState(false);

  // Vérification du statut (étudiant / entreprise)
  const [verif, setVerif] = useState({ type: null, etape: "choix" }); // etape : choix | email | code | ok
  const [verifForm, setVerifForm] = useState({ email: "", entreprise: PARTENAIRES[0].nom, contrat: "CDI", code: "" });
  const [verifErreur, setVerifErreur] = useState("");
  const [verifLoading, setVerifLoading] = useState(false);
  const [remise, setRemise] = useState(0);

  // Carte
  const [carte, setCarte] = useState({ numero: "", nom: "", expiration: "", cvc: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState(false);

  const offre = OFFRES.find((o) => o.id === offreId);
  const total = offre.prix * (1 - remise);

  // Si le statut est déjà validé en base, le backend renvoie la remise
  useEffect(() => {
    if (DEMO) return;
    fetch(`${API_URL}/api/me/remise/`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.remise > 0) {
          setRemise(d.remise);
          setVerif({ type: d.remise === REMISE_ENTREPRISE ? "entreprise" : "etudiant", etape: "ok" });
        }
      })
      .catch(() => {});
  }, []);

  /* ---------- Vérification du statut ---------- */

  function choisirStatut(type) {
    setVerifErreur("");
    setVerif({ type, etape: "email" });
  }

  function annulerVerif() {
    setVerifErreur("");
    setVerifForm({ ...verifForm, email: "", code: "" });
    setVerif({ type: null, etape: "choix" });
  }

  async function envoyerCode() {
    setVerifErreur("");
    const email = verifForm.email.trim().toLowerCase();
    if (!RE_EMAIL.test(email)) {
      setVerifErreur("Adresse email invalide.");
      return;
    }
    const domaine = email.split("@")[1];

    if (DEMO) {
      if (verif.type === "etudiant" && !/(etu|edu|univ|cyu|ac\.)/.test(domaine)) {
        setVerifErreur("Utilise ton adresse email académique (ex : prenom.nom@etu.univ.fr).");
        return;
      }
      if (verif.type === "entreprise") {
        const p = PARTENAIRES.find((x) => x.nom === verifForm.entreprise);
        if (!domaine.endsWith(p.domaine)) {
          setVerifErreur(`Utilise ton adresse professionnelle ${p.nom} (se terminant par @${p.domaine}).`);
          return;
        }
      }
      setVerif({ ...verif, etape: "code" });
      return;
    }

    setVerifLoading(true);
    try {
      // TODO backend : vérifie le domaine, génère un code à 6 chiffres, l'envoie par email
      const res = await fetch(`${API_URL}/api/verification/envoyer/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          type: verif.type,
          email,
          entreprise: verif.type === "entreprise" ? verifForm.entreprise : undefined,
          type_contrat: verif.type === "entreprise" ? verifForm.contrat : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok) {
        setVerifErreur(data.error || "Impossible d'envoyer le code.");
        return;
      }
      setVerif({ ...verif, etape: "code" });
    } catch {
      setVerifErreur("Serveur indisponible. Réessayez plus tard.");
    } finally {
      setVerifLoading(false);
    }
  }

  async function confirmerCode() {
    setVerifErreur("");
    const code = verifForm.code.trim();
    if (!/^[0-9]{6}$/.test(code)) {
      setVerifErreur("Le code contient 6 chiffres.");
      return;
    }

    if (DEMO) {
      if (code !== CODE_DEMO) {
        setVerifErreur("Code incorrect.");
        return;
      }
      setRemise(verif.type === "etudiant" ? REMISE_ETUDIANT : REMISE_ENTREPRISE);
      setVerif({ ...verif, etape: "ok" });
      return;
    }

    setVerifLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/verification/confirmer/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVerifErreur(data.error || "Code incorrect ou expiré.");
        return;
      }
      setRemise(data.remise);
      setVerif({ ...verif, etape: "ok" });
    } catch {
      setVerifErreur("Serveur indisponible. Réessayez plus tard.");
    } finally {
      setVerifLoading(false);
    }
  }

  /* ---------- Paiement ---------- */

  function validerCarte() {
    const num = carte.numero.replace(/\s/g, "");
    if (num.length !== 16 || !luhn(num)) return "Numéro de carte invalide.";
    if (carte.nom.trim().length < 2) return "Renseigne le nom figurant sur la carte.";
    if (!/^(0[1-9]|1[0-2])\/[0-9]{2}$/.test(carte.expiration)) return "Date d'expiration invalide (MM/AA).";
    const [mm, aa] = carte.expiration.split("/").map(Number);
    const finDeMois = new Date(2000 + aa, mm, 0, 23, 59, 59);
    if (finDeMois < new Date()) return "Cette carte est expirée.";
    if (!/^[0-9]{3}$/.test(carte.cvc)) return "Le cryptogramme (CVC) contient 3 chiffres.";
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const message = validerCarte();
    if (message) {
      setError(message);
      return;
    }

    setLoading(true);
    try {
      if (!DEMO) {
        // Les données de carte ne sont JAMAIS envoyées ni stockées.
        // Le backend recalcule le montant et vérifie la remise lui-même.
        const res = await fetch(`${API_URL}/api/abonnements/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ type_abonnement: offreId, mode_paiement: "carte" }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) {
          setError(data.error || "Paiement refusé.");
          return;
        }
      }
      setOk(true);
    } catch {
      setError("Serveur indisponible. Réessayez plus tard.");
    } finally {
      setLoading(false);
    }
  }

  if (ok) {
    return (
      <section className="auth-page">
        <div className="auth-card">
          <h1>Merci !</h1>
          <p className="auth-sub">
            Ton abonnement {offre.nom} est activé. Montant débité : {euro(total)}.
          </p>
          <Link href="/" className="btn btn-full">Retour à l&apos;accueil</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="checkout">
      <h1>Finalise ton abonnement</h1>
      {DEMO && (
        <p className="demo-banner">
          Mode démo : paiement simulé. Carte de test : 4242 4242 4242 4242, date future, CVC 123.
        </p>
      )}

      <div className="checkout-grid">
        {/* ---------- GAUCHE : offre + tarif réduit ---------- */}
        <div className="checkout-left">
          <div className="panel">
            <div
              className="offer-photo"
              style={{ backgroundImage: `url(${offre.image}), linear-gradient(135deg, #3a3d00, #151515)` }}
            >
              <span className="badge-inline">{offre.nom}</span>
            </div>
            <div className="panel-body">
              <h2>Abonnement {offre.nom}</h2>
              <p className="price">
                {euro(offre.prix)} <span>{offre.periode}</span>
              </p>
              <ul>
                {offre.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>

              <button type="button" className="link-btn" onClick={() => setChanger(!changer)}>
                {changer ? "Fermer" : "Changer d'offre"}
              </button>

              {changer && (
                <div className="offer-choices">
                  {OFFRES.map((o) => (
                    <button
                      type="button"
                      key={o.id}
                      className={`choice ${o.id === offreId ? "active" : ""}`}
                      onClick={() => {
                        setOffreId(o.id);
                        setChanger(false);
                      }}
                    >
                      <span>{o.nom}</span>
                      <strong>
                        {euro(o.prix)} {o.periode}
                      </strong>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tarif réduit */}
          <div className="panel panel-body">
            <h2>Tarif réduit</h2>

            {verif.etape === "ok" && (
              <p className="verified">
                ✓ Statut {verif.type === "etudiant" ? "étudiant" : "entreprise partenaire"} vérifié : -{remise * 100} %
              </p>
            )}

            {verif.etape === "choix" && (
              <>
                <p className="muted">Tu es étudiant ou salarié d&apos;une entreprise partenaire ? Vérifie ton statut par email.</p>
                <div className="discount-choices">
                  <button type="button" className="btn btn-outline btn-small" onClick={() => choisirStatut("etudiant")}>
                    Je suis étudiant (-{REMISE_ETUDIANT * 100} %)
                  </button>
                  <button type="button" className="btn btn-outline btn-small" onClick={() => choisirStatut("entreprise")}>
                    Entreprise partenaire (-{REMISE_ENTREPRISE * 100} %)
                  </button>
                </div>
              </>
            )}

            {verif.etape === "email" && (
              <>
                {verif.type === "entreprise" && (
                  <div className="row">
                    <label>
                      Entreprise
                      <select value={verifForm.entreprise} onChange={(e) => setVerifForm({ ...verifForm, entreprise: e.target.value })}>
                        {PARTENAIRES.map((p) => (
                          <option key={p.nom}>{p.nom}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Contrat
                      <select value={verifForm.contrat} onChange={(e) => setVerifForm({ ...verifForm, contrat: e.target.value })}>
                        {CONTRATS.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                <label>
                  {verif.type === "etudiant" ? "Email académique" : "Email professionnel"}
                  <input
                    type="email"
                    value={verifForm.email}
                    onChange={(e) => setVerifForm({ ...verifForm, email: e.target.value })}
                    placeholder={verif.type === "etudiant" ? "prenom.nom@etu.univ.fr" : "prenom.nom@entreprise.com"}
                  />
                </label>
                {verifErreur && <p className="form-error">{verifErreur}</p>}
                <div className="discount-choices">
                  <button type="button" className="btn btn-small" onClick={envoyerCode} disabled={verifLoading}>
                    {verifLoading ? "Envoi..." : "Recevoir le code"}
                  </button>
                  <button type="button" className="link-btn" onClick={annulerVerif}>Annuler</button>
                </div>
              </>
            )}

            {verif.etape === "code" && (
              <>
                <p className="muted">
                  Un code à 6 chiffres a été envoyé à {verifForm.email}. Il est valable 10 minutes.
                  {DEMO && ` (démo : ${CODE_DEMO})`}
                </p>
                <label>
                  Code de vérification
                  <input
                    inputMode="numeric"
                    maxLength={6}
                    value={verifForm.code}
                    onChange={(e) => setVerifForm({ ...verifForm, code: e.target.value.replace(/\D/g, "") })}
                    placeholder="123456"
                  />
                </label>
                {verifErreur && <p className="form-error">{verifErreur}</p>}
                <div className="discount-choices">
                  <button type="button" className="btn btn-small" onClick={confirmerCode} disabled={verifLoading}>
                    {verifLoading ? "Vérification..." : "Valider le code"}
                  </button>
                  <button type="button" className="link-btn" onClick={annulerVerif}>Recommencer</button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ---------- DROITE : carte bancaire ---------- */}
        <form className="panel panel-body checkout-right" onSubmit={handleSubmit} noValidate>
          <h2>Paiement par carte</h2>

          <label>
            Numéro de carte
            <input
              inputMode="numeric"
              autoComplete="off"
              value={carte.numero}
              onChange={(e) => setCarte({ ...carte, numero: formatCarte(e.target.value) })}
              placeholder="1234 5678 9012 3456"
            />
          </label>

          <label>
            Nom sur la carte
            <input
              autoComplete="off"
              value={carte.nom}
              onChange={(e) => setCarte({ ...carte, nom: e.target.value })}
              placeholder="MARIE DUPONT"
            />
          </label>

          <div className="row">
            <label>
              Expiration
              <input
                inputMode="numeric"
                autoComplete="off"
                value={carte.expiration}
                onChange={(e) => setCarte({ ...carte, expiration: formatExpiration(e.target.value) })}
                placeholder="MM/AA"
                maxLength={5}
              />
            </label>
            <label>
              Cryptogramme
              <input
                inputMode="numeric"
                autoComplete="off"
                value={carte.cvc}
                onChange={(e) => setCarte({ ...carte, cvc: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                placeholder="123"
                maxLength={3}
              />
            </label>
          </div>

          <div className="totals">
            <div className="line">
              <span>Abonnement {offre.nom}</span>
              <span>{euro(offre.prix)}</span>
            </div>
            {remise > 0 && (
              <div className="line">
                <span>Remise {verif.type === "etudiant" ? "étudiant" : "entreprise"} (-{remise * 100} %)</span>
                <span>-{euro(offre.prix * remise)}</span>
              </div>
            )}
            <div className="line total">
              <span>Total</span>
              <span>{euro(total)}</span>
            </div>
          </div>

          {error && <p className="form-error">{error}</p>}

          <button className="btn btn-full" disabled={loading}>
            {loading ? "Paiement en cours..." : `Payer ${euro(total)}`}
          </button>
        </form>
      </div>
    </section>
  );
}

// useSearchParams doit être dans un composant enveloppé par Suspense
export default function PaiementPage() {
  return (
    <Suspense fallback={<p className="page">Chargement...</p>}>
      <PaiementForm />
    </Suspense>
  );
}