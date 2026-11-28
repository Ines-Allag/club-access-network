"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_URL, DEMO_PROFIL, demoSession } from "@/lib/session";
import { euro } from "@/lib/offres";

const RE_TEL = /^0[1-9][0-9]{8}$/;
const RE_CP = /^[0-9]{5}$/;

// Données fictives (en vrai : GET /api/me/)
const PROFIL_DEMO = {
  id_adherent: "F04aB9f105zd",
  prenom: "Marie",
  nom: "Dupont",
  genre: "F",
  date_naissance: "2004-09-10",
  email: "d.marie@mail.me",
  telephone: "0772542481",
  code_postal: "95300",
  ville: "Pontoise",
  canal_contact_favoris: "email",
  etat_badge: "Actif",
  certif_medical_exp: "2027-09-10",
  statut_remise: "etudiant",
  remise: 0.1,
  abonnements: [
    { id_abonnement: 2, type_abonnement: "mensuel", date_debut: "2026-11-12", date_fin: "2026-12-12", statut: "actif", montant: 26.91 },
    { id_abonnement: 1, type_abonnement: "mensuel", date_debut: "2026-10-12", date_fin: "2026-11-12", statut: "expiré", montant: 26.91 },
  ],
  reservations: [
    { id_reservation: 5, cours: "Yoga débutant", date: "2026-12-07", debut: "18:00", fin: "19:00", salle: "Salle Zen", statut: "confirmée" },
    { id_reservation: 6, cours: "Zumba", date: "2026-12-11", debut: "18:30", fin: "19:30", salle: "Salle Cours Collectifs", statut: "en attente" },
  ],
};

const fmtDate = (iso) =>
  iso
    ? new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : "—";
