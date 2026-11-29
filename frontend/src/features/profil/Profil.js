"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Icon,
  Modal,
  Panel,
  Progress,
  RadioGroup,
  Skeleton,
  Toast,
} from "@/components/ui";
import { CANAUX, valider } from "@/features/auth/rules";
import { deconnecter, useSession } from "@/features/auth/session";
import { dateCourte, dateLongue, euro, majuscule, telephone } from "@/lib/format";
import {
  annulerMaReservation,
  chargerAbonnements,
  chargerSeances,
  deposerCertificat,
  lireAbonnementsEnCache,
  lireCertificat,
  lireCertificatEnCache,
  lireSeancesEnCache,
  modifierProfil,
} from "./api";

const JOURS_PAR_MOIS = { mensuel: 30, trimestriel: 90, annuel: 365 };

function calculerJoursRestants(abonnement) {
  if (!abonnement?.date_fin) return { restants: 0, total: 30, pourcentage: 0 };
  const fin = new Date(`${abonnement.date_fin}T23:59:59`).getTime();
  const debut = abonnement.date_debut
    ? new Date(`${abonnement.date_debut}T00:00:00`).getTime()
    : fin - (JOURS_PAR_MOIS[abonnement.type_abonnement] || 30) * 86400000;
  const total = Math.max(1, Math.round((fin - debut) / 86400000));
  const restants = Math.max(0, Math.ceil((fin - Date.now()) / 86400000));
  const pourcentage = Math.max(0, Math.min(100, Math.round((restants / total) * 100)));
  return { restants, total, pourcentage };
}

