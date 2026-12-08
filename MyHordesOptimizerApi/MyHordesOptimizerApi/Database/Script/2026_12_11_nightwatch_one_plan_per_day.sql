-- ============================================================
-- Migration : nightwatch-one-plan-per-day
-- Description : un seul plan de veille par jour et par scénario. Pour chaque (scénario, jour)
--               dont le jour est >= jour courant de la ville, on garde le plan retenu
--               (plusieurs retenus ou aucun : le plus petit id, retenu de préférence),
--               on le marque retenu et on supprime les autres. Jours passés non touchés.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- Syntaxe MariaDB, comme les autres scripts.
-- ============================================================

-- 1. Plan gardé par (scénario, jour).
DROP
TEMPORARY TABLE IF EXISTS TmpNightwatchKeep;
CREATE
TEMPORARY TABLE TmpNightwatchKeep AS
SELECT p.idTownNightwatchSimulation          AS idSim,
       p.day,
       COALESCE(MIN(CASE WHEN p.isRetainedInSimulation = 1 THEN p.idTownNightwatchPlan END),
                MIN(p.idTownNightwatchPlan)) AS keepId
FROM TownNightwatchPlan p
         JOIN Town t ON t.idTown = p.idTown
WHERE p.idTownNightwatchSimulation IS NOT NULL
  AND p.day >= t.day
GROUP BY p.idTownNightwatchSimulation, p.day;

-- 2. Suppression des autres plans du même jour.
DELETE
p
FROM TownNightwatchPlan p
         JOIN TmpNightwatchKeep k ON k.idSim = p.idTownNightwatchSimulation AND k.day = p.day
WHERE p.idTownNightwatchPlan <> k.keepId;

-- 3. Le plan gardé est retenu.
UPDATE TownNightwatchPlan p
    JOIN TmpNightwatchKeep k
ON k.keepId = p.idTownNightwatchPlan
    SET p.isRetainedInSimulation = 1
WHERE p.isRetainedInSimulation = 0;

-- 4. Si le plan effectif du jour a été supprimé, le plan gardé du scénario retenu le devient.
UPDATE TownNightwatchPlan p
    JOIN TmpNightwatchKeep k
ON k.keepId = p.idTownNightwatchPlan
    JOIN TownNightwatchSimulation s ON s.idTownNightwatchSimulation = p.idTownNightwatchSimulation AND s.isRetained = 1
    SET p.isEffective = 1
WHERE p.isEffective = 0
  AND NOT EXISTS (SELECT 1
    FROM (SELECT idTown
    , day FROM TownNightwatchPlan WHERE isEffective = 1) e
    WHERE e.idTown = p.idTown
  AND e.day = p.day);

DROP
TEMPORARY TABLE TmpNightwatchKeep;