const fmtTel = (t) => t.replace(/(\d{2})(?=\d)/g, "$1 ");
const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function ProfilPage() {
  const [profil, setProfil] = useState(null);
  const [etat, setEtat] = useState("chargement"); // chargement | ok | erreur
  const [edition, setEdition] = useState(false);
  const [form, setForm] = useState({});
  const [erreurEdition, setErreurEdition] = useState("");
  const [succes, setSucces] = useState("");
  const [saving, setSaving] = useState(false);
  const [deconnexion, setDeconnexion] = useState(false);

  useEffect(() => {
    if (DEMO_PROFIL) {
      demoSession.connecter(); // en démo : on se considère connecté en arrivant ici
      setProfil(PROFIL_DEMO);
      setEtat("ok");
      return;
    }
    fetch(`${API_URL}/api/me/`, { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) throw new Error();
        setProfil(await res.json());
        setEtat("ok");
      })
      .catch(() => setEtat("erreur"));
  }, []);

  function ouvrirEdition() {
    setForm({
      telephone: profil.telephone,
      code_postal: profil.code_postal,
      ville: profil.ville,
      canal_contact_favoris: profil.canal_contact_favoris,
    });
    setErreurEdition("");
    setSucces("");
    setEdition(true);
  }

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function sauvegarder(e) {
    e.preventDefault();
    setErreurEdition("");

    if (!RE_TEL.test(form.telephone)) return setErreurEdition("Téléphone invalide (10 chiffres, ex : 0772542481).");
    if (!RE_CP.test(form.code_postal)) return setErreurEdition("Code postal invalide (5 chiffres).");
    if (form.ville.trim().length === 0) return setErreurEdition("La ville est obligatoire.");

    const donnees = { ...form, ville: form.ville.trim() };
    setSaving(true);
    try {
      if (!DEMO_PROFIL) {
        const res = await fetch(`${API_URL}/api/me/`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(donnees),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) {
          setErreurEdition(data.error || "Modification impossible.");
          return;
        }
      }
      setProfil({ ...profil, ...donnees });
      setEdition(false);
      setSucces("Tes informations ont été mises à jour.");
    } catch {
      setErreurEdition("Serveur indisponible. Réessayez plus tard.");
    } finally {
      setSaving(false);
    }
  }

  async function seDeconnecter() {
    setDeconnexion(true);
    try {
      if (!DEMO_PROFIL) {
        await fetch(`${API_URL}/api/auth/logout/`, { method: "POST", credentials: "include" });
      }
    } catch {
      // même si le serveur ne répond pas, on quitte la page
    } finally {
      demoSession.deconnecter();
      window.location.href = "/"; // retour à l'accueil, avec le bouton Connexion
    }
  }

  if (etat === "chargement") return <p className="page">Chargement...</p>;
  if (etat === "erreur") {
    return (
      <section className="page">
        <p className="form-error">Impossible de charger ton profil. Réessaie plus tard.</p>
      </section>
    );
  }

  const abonnementActif = (profil.abonnements || []).find((a) => a.statut === "actif");
  const historique = (profil.abonnements || []).filter((a) => a !== abonnementActif);
  const certifOk = profil.certif_medical_exp && new Date(profil.certif_medical_exp + "T23:59:59") >= new Date();

  return (
    <section className="profile">
      {/* En-tête */}
      <div className="profile-header">
        <div className="avatar" aria-hidden="true">
          {profil.prenom[0]}
          {profil.nom[0]}
        </div>
        <div className="profile-title">
          <h1>Bonjour, {profil.prenom}</h1>
          <div className="tags">
            {abonnementActif ? <span className="tag tag-on">Abonné</span> : <span className="tag">Sans abonnement</span>}
            {profil.statut_remise === "etudiant" && <span className="tag tag-on">Étudiant -{profil.remise * 100} %</span>}
            {profil.statut_remise === "entreprise" && <span className="tag tag-on">Entreprise partenaire -{profil.remise * 100} %</span>}
          </div>
        </div>
        <button className="btn btn-outline" onClick={seDeconnecter} disabled={deconnexion}>
          {deconnexion ? "Déconnexion..." : "Se déconnecter"}
        </button>
      </div>

      <div className="profile-grid">
        {/* Informations */}
        <div className="panel panel-body">
          <div className="panel-head">
            <h2>Mes informations</h2>
            {!edition && (
              <button className="link-btn" onClick={ouvrirEdition}>
                Modifier
              </button>
            )}
          </div>

          {succes && <p className="verified">✓ {succes}</p>}

          {!edition ? (
            <dl className="info-grid">
              <div><dt>Nom</dt><dd>{profil.prenom} {profil.nom}</dd></div>
              <div><dt>Genre</dt><dd>{profil.genre}</dd></div>
              <div><dt>Date de naissance</dt><dd>{fmtDate(profil.date_naissance)}</dd></div>
              <div><dt>Email</dt><dd>{profil.email}</dd></div>
              <div><dt>Téléphone</dt><dd>{fmtTel(profil.telephone)}</dd></div>
              <div><dt>Adresse</dt><dd>{profil.code_postal} {profil.ville}</dd></div>
              <div><dt>Contact préféré</dt><dd>{profil.canal_contact_favoris === "email" ? "Email" : "Téléphone"}</dd></div>
              <div><dt>N° d&apos;adhérent</dt><dd>{profil.id_adherent}</dd></div>
            </dl>
          ) : (
            <form className="edit-form" onSubmit={sauvegarder} noValidate>
              <label>
                Téléphone
                <input name="telephone" value={form.telephone} onChange={handleChange} maxLength={10} />
              </label>
              <div className="row">
                <label>
                  Code postal
                  <input name="code_postal" value={form.code_postal} onChange={handleChange} maxLength={5} />
                </label>
                <label>
                  Ville
                  <input name="ville" value={form.ville} onChange={handleChange} maxLength={45} />
                </label>
              </div>
              <label>
                Contact préféré
                <select name="canal_contact_favoris" value={form.canal_contact_favoris} onChange={handleChange}>
                  <option value="email">Email</option>
                  <option value="telephone">Téléphone</option>
                </select>
              </label>
              <p className="muted">Le nom, l&apos;email et la date de naissance ne sont pas modifiables ici.</p>
              {erreurEdition && <p className="form-error">{erreurEdition}</p>}
              <div className="discount-choices">
                <button className="btn btn-small" disabled={saving}>
                  {saving ? "Enregistrement..." : "Enregistrer"}
                </button>
                <button type="button" className="link-btn" onClick={() => setEdition(false)}>
                  Annuler
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Abonnement */}
        <div className="panel panel-body">
          <h2>Mon abonnement</h2>
          {abonnementActif ? (
            <div className="sub-active">
              <p className="price">
                {maj(abonnementActif.type_abonnement)}
              </p>
              <p className="muted">
                Du {fmtDate(abonnementActif.date_debut)} au {fmtDate(abonnementActif.date_fin)}
              </p>
              <p>Montant réglé : {euro(abonnementActif.montant)}</p>
              <span className="tag tag-on">Actif</span>
            </div>
          ) : (
            <p className="muted">Tu n&apos;as pas d&apos;abonnement actif pour le moment.</p>
          )}
          <Link href={`/paiement?offre=${abonnementActif ? abonnementActif.type_abonnement : "mensuel"}`} className="btn btn-small">
            {abonnementActif ? "Changer d'abonnement" : "Prendre un abonnement"}
          </Link>

          {historique.length > 0 && (
            <>
              <h3 className="sub-title">Historique</h3>
              <ul className="rows">
                {historique.map((a) => (
                  <li key={a.id_abonnement}>
                    <span>
                      {maj(a.type_abonnement)} · {fmtDate(a.date_debut)} → {fmtDate(a.date_fin)}
                    </span>
                    <strong>{maj(a.statut)}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}

          {!profil.statut_remise && (
            <p className="muted">
              Étudiant ou salarié d&apos;une entreprise partenaire ? Tu peux faire valider ton statut au moment du paiement pour obtenir une remise.
            </p>
          )}
        </div>

        {/* Accès à la salle */}
        <div className="panel panel-body">
          <h2>Accès à la salle</h2>
          <ul className="rows">
            <li>
              <span>Badge d&apos;accès</span>
              <strong className={profil.etat_badge === "Actif" ? "ok" : "ko"}>{profil.etat_badge}</strong>
            </li>
            <li>
              <span>Certificat médical</span>
              <strong className={certifOk ? "ok" : "ko"}>
                {profil.certif_medical_exp
                  ? certifOk
                    ? `Valide jusqu'au ${fmtDate(profil.certif_medical_exp)}`
                    : `Expiré le ${fmtDate(profil.certif_medical_exp)}`
                  : "À fournir"}
              </strong>
            </li>
          </ul>
          {!certifOk && (
            <p className="muted">Sans certificat médical valide, l&apos;accès à la salle est refusé à la borne d&apos;entrée.</p>
          )}
        </div>

        {/* Séances */}
        <div className="panel panel-body">
          <h2>Mes séances</h2>
          {profil.reservations && profil.reservations.length > 0 ? (
            <ul className="rows">
              {profil.reservations.map((r) => (
                <li key={r.id_reservation}>
                  <span>
                    {r.cours}
                    <small>
                      {fmtDate(r.date)} · {r.debut}–{r.fin} · {r.salle}
                    </small>
                  </span>
                  <strong className={r.statut === "confirmée" ? "ok" : ""}>{maj(r.statut)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Tu n&apos;as pas encore réservé de séance.</p>
          )}
          <Link href="/seances" className="btn btn-small">
            Réserver une séance
          </Link>
        </div>
      </div>
    </section>
  );
}