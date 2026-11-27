-- Fusion personnel + coach en une seule table "coach", suppression de receptionniste. À exécuter UNE fois, sur une base déjà existante.

BEGIN;
SET search_path TO club;

-- Les attributs de coach deviennent des colonnes de personnel
ALTER TABLE personnel
    ADD COLUMN specialite        specialite_coach_enum,
    ADD COLUMN date_certif       DATE,
    ADD COLUMN niveau_experience niveau_experience_enum;

UPDATE personnel p
   SET specialite = c.specialite, date_certif = c.date_certif, niveau_experience = c.niveau_experience
  FROM coach c
 WHERE c.id_pers = p.id_pers;

-- Plus de réceptionniste.
ALTER TABLE seance DROP COLUMN id_receptionniste;

DROP TRIGGER trg_excl_coach           ON coach;
DROP TRIGGER trg_excl_receptionniste  ON receptionniste;

DELETE FROM personnel WHERE id_pers NOT IN (SELECT id_pers FROM coach);   -- les anciens réceptionnistes

-- Détacher les clés étrangères qui pointaient vers l'ancienne table coach
ALTER TABLE seance    DROP CONSTRAINT seance_id_coach_fkey;
ALTER TABLE qualifier DROP CONSTRAINT qualifier_id_pers_coach_fkey;

DROP TABLE receptionniste;
DROP TABLE coach;

-- personnel devient "coach"
ALTER TABLE personnel RENAME TO coach;
ALTER TABLE coach RENAME CONSTRAINT personnel_pkey      TO coach_pkey;
ALTER TABLE coach RENAME CONSTRAINT personnel_email_key TO coach_email_key;
ALTER TABLE coach
    ALTER COLUMN specialite        SET NOT NULL,
    ALTER COLUMN date_certif       SET NOT NULL,
    ALTER COLUMN niveau_experience SET NOT NULL,
    ADD CONSTRAINT coach_date_certif_check
        CHECK (date_certif > DATE '1900-01-01' AND date_certif <= CURRENT_DATE);

-- Recréer les clés étrangères (mêmes règles qu'avant)
ALTER TABLE seance    ADD CONSTRAINT seance_id_coach_fkey
    FOREIGN KEY (id_coach) REFERENCES coach(id_pers) ON UPDATE CASCADE;
ALTER TABLE qualifier ADD CONSTRAINT qualifier_id_pers_coach_fkey
    FOREIGN KEY (id_pers_coach) REFERENCES coach(id_pers) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE abonnement
    ADD COLUMN date_paiement DATE,
    ADD COLUMN montant       NUMERIC(6,2),
    ADD COLUMN mode_paiement mode_paiement_enum;

UPDATE abonnement a
   SET date_paiement = p.date_paiement, montant = p.montant, mode_paiement = p.mode_paiement
  FROM paiement p
 WHERE p.id_abonnement = a.id_abonnement;


DROP TABLE paiement;

ALTER TABLE abonnement
    ALTER COLUMN date_paiement SET NOT NULL,
    ALTER COLUMN montant       SET NOT NULL,
    ALTER COLUMN mode_paiement SET NOT NULL,
    ADD CONSTRAINT abonnement_date_paiement_check CHECK (date_paiement <= CURRENT_DATE),
    -- Le montant dépend maintenant du type de l'abonnement, dans la même ligne : une CHECK suffit.
    ADD CONSTRAINT chk_montant_tarif CHECK (
           (type_abonnement = 'mensuel'     AND montant IN (29.90,  ROUND(29.90  * (1 - 0.20), 2), ROUND(29.90  * (1 - 0.10), 2)))
        OR (type_abonnement = 'trimestriel' AND montant IN (79.90,  ROUND(79.90  * (1 - 0.20), 2), ROUND(79.90  * (1 - 0.10), 2)))
        OR (type_abonnement = 'annuel'      AND montant IN (299.90, ROUND(299.90 * (1 - 0.20), 2), ROUND(299.90 * (1 - 0.10), 2)))
    );

COMMIT;
