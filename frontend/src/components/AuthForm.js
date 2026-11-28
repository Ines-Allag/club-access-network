"use client";

import { useState } from "react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Règles tirées du dictionnaire de données
const RE_NOM = /^[A-Za-zÀ-ÖØ-öø-ÿ\s'-]{2,30}$/;
const RE_TEL = /^0[1-9][0-9]{8}$/;
const RE_CP = /^[0-9]{5}$/;

// Date d'il y a N ans, au format AAAA-MM-JJ (pour <input type="date">)
function dateIlYa(annees) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - annees);
  return d.toISOString().split("T")[0];
}
const DATE_MIN = dateIlYa(110); // âge max : 110 ans
const DATE_MAX = dateIlYa(15); // âge min : 15 ans

export default function AuthForm({ mode }) {
  const isSignup = mode === "signup";

  const [form, setForm] = useState({
    prenom: "",
    nom: "",
    genre: "",
    date_naissance: "",
    email: "",
    telephone: "",
    code_postal: "",
    ville: "",
    canal_contact_favoris: "email",
    password: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  // Retourne un message d'erreur, ou "" si tout est valide
  function validate() {
    if (form.password.length < 8) {
      return "Le mot de passe doit contenir au moins 8 caractères.";
    }
    if (!isSignup) return "";

    if (!RE_NOM.test(form.prenom.trim())) return "Prénom invalide (2 à 30 lettres).";
    if (!RE_NOM.test(form.nom.trim())) return "Nom invalide (2 à 30 lettres).";
    if (!form.genre) return "Choisis un genre.";
    if (!form.date_naissance || form.date_naissance > DATE_MAX || form.date_naissance < DATE_MIN) {
      return "Tu dois avoir entre 15 et 110 ans.";
    }
    if (!RE_TEL.test(form.telephone)) return "Téléphone invalide (10 chiffres, ex : 0772542481).";
    if (!RE_CP.test(form.code_postal)) return "Code postal invalide (5 chiffres).";
    if (form.ville.trim().length === 0) return "La ville est obligatoire.";
    if (form.password !== form.confirm) return "Les mots de passe ne correspondent pas.";
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault(); // empêche le rechargement de la page
    setError("");

    const message = validate();
    if (message) {
      setError(message);
      return;
    }

    setLoading(true);
    try {
      // TODO : ces routes seront créées dans le backend (qui re-validera tout)
      const url = `${API_URL}/api/auth/${isSignup ? "signup" : "login"}/`;
      const email = form.email.trim().toLowerCase(); // stocké en minuscules

      const body = isSignup
        ? {
            prenom: form.prenom.trim(),
            nom: form.nom.trim(),
            genre: form.genre,
            date_naissance: form.date_naissance,
            email,
            telephone: form.telephone,
            code_postal: form.code_postal,
            ville: form.ville.trim(),
            canal_contact_favoris: form.canal_contact_favoris,
            password: form.password,
          }
        : { email, password: form.password };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include", // pour le cookie de session
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Une erreur est survenue.");
      } else {
        window.location.href = "/profil"; // page à venir
      }
    } catch {
      setError("Serveur indisponible. Réessayez plus tard.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>{isSignup ? "Rejoins Stronger" : "Content de te revoir"}</h1>
        <p className="auth-sub">
          {isSignup
            ? "Crée ton compte adhérent en quelques minutes."
            : "Connecte-toi pour accéder à ton espace."}
        </p>

        {isSignup && (
          <>
            <div className="row">
              <label>
                Prénom
                <input name="prenom" value={form.prenom} onChange={handleChange} maxLength={30} required />
              </label>
              <label>
                Nom
                <input name="nom" value={form.nom} onChange={handleChange} maxLength={30} required />
              </label>
            </div>

            <div className="row">
              <label>
                Genre
                <select name="genre" value={form.genre} onChange={handleChange} required>
                  <option value="">Choisir…</option>
                  <option value="F">F</option>
                  <option value="M">M</option>
                </select>
              </label>
              <label>
                Date de naissance
                <input
                  type="date"
                  name="date_naissance"
                  value={form.date_naissance}
                  onChange={handleChange}
                  min={DATE_MIN}
                  max={DATE_MAX}
                  required
                />
              </label>
            </div>
          </>
        )}

        <label>
          Email
          <input type="email" name="email" value={form.email} onChange={handleChange} required />
        </label>

        {isSignup && (
          <>
            <label>
              Téléphone
              <input
                type="tel"
                name="telephone"
                value={form.telephone}
                onChange={handleChange}
                placeholder="0612345678"
                maxLength={10}
                required
              />
            </label>

            <div className="row">
              <label>
                Code postal
                <input name="code_postal" value={form.code_postal} onChange={handleChange} maxLength={5} required />
              </label>
              <label>
                Ville
                <input name="ville" value={form.ville} onChange={handleChange} maxLength={45} required />
              </label>
            </div>

            <label>
              Je préfère être contacté par
              <select name="canal_contact_favoris" value={form.canal_contact_favoris} onChange={handleChange}>
                <option value="email">Email</option>
                <option value="telephone">Téléphone</option>
              </select>
            </label>
          </>
        )}

        <label>
          Mot de passe
          <input type="password" name="password" value={form.password} onChange={handleChange} required />
        </label>

        {isSignup && (
          <label>
            Confirmer le mot de passe
            <input type="password" name="confirm" value={form.confirm} onChange={handleChange} required />
          </label>
        )}

        {error && <p className="form-error">{error}</p>}

        <button className="btn btn-full" disabled={loading}>
          {loading ? "Patiente..." : isSignup ? "Créer mon compte" : "Me connecter"}
        </button>

        <p className="auth-switch">
          {isSignup ? (
            <>Déjà membre ? <Link href="/login">Connexion</Link></>
          ) : (
            <>Pas encore de compte ? <Link href="/signup">Inscription</Link></>
          )}
        </p>
      </form>
    </section>
  );
}