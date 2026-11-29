"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Badge, Button, Card, Field, Icon, SelectField, Skeleton, Stepper, Toast } from "@/components/ui";
import { useSession } from "@/features/auth/session";
import { dateLongue, euro } from "@/lib/format";
import { OFFRES, REMISE_ENTREPRISE, REMISE_ETUDIANT, getOffre, prixFinal, prixParMois } from "@/lib/offres";
import {
  ENTREPRISES_PARTENAIRES,
  TYPES_CONTRAT,
  confirmerCodeVerification,
  envoyerCodeVerification,
  souscrireAbonnement,
} from "./api";

const ETAPES = ["Formule", "Tarif réduit", "Paiement"];

const TARIFS = [
  { id: "standard", label: "Tarif standard", remise: 0 },
  { id: "etudiant", label: `Étudiant (−${Math.round(REMISE_ETUDIANT * 100)} %)`, remise: REMISE_ETUDIANT },
  { id: "entreprise", label: `Entreprise (−${Math.round(REMISE_ENTREPRISE * 100)} %)`, remise: REMISE_ENTREPRISE },
];

const formatCarte = (v) =>
  v
    .replace(/\D/g, "")
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");

const formatExpiration = (v) => {
  const digits = v.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

export default function Paiement() {
  const searchParams = useSearchParams();
  const { status, user } = useSession();

  const paramOffre = searchParams.get("offre");
  const paramTarif = searchParams.get("tarif");

  const [step, setStep] = useState(0);
  const [offreId, setOffreId] = useState(() => (getOffre(paramOffre) ? paramOffre : "trimestriel"));
  const [tarif, setTarif] = useState(() =>
    ["standard", "etudiant", "entreprise"].includes(paramTarif) ? paramTarif : "standard"
  );
  const [prevParams, setPrevParams] = useState({ offre: paramOffre, tarif: paramTarif });
  const [summaryOpen, setSummaryOpen] = useState(false);

  if (paramOffre !== prevParams.offre || paramTarif !== prevParams.tarif) {
    setPrevParams({ offre: paramOffre, tarif: paramTarif });
    if (paramOffre && getOffre(paramOffre)) setOffreId(paramOffre);
    if (paramTarif && ["standard", "etudiant", "entreprise"].includes(paramTarif)) setTarif(paramTarif);
  }

  const [verifEmail, setVerifEmail] = useState("");
  const [entreprise, setEntreprise] = useState(ENTREPRISES_PARTENAIRES[0]);
  const [typeContrat, setTypeContrat] = useState(TYPES_CONTRAT[0]);
  const [otpEnvoye, setOtpEnvoye] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [remiseVerifiee, setRemiseVerifiee] = useState(null);
  const [verifErrors, setVerifErrors] = useState({});
  const [verifMessage, setVerifMessage] = useState("");
  const [verifLoading, setVerifLoading] = useState(false);

  const [carte, setCarte] = useState({ titulaire: "", numero: "", expiration: "", cvc: "" });
  const [carteErrors, setCarteErrors] = useState({});
  const [payMessage, setPayMessage] = useState("");
  const [payLoading, setPayLoading] = useState(false);

  const [abonnementCree, setAbonnementCree] = useState(null);

  const offre = getOffre(offreId) || OFFRES[1];
  const tauxApercu = tarif === "etudiant" ? REMISE_ETUDIANT : tarif === "entreprise" ? REMISE_ENTREPRISE : 0;
  const remiseAppliquee = remiseVerifiee && remiseVerifiee.type === tarif ? tauxApercu : 0;
  const montantRemise = offre.prix * remiseAppliquee;
  const total = prixFinal(offre, remiseAppliquee);

  function changerTarif(nouveauTarif) {
    setTarif(nouveauTarif);
    setOtpEnvoye(false);
    setOtpCode("");
    setVerifErrors({});
    setVerifMessage("");
    if (remiseVerifiee?.type !== nouveauTarif) {
      setRemiseVerifiee(null);
    }
  }

  async function demanderCode(e) {
    e.preventDefault();
    setVerifErrors({});
    setVerifMessage("");
    setVerifLoading(true);
    const res = await envoyerCodeVerification({
      type: tarif,
      email: verifEmail,
      entreprise,
      type_contrat: typeContrat,
    });
    setVerifLoading(false);

    if (!res.ok) {
      setVerifErrors(res.errors ?? {});
      setVerifMessage(res.message);
      return;
    }
    setOtpEnvoye(true);
    setOtpCode("");
  }

  async function validerCode(e) {
    e.preventDefault();
    setVerifMessage("");
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setVerifMessage("Saisissez le code à 6 chiffres reçu par email.");
      return;
    }
    setVerifLoading(true);
    const res = await confirmerCodeVerification({ type: tarif, code: otpCode });
    setVerifLoading(false);

    if (!res.ok) {
      setVerifMessage(res.message);
      return;
    }
    setRemiseVerifiee(res.remise);
    setOtpEnvoye(false);
  }

  function validerEtapeTarif() {
    setVerifMessage("");
    if (tarif !== "standard" && remiseVerifiee?.type !== tarif) {
      setVerifMessage("Vérifiez votre code reçu par email pour appliquer ce tarif réduit, ou repassez au tarif standard.");
      return;
    }
    setStep(2);
  }

  function validerChampsCarte() {
    const errs = {};
    if (carte.titulaire.trim().length < 2) errs.titulaire = "Nom du titulaire requis.";
    if (carte.numero.replace(/\s/g, "").length !== 16) errs.numero = "Numéro de carte à 16 chiffres requis.";
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(carte.expiration)) errs.expiration = "Format MM/AA requis.";
    if (!/^\d{3,4}$/.test(carte.cvc)) errs.cvc = "Cryptogramme à 3 ou 4 chiffres.";
    return errs;
  }

  async function payer(e) {
    e.preventDefault();
    setPayMessage("");
    const errs = validerChampsCarte();
    if (Object.keys(errs).length) {
      setCarteErrors(errs);
      return;
    }

    setPayLoading(true);
    const res = await souscrireAbonnement({
      offreId: offre.id,
      tarif,
      remiseInfo: remiseAppliquee > 0 ? remiseVerifiee : null,
      paiement: carte,
    });
    setPayLoading(false);

    if (!res.ok) {
      setPayMessage(res.message);
      return;
    }
    setAbonnementCree(res.abonnement);
  }

  if (status === "loading") {
    return (
      <div className="page container">
        <header className="page-head">
          <div>
            <p className="eyebrow">Souscription</p>
            <h1>Rejoindre le club.</h1>
          </div>
        </header>
        <div className="checkout-grid">
          <Card>
            <Skeleton height={28} width="45%" />
            <Skeleton height={74} />
            <Skeleton height={74} />
            <Skeleton height={74} />
          </Card>
          <Card>
            <Skeleton height={24} width="60%" />
            <Skeleton height={110} />
            <Skeleton height={42} />
          </Card>
        </div>
      </div>
    );
  }

  if (status === "out") {
    return (
      <div className="page container">
        <Card className="checkout-auth-gate">
          <Badge tone="yellow">Connexion requise</Badge>
          <h1 style={{ marginTop: 18 }}>Connectez-vous pour souscrire.</h1>
          <p>
            Votre abonnement et votre accès 24/7 sont rattachés à votre compte membre STRONGER.
          </p>
          <div className="checkout-auth-gate__actions">
            <Button href="/login" icon="arrow">Se connecter</Button>
            <Button href="/signup" variant="outline">Créer un compte</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (abonnementCree) {
    return (
      <div className="page container">
        <Card className="checkout-success">
          <span className="success-icon"><Icon name="check" size={28} /></span>
          <h1>Bienvenue chez STRONGER, {user?.prenom} !</h1>
          <p>
            Votre abonnement <strong>{abonnementCree.nom}</strong> est actif dès aujourd’hui jusqu’au{" "}
            <strong>{dateLongue(abonnementCree.date_fin)}</strong>. Retrouvez tous vos détails sur votre espace membre.
          </p>
          <div className="summary-rows">
            <div>
              <span>Référence</span>
              <strong>{abonnementCree.id}</strong>
            </div>
            <div>
              <span>Formule</span>
              <strong>{abonnementCree.nom}</strong>
            </div>
            {abonnementCree.remise > 0 && (
              <div className="discount-line">
                <span>Tarif réduit appliqué</span>
                <strong>−{Math.round(abonnementCree.remise * 100)} %</strong>
              </div>
            )}
            <div>
              <span>Montant réglé</span>
              <strong>{euro(abonnementCree.montant)}</strong>
            </div>
          </div>
          <div className="checkout-success__actions">
            <Button href="/profil" icon="arrow">Accéder à mon profil</Button>
            <Button href="/seances" variant="outline">Réserver une séance</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="page container">
      <header className="page-head">
        <div>
          <p className="eyebrow">Souscription</p>
          <h1>Finalisez votre abonnement.</h1>
          <p>Sans frais de dossier · Accès immédiat après validation.</p>
        </div>
      </header>

      <Stepper items={ETAPES} active={step} />

      <div className="checkout-grid">
        <Card>
          {step === 0 && (
            <div>
              <h2>1. Choisissez votre formule</h2>
              <p>Toutes les formules incluent l’accès 24h/24, 7j/7 et les cours collectifs.</p>

              <div role="radiogroup" aria-label="Formule d'abonnement">
                {OFFRES.map((o) => {
                  const selected = o.id === offreId;
                  return (
                    <label key={o.id} className={`plan-choice ${selected ? "selected" : ""}`}>
                      <input
                        type="radio"
                        name="offre"
                        value={o.id}
                        checked={selected}
                        onChange={() => setOffreId(o.id)}
                      />
                      <strong>
                        {o.nom} {o.vedette && <Badge tone="yellow">Populaire</Badge>}
                      </strong>
                      <span>{o.sousTitre}</span>
                      <div className="plan-choice__price">
                        <strong>{euro(o.prix)}</strong>
                        <small>{o.mois > 1 ? `soit ${euro(prixParMois(o))}/mois` : o.periode}</small>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="checkout-nav">
                <Button href="/#offres" variant="ghost">Retour aux offres</Button>
                <Button onClick={() => setStep(1)} icon="arrow">Continuer</Button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2>2. Tarif réduit (optionnel)</h2>
              <p>Bénéficiez d’une remise sur justification par email professionnel ou étudiant.</p>

              <div className="discount-choice" role="group" aria-label="Type de tarif">
                {TARIFS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={tarif === t.id ? "active" : ""}
                    aria-pressed={tarif === t.id}
                    onClick={() => changerTarif(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tarif === "standard" && (
                <Toast tone="info">Tarif standard sélectionné. Aucune justification requise.</Toast>
              )}

              {tarif !== "standard" && (
                <div className="otp-box">
                  {remiseVerifiee?.type === tarif ? (
                    <Toast tone="success">
                      Éligibilité {tarif === "etudiant" ? "étudiante" : "entreprise"} confirmée ({remiseVerifiee.email}).
                      Remise de −{Math.round(tauxApercu * 100)} % appliquée !
                    </Toast>
                  ) : (
                    <>
                      {verifMessage && <Toast tone="error" onClose={() => setVerifMessage("")}>{verifMessage}</Toast>}

                      {tarif === "entreprise" && (
                        <div className="form-grid">
                          <SelectField
                            label="Entreprise partenaire"
                            value={entreprise}
                            onChange={(e) => setEntreprise(e.target.value)}
                            error={verifErrors.entreprise}
                          >
                            {ENTREPRISES_PARTENAIRES.map((ent) => (
                              <option key={ent} value={ent}>{ent}</option>
                            ))}
                          </SelectField>
                          <SelectField
                            label="Type de contrat"
                            value={typeContrat}
                            onChange={(e) => setTypeContrat(e.target.value)}
                            error={verifErrors.type_contrat}
                          >
                            {TYPES_CONTRAT.map((tc) => (
                              <option key={tc} value={tc}>{tc}</option>
                            ))}
                          </SelectField>
                        </div>
                      )}

                      <form onSubmit={demanderCode}>
                        <Field
                          label={tarif === "etudiant" ? "Adresse email étudiante" : "Adresse email professionnelle"}
                          type="email"
                          icon="mail"
                          placeholder={tarif === "etudiant" ? "prenom.nom@etu.univ.fr" : "prenom.nom@entreprise.fr"}
                          value={verifEmail}
                          onChange={(e) => setVerifEmail(e.target.value)}
                          error={verifErrors.email}
                          helper="Un code à 6 chiffres valable 10 minutes sera envoyé à cette adresse."
                        />
                        <Button type="submit" variant="outline" size="sm" loading={verifLoading} loadingText="Envoi…">
                          {otpEnvoye ? "Renvoyer le code" : "Envoyer le code de vérification"}
                        </Button>
                      </form>

                      {otpEnvoye && (
                        <form onSubmit={validerCode} style={{ marginTop: 20 }}>
                          <div className="otp-row">
                            <Field
                              label="Code à 6 chiffres"
                              inputMode="numeric"
                              maxLength={6}
                              placeholder="123456"
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            />
                            <Button type="submit" loading={verifLoading} loadingText="Vérification…">
                              Valider le code
                            </Button>
                          </div>
                        </form>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="checkout-nav">
                <Button variant="ghost" onClick={() => setStep(0)}>Retour</Button>
                <Button onClick={validerEtapeTarif} icon="arrow">Continuer vers le paiement</Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <form onSubmit={payer} noValidate>
              <h2>3. Paiement sécurisé</h2>
              <p>Votre accès est activé immédiatement après validation du règlement.</p>

              {payMessage && <Toast tone="error" onClose={() => setPayMessage("")}>{payMessage}</Toast>}

              <div className="pay-card">
                <div className="pay-card__head">
                  <strong>Carte bancaire</strong>
                  <Badge>CB · Visa · Mastercard</Badge>
                </div>

                <Field
                  label="Titulaire de la carte"
                  placeholder={`${user?.prenom ?? "Marie"} ${user?.nom ?? "Bernard"}`}
                  autoComplete="cc-name"
                  value={carte.titulaire}
                  onChange={(e) => {
                    setCarte((c) => ({ ...c, titulaire: e.target.value }));
                    setCarteErrors((err) => ({ ...err, titulaire: undefined }));
                  }}
                  error={carteErrors.titulaire}
                />

                <Field
                  label="Numéro de carte"
                  inputMode="numeric"
                  placeholder="4970 1234 5678 9012"
                  autoComplete="cc-number"
                  value={carte.numero}
                  onChange={(e) => {
                    setCarte((c) => ({ ...c, numero: formatCarte(e.target.value) }));
                    setCarteErrors((err) => ({ ...err, numero: undefined }));
                  }}
                  error={carteErrors.numero}
                />

                <div className="form-grid">
                  <Field
                    label="Expiration"
                    inputMode="numeric"
                    placeholder="09/28"
                    autoComplete="cc-exp"
                    value={carte.expiration}
                    onChange={(e) => {
                      setCarte((c) => ({ ...c, expiration: formatExpiration(e.target.value) }));
                      setCarteErrors((err) => ({ ...err, expiration: undefined }));
                    }}
                    error={carteErrors.expiration}
                  />
                  <Field
                    label="Cryptogramme (CVC)"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="123"
                    autoComplete="cc-csc"
                    value={carte.cvc}
                    onChange={(e) => {
                      setCarte((c) => ({ ...c, cvc: e.target.value.replace(/\D/g, "").slice(0, 4) }));
                      setCarteErrors((err) => ({ ...err, cvc: undefined }));
                    }}
                    error={carteErrors.cvc}
                  />
                </div>

                <p className="secure-note">
                  <Icon name="lock" size={16} /> Paiement chiffré SSL · Aucune donnée bancaire conservée.
                </p>
              </div>

              <div className="checkout-nav">
                <Button variant="ghost" onClick={() => setStep(1)}>Retour</Button>
                <Button type="submit" size="lg" loading={payLoading} loadingText="Validation…">
                  Payer {euro(total)}
                </Button>
              </div>
            </form>
          )}
        </Card>

        <aside className={`summary ${summaryOpen ? "open" : ""}`} aria-label="Récapitulatif de commande">
          <button
            type="button"
            className="summary-toggle"
            aria-expanded={summaryOpen}
            onClick={() => setSummaryOpen((o) => !o)}
          >
            <span>Récapitulatif · {offre.nom}</span>
            <span>{euro(total)}</span>
          </button>

          <Card>
            <h3>Récapitulatif</h3>
            <div className="summary-rows">
              <div>
                <span>Formule {offre.nom}</span>
                <strong>{euro(offre.prix)}</strong>
              </div>
              <div>
                <span>Engagement</span>
                <span>{offre.mois === 1 ? "1 mois" : `${offre.mois} mois`}</span>
              </div>
              <div>
                <span>Frais d’inscription</span>
                <span>Offerts</span>
              </div>
              {remiseAppliquee > 0 && (
                <div className="discount-line">
                  <span>
                    Remise {tarif === "etudiant" ? "Étudiant" : remiseVerifiee?.entreprise} (−
                    {Math.round(remiseAppliquee * 100)} %)
                  </span>
                  <strong>−{euro(montantRemise)}</strong>
                </div>
              )}
              {tarif !== "standard" && remiseAppliquee === 0 && (
                <div>
                  <span>Tarif {tarif === "etudiant" ? "étudiant" : "entreprise"}</span>
                  <span className="muted">En attente de code</span>
                </div>
              )}
            </div>
            <div className="summary-total">
              <span>Total TTC</span>
              <strong>{euro(total)}</strong>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}