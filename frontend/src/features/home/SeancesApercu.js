"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, Empty, Icon, Skeleton, Toast } from "@/components/ui";
import { lireSeancesEnCache } from "@/features/seances/api";
import { dateCourte, majuscule } from "@/lib/format";
import { chargerSeancesApercu } from "./api";
import SectionHead from "./SectionHead";

export default function SeancesApercu() {
  const [etat, setEtat] = useState(() => {
    const cached = lireSeancesEnCache();
    return {
      loading: cached === null,
      seances: cached ? cached.slice(0, 4) : [],
      erreur: "",
    };
  });
  const [forceReload, setForceReload] = useState(0);

  useEffect(() => {
    let annule = false;
    chargerSeancesApercu({ force: forceReload > 0 }).then((res) => {
      if (annule) return;
      if (!res.ok) {
        setEtat((prev) => ({ loading: false, seances: prev.seances, erreur: res.message }));
        return;
      }
      setEtat((prev) => {
        if (!prev.loading && !res.changed && !prev.erreur) return prev;
        return { loading: false, seances: res.seances, erreur: "" };
      });
    });
    return () => {
      annule = true;
    };
  }, [forceReload]);

  return (
    <section className="section classes-section" id="seances-apercu">
      <div className="container">
        <div className="section-head section-head--row">
          <SectionHead
            eyebrow="Cette semaine"
            title="Bougez ensemble."
            text="Des séances en petits groupes pour chaque niveau."
          />
          <Button href="/seances" variant="outline" icon="arrow">
            Tout le planning
          </Button>
        </div>

        {etat.erreur && (
          <Toast tone="error">
            {etat.erreur}{" "}
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setEtat((e) => ({ ...e, loading: e.seances.length === 0, erreur: "" }));
                setForceReload((v) => v + 1);
              }}
            >
              Réessayer
            </button>
          </Toast>
        )}

        {etat.loading ? (
          <div className="class-carousel">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="class-preview">
                <Skeleton height={24} width="45%" />
                <Skeleton height={28} width="75%" />
                <Skeleton height={16} />
                <Skeleton height={16} width="60%" />
              </Card>
            ))}
          </div>
        ) : etat.seances.length > 0 ? (
          <div className="class-carousel">
            {etat.seances.map((s, i) => (
              <Card key={s.id} className="class-preview">
                <div className="class-preview__num">0{i + 1}</div>
                <Badge tone={s.niveau === "avancé" ? "warning" : "default"}>{majuscule(s.niveau)}</Badge>
                <h3>{s.cours}</h3>
                <p>
                  <Icon name="calendar" size={16} />
                  {majuscule(dateCourte(s.date))} · {s.debut}
                </p>
                <p>
                  <Icon name="user" size={16} />
                  {s.coach}
                </p>
                <Link href="/seances" className="class-preview__link">
                  Voir la séance <Icon name="arrow" size={17} />
                </Link>
              </Card>
            ))}
          </div>
        ) : (
          !etat.erreur && (
            <Card className="class-preview">
              <Empty
                icon="calendar"
                title="Aucune séance programmée"
                text="Le planning de la semaine est en cours de mise à jour. Revenez très vite !"
                action={
                  <Button href="/seances" variant="outline" size="sm" icon="arrow">
                    Accéder au planning
                  </Button>
                }
              />
            </Card>
          )
        )}
      </div>
    </section>
  );
}