export default function Profil() {
  const router = useRouter();
  const { status, user } = useSession();

  const [donnees, setDonnees] = useState(() => {
    const abn = lireAbonnementsEnCache();
    const sea = lireSeancesEnCache();
    const cert = lireCertificatEnCache();
    const hasCache = abn !== null || sea !== null || cert !== null;
    return {
      loading: !hasCache,
      abonnements: abn ?? [],
      seances: sea ?? [],
      certificat: cert ?? null,
      erreur: "",
    };
  });
  const [forceReload, setForceReload] = useState(0);

  const [edition, setEdition] = useState(false);
  const [form, setForm] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [saveLoading, setSaveLoading] = useState(false);

  const [toast, setToast] = useState(null);
  const [annulationCible, setAnnulationCible] = useState(null);
  const [annulationLoading, setAnnulationLoading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "in") return;
    let annule = false;
    const force = forceReload > 0;
    Promise.all([
      chargerAbonnements({ force }),
      chargerSeances({ force }),
      lireCertificat({ force }),
    ]).then(([resAbn, resSeances, resCert]) => {
      if (annule) return;
      const premiereErreur =
        (!resAbn.ok && resAbn.message) ||
        (!resSeances.ok && resSeances.message) ||
        (!resCert.ok && resCert.message) ||
        "";
      const anyChanged = resAbn.changed || resSeances.changed || resCert.changed;
      setDonnees((prev) => {
        if (!prev.loading && !anyChanged && prev.erreur === premiereErreur) return prev;
        return {
          loading: false,
          abonnements: resAbn.ok ? resAbn.abonnements : prev.abonnements,
          seances: resSeances.ok ? resSeances.seances : prev.seances,
          certificat: resCert.ok ? resCert.certificat : prev.certificat,
          erreur: premiereErreur,
        };
      });
    });
    return () => {
      annule = true;
    };
  }, [status, forceReload]);

  if (status === "loading" || status === "out") {
    return (
      <div className="container">
        <div className="profile-head">
          <div className="profile-id">
            <Skeleton height={78} width="78px" />
            <div style={{ width: 240 }}>
              <Skeleton height={32} />
              <Skeleton height={16} width="70%" />
            </div>
          </div>
        </div>
        <div className="profile-grid">
          <Card>
            <Skeleton height={24} width="40%" />
            <Skeleton height={140} />
          </Card>
          <Card>
            <Skeleton height={180} />
          </Card>
        </div>
      </div>
    );
  }

  const initiales = `${user.prenom?.[0] ?? ""}${user.nom?.[0] ?? ""}`.toUpperCase();
  const membreNum = user.numero || (user.id_adherent ? `STG-${String(user.id_adherent).padStart(5, "0")}` : "STG-00001");
  const abonnementActif = donnees.abonnements.find((a) => a.statut === "actif") ?? null;
  const { restants, pourcentage } = calculerJoursRestants(abonnementActif);

  const reservationsActives = donnees.seances.filter(
    (s) => s.statut_reservation === "confirmée" || s.statut_reservation === "en_attente"
  );
  const prochaineSeance = reservationsActives[0] ?? null;

  function ouvrirEdition() {
    setForm({
      prenom: user.prenom ?? "",
      nom: user.nom ?? "",
      telephone: user.telephone ?? "",
      code_postal: user.code_postal ?? "",
      ville: user.ville ?? "",
      canal_contact_favoris: user.canal_contact_favoris ?? "email",
    });
    setFormErrors({});
    setEdition(true);
  }

  async function enregistrerProfil(e) {
    e.preventDefault();
    const errs = valider(["prenom", "nom", "telephone", "code_postal", "ville"], form);
    if (Object.keys(errs).length) {
      setFormErrors(errs);
      return;
    }

    setSaveLoading(true);
    const res = await modifierProfil(form);
    setSaveLoading(false);

    if (!res.ok) {
      setFormErrors(res.errors ?? {});
      setToast({ tone: "error", text: res.message || "Impossible d'enregistrer les modifications." });
      return;
    }

    setEdition(false);
    setToast({ tone: "success", text: "Vos informations personnelles ont été mises à jour." });
  }

  async function confirmerAnnulation() {
    if (!annulationCible) return;
    setAnnulationLoading(true);
    const res = await annulerMaReservation(annulationCible.id);
    setAnnulationLoading(false);
    setAnnulationCible(null);

    if (!res.ok) {
      setToast({ tone: "error", text: res.message });
      return;
    }
    setToast({ tone: "success", text: `Votre réservation pour ${annulationCible.cours} a été annulée.` });
    setForceReload((v) => v + 1);
  }

  async function changerCertificat(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await deposerCertificat(file);
    if (res.ok) {
      setDonnees((d) => ({ ...d, certificat: res.certificat }));
      setToast({ tone: "success", text: "Certificat médical enregistré." });
    } else {
      setToast({ tone: "error", text: res.message || "Échec de l'envoi du certificat." });
    }
  }

  function seDeconnecter() {
    deconnecter();
    router.push("/");
  }

  return (
    <div className="container">
      <header className="profile-head">
        <div className="profile-id">
          <span className="avatar-xl">{initiales || "ST"}</span>
          <div>
            <Badge tone="yellow">Membre {membreNum}</Badge>
            <h1>
              {user.prenom} {user.nom}
            </h1>
            <p>{user.email}</p>
          </div>
        </div>
        <Button variant="outline" icon="logout" onClick={seDeconnecter}>
          Se déconnecter
        </Button>
      </header>

      {donnees.erreur && (
        <Toast tone="error">
          {donnees.erreur}{" "}
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setDonnees((d) => ({ ...d, erreur: "" }));
              setForceReload((v) => v + 1);
            }}
          >
            Réessayer
          </button>
        </Toast>
      )}

      {toast && (
        <Toast tone={toast.tone} onClose={() => setToast(null)}>
          {toast.text}
        </Toast>
      )}

      <section className="summary-strip" aria-label="Résumé du compte">
        <div>
          <span>Abonnement</span>
          <strong>{abonnementActif ? abonnementActif.nom : "Aucun abonnement actif"}</strong>
          <a href={abonnementActif ? "#abonnement" : "/paiement"}>
            {abonnementActif ? "Voir le détail" : "Souscrire maintenant"}
          </a>
        </div>
        <div>
          <span>Prochaine séance</span>
          <strong>{prochaineSeance ? prochaineSeance.cours : "Aucune réservation"}</strong>
          <a href={prochaineSeance ? "#prochaine-seance" : "/seances"}>
            {prochaineSeance ? `${majuscule(dateCourte(prochaineSeance.date))} · ${prochaineSeance.debut}` : "Explorer le planning"}
          </a>
        </div>
        <div>
          <span>Séances réservées</span>
          <strong>
            {reservationsActives.length} séance{reservationsActives.length > 1 ? "s" : ""}
          </strong>
          <a href="/seances">Réserver une place</a>
        </div>
        <div>
          <span>Certificat médical</span>
          <strong>{donnees.certificat?.statut === "valide" ? "Validé" : "À compléter"}</strong>
          <a href="#certificat">Gérer mon justificatif</a>
        </div>
      </section>

      <div className="profile-grid">
        <div>
          <Panel
            title="Informations personnelles"
            action={
              !edition && (
                <button type="button" className="panel-action" onClick={ouvrirEdition}>
                  <Icon name="edit" size={16} /> Modifier
                </button>
              )
            }
          >
            {edition && form ? (
              <form onSubmit={enregistrerProfil} noValidate>
                <div className="form-grid">
                  <Field
                    label="Prénom"
                    value={form.prenom}
                    onChange={(e) => setForm({ ...form, prenom: e.target.value })}
                    error={formErrors.prenom}
                  />
                  <Field
                    label="Nom"
                    value={form.nom}
                    onChange={(e) => setForm({ ...form, nom: e.target.value })}
                    error={formErrors.nom}
                  />
                  <Field
                    label="Téléphone"
                    type="tel"
                    value={form.telephone}
                    onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                    error={formErrors.telephone}
                  />
                  <Field
                    label="Code postal"
                    maxLength={5}
                    value={form.code_postal}
                    onChange={(e) => setForm({ ...form, code_postal: e.target.value })}
                    error={formErrors.code_postal}
                  />
                  <Field
                    className="span-2"
                    label="Ville"
                    value={form.ville}
                    onChange={(e) => setForm({ ...form, ville: e.target.value })}
                    error={formErrors.ville}
                  />
                  <RadioGroup
                    className="span-2"
                    label="Canal de contact préféré"
                    name="canal_profil"
                    options={CANAUX}
                    value={form.canal_contact_favoris}
                    onChange={(e) => setForm({ ...form, canal_contact_favoris: e.target.value })}
                  />
                </div>
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
                  <Button variant="ghost" onClick={() => setEdition(false)}>
                    Annuler
                  </Button>
                  <Button type="submit" loading={saveLoading} loadingText="Enregistrement…">
                    Enregistrer
                  </Button>
                </div>
              </form>
            ) : (
              <dl className="info-grid">
                <div>
                  <dt>Nom complet</dt>
                  <dd>
                    {user.prenom} {user.nom}
                  </dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>Téléphone</dt>
                  <dd>{telephone(user.telephone) || "—"}</dd>
                </div>
                <div>
                  <dt>Date de naissance</dt>
                  <dd>{dateLongue(user.date_naissance)}</dd>
                </div>
                <div>
                  <dt>Adresse</dt>
                  <dd>
                    {user.code_postal || user.ville ? `${user.code_postal ?? ""} ${user.ville ?? ""}`.trim() : "—"}
                  </dd>
                </div>
                <div>
                  <dt>Contact favori</dt>
                  <dd>{user.canal_contact_favoris === "telephone" ? "Téléphone" : "Email"}</dd>
                </div>
              </dl>
            )}
          </Panel>

          <div id="prochaine-seance">
            <Panel
              title="Prochaine réservation"
              action={
                <a href="/seances" className="panel-action">
                  Tout le planning <Icon name="arrow" size={16} />
                </a>
              }
            >
              {donnees.loading ? (
                <Skeleton height={64} />
              ) : prochaineSeance ? (
                <div className="next-session">
                  <div>
                    <Badge tone={prochaineSeance.statut_reservation === "confirmée" ? "success" : "warning"}>
                      {prochaineSeance.statut_reservation === "confirmée" ? "Confirmée" : "En attente"}
                    </Badge>
                    <h4>{prochaineSeance.cours}</h4>
                    <p>
                      {majuscule(dateCourte(prochaineSeance.date))} · {prochaineSeance.debut} – {prochaineSeance.fin} ·{" "}
                      {prochaineSeance.salle} ({prochaineSeance.coach})
                    </p>
                  </div>
                  <div className="next-session__actions">
                    <Button
                      variant="outline"
                      size="sm"
                      icon="trash"
                      onClick={() => setAnnulationCible(prochaineSeance)}
                    >
                      Annuler
                    </Button>
                  </div>
                </div>
              ) : (
                <Empty
                  icon="calendar"
                  title="Aucune séance à venir"
                  text="Réservez votre prochain cours collectif en quelques clics."
                  action={
                    <Button href="/seances" size="sm" icon="arrow">
                      Voir les séances
                    </Button>
                  }
                />
              )}
            </Panel>
          </div>

          <Panel title="Historique des abonnements" style={{ marginBottom: 0 }}>
            {donnees.loading ? (
              <>
                <Skeleton height={36} />
                <Skeleton height={36} />
              </>
            ) : donnees.abonnements.length > 0 ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Formule</th>
                      <th>Période</th>
                      <th>Tarif</th>
                      <th>Montant</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donnees.abonnements.map((abn) => (
                      <tr key={abn.id}>
                        <td>
                          <strong>{abn.nom}</strong>
                        </td>
                        <td>
                          {dateLongue(abn.date_debut)} → {dateLongue(abn.date_fin)}
                        </td>
                        <td>
                          {abn.remise > 0
                            ? `${majuscule(abn.tarif)} (−${Math.round(abn.remise * 100)} %)`
                            : "Standard"}
                        </td>
                        <td>{euro(abn.montant)}</td>
                        <td>
                          <Badge tone={abn.statut === "actif" ? "success" : "default"}>
                            {majuscule(abn.statut)}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                icon="dumbbell"
                title="Aucun abonnement enregistré"
                text="Choisissez une formule pour débloquer l'accès illimité 24h/24."
                action={
                  <Button href="/paiement" size="sm" icon="arrow">
                    Choisir une formule
                  </Button>
                }
              />
            )}
          </Panel>
        </div>

        <aside className="profile-aside">
          <div id="abonnement">
            {donnees.loading ? (
              <Card>
                <Skeleton height={160} />
              </Card>
            ) : abonnementActif ? (
              <Card className="sub-card">
                <div className="sub-card__top">
                  <Badge tone="dark">Actif</Badge>
                  <strong>{euro(abonnementActif.montant)}</strong>
                </div>
                <h3>Formule {abonnementActif.nom}</h3>
                <p>Valable jusqu’au {dateLongue(abonnementActif.date_fin)}</p>
                <Progress
                  value={pourcentage}
                  label={`${restants} jour${restants > 1 ? "s" : ""} restant${restants > 1 ? "s" : ""}`}
                />
                <Button href="/paiement" variant="outline" size="sm" full style={{ borderColor: "#000", color: "#000", marginTop: 12 }}>
                  Changer de formule
                </Button>
              </Card>
            ) : (
              <Card className="sub-card--empty">
                <Badge tone="warning">Inactif</Badge>
                <h3>Aucun abonnement actif</h3>
                <p>Souscrivez une formule Mensuelle, Trimestrielle ou Annuelle pour activer votre accès.</p>
                <Button href="/paiement" full icon="arrow">
                  Souscrire maintenant
                </Button>
              </Card>
            )}
          </div>

          <Panel
            id="certificat"
            title="Certificat médical"
            style={{ marginBottom: 0 }}
            action={
              <Badge tone={donnees.certificat?.statut === "valide" ? "success" : "warning"}>
                {donnees.certificat?.statut === "valide" ? "Valide" : "Non fourni"}
              </Badge>
            }
          >
            <p>
              {donnees.certificat?.statut === "valide"
                ? `Document « ${donnees.certificat.fichier} » validé jusqu'au ${dateLongue(donnees.certificat.date_validite)}.`
                : "Facultatif pour la musculation libre, recommandé pour les cours intensifs et la boxe."}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className="cert-file-input"
              onChange={changerCertificat}
            />
            <div style={{ marginTop: 18 }}>
              <Button variant="outline" size="sm" full onClick={() => fileInputRef.current?.click()}>
                {donnees.certificat?.statut === "valide" ? "Remplacer le fichier" : "Déposer un justificatif"}
              </Button>
            </div>
          </Panel>
        </aside>
      </div>

      <Modal
        open={annulationCible !== null}
        onClose={() => setAnnulationCible(null)}
        title="Annuler cette réservation ?"
        icon="alert"
        actions={
          <>
            <Button variant="ghost" onClick={() => setAnnulationCible(null)}>
              Conserver ma place
            </Button>
            <Button loading={annulationLoading} loadingText="Annulation…" onClick={confirmerAnnulation}>
              Confirmer l’annulation
            </Button>
          </>
        }
      >
        <p>
          Vous êtes sur le point d’annuler votre place pour <strong>{annulationCible?.cours}</strong> le{" "}
          {annulationCible ? `${dateCourte(annulationCible.date)} à ${annulationCible.debut}` : ""}.
        </p>
      </Modal>
    </div>
  );
}