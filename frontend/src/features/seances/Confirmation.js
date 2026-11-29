"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Card, Icon, Skeleton } from "@/components/ui";
import { dateCourte } from "@/lib/format";
import { confirmerReservation } from "./api";

const MESSAGE_LIEN_INVALIDE = "Lien de confirmation invalide.";

export default function Confirmation() {
  const token = useSearchParams().get("token");
  const [etat, setEtat] = useState(
    token ? { statut: "chargement" } : { statut: "erreur", message: MESSAGE_LIEN_INVALIDE }
  );
  const dejaAppele = useRef(false);

  useEffect(() => {
    if (!token || dejaAppele.current) return;
    dejaAppele.current = true;
    confirmerReservation(token).then((res) =>
      setEtat(res.ok ? { statut: "ok", seance: res.seance } : { statut: "erreur", message: res.message })
    );
  }, [token]);

  const { seance } = etat;

  return (
    <div className="page container confirmation">
      <Card className="confirmation__card">
        {etat.statut === "chargement" && (
          <>
            <Skeleton height={58} width="58px" />
            <Skeleton height={32} width="70%" />
            <Skeleton height={16} />
          </>
        )}

        {etat.statut === "ok" && (
          <>
            <span className="success-icon"><Icon name="check" size={28} /></span>
            <h1>Votre place est réservée !</h1>
            <p>
              {seance
                ? `Rendez-vous ${dateCourte(seance.date)} à ${seance.debut} pour ${seance.cours}. Arrivez 10 minutes avant.`
                : "Votre réservation est confirmée. À très vite chez STRONGER !"}
            </p>
            <div className="confirmation__actions">
              <Button href="/seances" icon="arrow">Retour au planning</Button>
              <Button href="/profil" variant="outline">Voir mon profil</Button>
            </div>
          </>
        )}

        {etat.statut === "erreur" && (
          <>
            <span className="error-icon"><Icon name="clock" size={28} /></span>
            <h1>Confirmation impossible.</h1>
            <p>{etat.message}</p>
            <div className="confirmation__actions">
              <Button href="/seances">Retour au planning</Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}