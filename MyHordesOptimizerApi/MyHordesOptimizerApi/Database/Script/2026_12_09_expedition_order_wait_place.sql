-- ============================================================
-- Migration : expedition-order-wait-place
-- Description : consigne « Attendre » ciblant une place d'expédition
--               (idTargetExpeditionCitizen), utile quand la place n'a
--               pas encore de citoyen inscrit.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- Syntaxe MariaDB (BEGIN NOT ATOMIC), comme les autres scripts.
-- ============================================================

-- ON DELETE SET NULL : supprimer la place attendue fait attendre le groupe, comme pour idTargetUser.
DELIMITER
$$

BEGIN
NOT ATOMIC
ALTER TABLE ExpeditionOrder
    ADD COLUMN IF NOT EXISTS idTargetExpeditionCitizen INT (11) NULL;

IF
NOT EXISTS (SELECT 1
                   FROM information_schema.TABLE_CONSTRAINTS
                   WHERE TABLE_SCHEMA = DATABASE()
                     AND TABLE_NAME = 'ExpeditionOrder'
                     AND CONSTRAINT_NAME = 'ExpeditionOrder_fk_targetExpeditionCitizen') THEN
ALTER TABLE ExpeditionOrder
    ADD CONSTRAINT ExpeditionOrder_fk_targetExpeditionCitizen FOREIGN KEY (idTargetExpeditionCitizen) REFERENCES ExpeditionCitizen (idExpeditionCitizen) ON DELETE SET NULL;
END IF;
END $$

DELIMITER ;
