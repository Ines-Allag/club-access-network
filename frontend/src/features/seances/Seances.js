"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Empty, Icon, Modal, Progress, Skeleton, Tabs, Toast } from "@/components/ui";
import { useSession } from "@/features/auth/session";
import { dateCourte, majuscule } from "@/lib/format";
import { lireSeancesEnCache, listerSeances, reserverSeance } from "./api";

const NIVEAUX = ["débutant", "intermédiaire", "avancé"];
const VUES = ["Semaine", "Liste"];
const FILTRES_VIDES = { niveau: "", jour: "", coach: "", mesReservations: false };

const jourCourt = (iso) =>
  majuscule(new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short" }));
const numeroJour = (iso) => Number(iso.slice(8, 10));

function Action({ seance, status, enCours, onReserver }) {
  const complet = seance.capacite - seance.inscrits <= 0;
  if (status === "out") {
    return <Button href="/login" variant="outline" full>Connectez-vous pour réserver</Button>;
  }
  if (seance.statut_reservation === "confirmée") {
    return <Button variant="outline" full disabled>Réservée ✓</Button>;
  }
  if (seance.statut_reservation === "en_attente") {
    return <Button variant="outline" full disabled>En attente de confirmation</Button>;
  }
  return (
    <Button full disabled={complet || status === "loading"} loading={enCours} loadingText="Réservation…" onClick={() => onReserver(seance)}>
      {complet ? "Complet" : "Réserver"}
    </Button>
  );
}

function SeanceCard({ seance, status, enCours, onReserver }) {
  const restantes = Math.max(0, seance.capacite - seance.inscrits);
  const remplissage = Math.round((seance.inscrits / seance.capacite) * 100);
  const label = restantes === 0 ? "Complet" : `${restantes} place${restantes > 1 ? "s" : ""} restante${restantes > 1 ? "s" : ""}`;

  return (
    <Card className="course-card">
      <div className="course-card__top">
        <Badge tone={seance.niveau === "avancé" ? "warning" : "default"}>{seance.niveau}</Badge>
        <span>{jourCourt(seance.date)} {numeroJour(seance.date)}</span>
      </div>
      <h3>{seance.cours}</h3>
      <div className="course-time">{seance.debut}</div>
      <p><Icon name="clock" size={17} />Jusqu’à {seance.fin}</p>
      <p><Icon name="user" size={17} />{seance.coach}</p>
      <p><Icon name="map" size={17} />{seance.salle}</p>
      <Progress value={remplissage} label={label} />
      <Action seance={seance} status={status} enCours={enCours} onReserver={onReserver} />
    </Card>
  );
}

export default function Seances() {
  const { status } = useSession();
  const [donnees, setDonnees] = useState(() => ({
    liste: lireSeancesEnCache(),
    erreur: "",
  }));
  const [forceReload, setForceReload] = useState(0);
  const [vue, setVue] = useState(VUES[0]);
  const [filtres, setFiltres] = useState(FILTRES_VIDES);
  const [enCours, setEnCours] = useState(null);
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    if (status === "loading") return;
    let annule = false;
    listerSeances({ force: forceReload > 0 }).then((res) => {
      if (annule) return;
      if (!res.ok) {
        setDonnees((prev) => ({ liste: prev.liste ?? [], erreur: res.message }));
        return;
      }
      setDonnees((prev) => {
        if (prev.liste !== null && !res.changed && !prev.erreur) return prev;
        return { liste: res.seances, erreur: "" };
      });
    });
    return () => { annule = true; };
  }, [forceReload, status]);

  const fermerModal = useCallback(() => setConfirmation(null), []);
  const changer = (cle, valeur) => setFiltres((f) => ({ ...f, [cle]: valeur }));

  async function reserver(seance) {
    setMessage("");
    setEnCours(seance.id);
    const res = await reserverSeance(seance.id);
    setEnCours(null);
    if (!res.ok) {
      setMessage(res.message);
      return;
    }
    setConfirmation({ email: res.email });
    setForceReload((v) => v + 1);
  }

  const liste = donnees.liste ?? [];
  const jours = [...new Set(liste.map((s) => s.date))];
  const coachs = [...new Set(liste.map((s) => s.coach))].sort();
  const filtreActif = Boolean(filtres.niveau || filtres.jour || filtres.coach || filtres.mesReservations);
  const visibles = liste.filter(
    (s) =>
      (!filtres.niveau || s.niveau === filtres.niveau) &&
      (!filtres.jour || s.date === filtres.jour) &&
      (!filtres.coach || s.coach === filtres.coach) &&
      (!filtres.mesReservations || s.statut_reservation)
  );

  return (
    <div className="page container">
      <header className="page-head">
        <div>
          <p className="eyebrow">Planning</p>
          <h1>Trouvez votre séance.</h1>
          <p>Réservez votre place jusqu’à 30 minutes avant le début.</p>
        </div>
        <Tabs items={VUES} active={vue} onChange={setVue} label="Affichage" />
      </header>

      <div className="filterbar" role="group" aria-label="Filtres">
        <span>Filtrer par</span>
        {["", ...NIVEAUX].map((n) => (
          <button key={n || "tous"} type="button" className={filtres.niveau === n ? "active" : ""} aria-pressed={filtres.niveau === n} onClick={() => changer("niveau", n)}>
            {n ? majuscule(n) : "Tous"}
          </button>
        ))}
        {status === "in" && (
          <button type="button" className={`reserved-filter ${filtres.mesReservations ? "active" : ""}`} aria-pressed={filtres.mesReservations} onClick={() => changer("mesReservations", !filtres.mesReservations)}>
            <Icon name="check" size={15} />Mes réservations
          </button>
        )}
        <select className={filtres.jour ? "active" : ""} aria-label="Filtrer par jour" value={filtres.jour} onChange={(e) => changer("jour", e.target.value)}>
          <option value="">Tous les jours</option>
          {jours.map((j) => <option key={j} value={j}>{majuscule(dateCourte(j))}</option>)}
        </select>
        <select className={filtres.coach ? "active" : ""} aria-label="Filtrer par coach" value={filtres.coach} onChange={(e) => changer("coach", e.target.value)}>
          <option value="">Tous les coachs</option>
          {coachs.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {vue === "Semaine" && jours.length > 0 && (
        <div className="weekbar">
          {jours.map((j) => (
            <button key={j} type="button" className={filtres.jour === j ? "active" : ""} aria-pressed={filtres.jour === j} onClick={() => changer("jour", filtres.jour === j ? "" : j)}>
              <span>{jourCourt(j)}</span>
              <b>{numeroJour(j)}</b>
            </button>
          ))}
        </div>
      )}

      {message && <Toast tone="error" onClose={() => setMessage("")}>{message}</Toast>}
      {donnees.erreur && (
        <Toast tone="error">{donnees.erreur} <button type="button" className="text-link" onClick={() => setForceReload((v) => v + 1)}>Réessayer</button></Toast>
      )}

      {donnees.liste === null ? (
        <div className="course-grid">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton height={24} width="40%" />
              <Skeleton height={44} />
              <Skeleton height={16} />
              <Skeleton height={44} />
            </Card>
          ))}
        </div>
      ) : visibles.length > 0 ? (
        <div className={`course-grid ${vue === "Liste" ? "list" : ""}`}>
          {visibles.map((s) => (
            <SeanceCard key={s.id} seance={s} status={status} enCours={enCours === s.id} onReserver={reserver} />
          ))}
        </div>
      ) : (
        <Card>
          <Empty
            icon="filter"
            title={filtres.mesReservations ? "Aucune réservation trouvée" : "Aucune séance trouvée"}
            text={filtreActif ? "Essayez un autre jour, niveau ou coach." : "Aucune séance n’est programmée pour le moment."}
            action={filtreActif ? <Button variant="outline" onClick={() => setFiltres(FILTRES_VIDES)}>Effacer les filtres</Button> : undefined}
          />
        </Card>
      )}

      <Modal
        open={confirmation !== null}
        onClose={fermerModal}
        title="Confirmez votre réservation."
        icon="mail"
        actions={<Button onClick={fermerModal}>J’ai compris</Button>}
      >
        <p>
          Un email de confirmation a été envoyé à <strong>{confirmation?.email}</strong>. Cliquez sur le lien
          dans les <strong>30 minutes</strong> pour conserver votre place.
        </p>
      </Modal>
    </div>
  );
}