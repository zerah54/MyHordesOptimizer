-- ============================================================
-- Migration : town-camping-simulation
-- Description : plusieurs simulations de camping massif par ville, dont une retenue. Les plans déjà
--               enregistrés sont rattachés à une simulation « Campings », retenue.
-- IDEMPOTENT. À exécuter APRÈS 2026_12_21_town_camping_plan.sql et AVANT le déploiement de l'API.
-- ============================================================

-- idTown : Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK.
CREATE TABLE IF NOT EXISTS TownCampingSimulation
(
    idTownCampingSimulation
    INT
(
    11
) NOT NULL AUTO_INCREMENT,
    idTown INT
(
    11
) NOT NULL,
    name VARCHAR
(
    64
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    isRetained TINYINT
(
    1
) NOT NULL DEFAULT 0,
    idAuthor INT
(
    11
) NOT NULL,
    idLastUpdateInfo INT
(
    11
) NULL,
    PRIMARY KEY
(
    idTownCampingSimulation
),
    KEY TownCampingSimulation_idTown
(
    idTown
)
    ) ENGINE = InnoDB
    DEFAULT CHARSET = utf8mb4
    COLLATE = utf8mb4_unicode_ci;

-- isEffective : nuit de la simulation retenue, figée une fois le jour passé.
ALTER TABLE TownCampingPlan
    ADD COLUMN IF NOT EXISTS idTownCampingSimulation INT (11) NULL AFTER idTown,
    ADD COLUMN IF NOT EXISTS isEffective TINYINT(1) NOT NULL DEFAULT 0 AFTER day;

-- Un plan ni rattaché ni effectif date d'avant ce script (une nuit détachée de sa simulation reste effective).
INSERT INTO TownCampingSimulation (idTown, name, isRetained, idAuthor)
SELECT p.idTown, 'Campings', 1, MIN(p.idAuthor)
FROM TownCampingPlan p
WHERE p.idTownCampingSimulation IS NULL
  AND p.isEffective = 0
  AND p.idTown NOT IN (SELECT s.idTown FROM TownCampingSimulation s)
GROUP BY p.idTown;

UPDATE TownCampingPlan p
    JOIN TownCampingSimulation s
ON s.idTown = p.idTown AND s.isRetained = 1
    SET p.idTownCampingSimulation = s.idTownCampingSimulation, p.isEffective = 1
WHERE p.idTownCampingSimulation IS NULL
  AND p.isEffective = 0;

CREATE UNIQUE INDEX IF NOT EXISTS TownCampingPlan_simulation_day ON TownCampingPlan (idTownCampingSimulation, day);
CREATE INDEX IF NOT EXISTS TownCampingPlan_town_day ON TownCampingPlan (idTown, day);
DROP INDEX IF EXISTS TownCampingPlan_idTown_day ON TownCampingPlan;
