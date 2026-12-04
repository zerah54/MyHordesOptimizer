-- ============================================================
-- Migration : town-nightwatch-scenario
-- Description : scénarios de veille. Les propositions libres de chaque ville sont rattachées
--               à un scénario « Veilles » ; marquage des propositions et scénarios retenus.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- Syntaxe MariaDB, comme les autres scripts.
-- ============================================================

ALTER TABLE TownNightwatchSimulation
    ADD COLUMN IF NOT EXISTS isRetained TINYINT(1) NOT NULL DEFAULT 0;

ALTER TABLE TownNightwatchPlan
    ADD COLUMN IF NOT EXISTS isRetainedInSimulation TINYINT(1) NOT NULL DEFAULT 0;

-- 1. Un scénario « Veilles » par ville ayant des propositions libres et pas encore de « Veilles » (casse exacte).
INSERT INTO TownNightwatchSimulation (idTown, name, lastDay, stock, version, idAuthor, idLastUpdateInfo, isRetained)
SELECT p.idTown,
       'Veilles',
       MAX(p.day),
       '{}',
       0,
       (SELECT o.idAuthor
        FROM TownNightwatchPlan o
        WHERE o.idTown = p.idTown
          AND o.idTownNightwatchSimulation IS NULL
        ORDER BY o.idTownNightwatchPlan
           LIMIT 1),
       NULL,
       0
FROM TownNightwatchPlan p
WHERE p.idTownNightwatchSimulation IS NULL
  AND NOT EXISTS (SELECT 1
    FROM TownNightwatchSimulation v
    WHERE v.idTown = p.idTown
  AND v.name COLLATE utf8mb4_bin = 'Veilles')
GROUP BY p.idTown;

-- 2. Rattachement des propositions libres au « Veilles » (plus petite id) de leur ville.
UPDATE TownNightwatchPlan p
    JOIN (SELECT idTown, MIN (idTownNightwatchSimulation) AS idSim
    FROM TownNightwatchSimulation
    WHERE name COLLATE utf8mb4_bin = 'Veilles'
    GROUP BY idTown) s
ON s.idTown = p.idTown
    SET p.idTownNightwatchSimulation = s.idSim
WHERE p.idTownNightwatchSimulation IS NULL;

-- 2b. lastDay des « Veilles » étendu au dernier jour de leurs propositions.
UPDATE TownNightwatchSimulation s
    JOIN (SELECT idTownNightwatchSimulation AS idSim, MAX (day) AS maxDay
    FROM TownNightwatchPlan
    WHERE idTownNightwatchSimulation IS NOT NULL
    GROUP BY idTownNightwatchSimulation) m
ON m.idSim = s.idTownNightwatchSimulation
    SET s.lastDay = GREATEST(s.lastDay, m.maxDay)
WHERE s.name COLLATE utf8mb4_bin = 'Veilles';

-- 3. Doublons de retenue par (scénario, jour) : on garde l'effective, sinon la plus petite id.
UPDATE TownNightwatchPlan p
    JOIN (SELECT idTownNightwatchSimulation AS idSim,
    day,
    COALESCE (MIN (CASE WHEN isEffective = 1 THEN idTownNightwatchPlan END), MIN (idTownNightwatchPlan)) AS keepId
    FROM TownNightwatchPlan
    WHERE idTownNightwatchSimulation IS NOT NULL
    AND isRetainedInSimulation = 1
    GROUP BY idTownNightwatchSimulation, day
    HAVING COUNT (*) > 1) k
ON k.idSim = p.idTownNightwatchSimulation AND k.day = p.day
    SET p.isRetainedInSimulation = 0
WHERE p.isRetainedInSimulation = 1
  AND p.idTownNightwatchPlan <> k.keepId;

-- 4. Proposition retenue là où il n'y en a aucune par (scénario, jour) : l'effective, sinon la plus petite id.
UPDATE TownNightwatchPlan p
    JOIN (SELECT idTownNightwatchSimulation AS idSim,
    day,
    COALESCE (MIN (CASE WHEN isEffective = 1 THEN idTownNightwatchPlan END), MIN (idTownNightwatchPlan)) AS pickId
    FROM TownNightwatchPlan
    WHERE idTownNightwatchSimulation IS NOT NULL
    GROUP BY idTownNightwatchSimulation, day
    HAVING SUM (isRetainedInSimulation) = 0) pick
ON pick.pickId = p.idTownNightwatchPlan
    SET p.isRetainedInSimulation = 1;

-- 5. Scénario retenu des villes qui n'en ont pas : celui portant l'effective du jour le plus récent
--    (le recalcul ne doit pas déplacer l'effective du soir), sinon « Veilles », sinon le plus ancien.
UPDATE TownNightwatchSimulation s
    JOIN (SELECT t.idTown,
    COALESCE (
    (SELECT e.idTownNightwatchSimulation
    FROM TownNightwatchPlan e
    JOIN TownNightwatchSimulation es ON es.idTownNightwatchSimulation = e.idTownNightwatchSimulation
    WHERE es.idTown = t.idTown
    AND e.isEffective = 1
    ORDER BY e.day DESC, e.idTownNightwatchPlan
    LIMIT 1),
    (SELECT MIN (v.idTownNightwatchSimulation)
    FROM TownNightwatchSimulation v
    WHERE v.idTown = t.idTown
    AND v.name COLLATE utf8mb4_bin = 'Veilles'),
    MIN (t.idTownNightwatchSimulation)) AS idSim
    FROM TownNightwatchSimulation t
    WHERE t.idTown NOT IN (SELECT r.idTown
    FROM (SELECT idTown FROM TownNightwatchSimulation WHERE isRetained = 1) r)
    GROUP BY t.idTown) pick
ON pick.idSim = s.idTownNightwatchSimulation
    SET s.isRetained = 1;

-- Contrôles (doivent être vides) :
-- SELECT idTown, COUNT(*) FROM TownNightwatchSimulation WHERE isRetained = 1 GROUP BY idTown HAVING COUNT(*) > 1;
-- SELECT idTownNightwatchSimulation, day, COUNT(*) FROM TownNightwatchPlan WHERE isRetainedInSimulation = 1 GROUP BY 1, 2 HAVING COUNT(*) > 1;
