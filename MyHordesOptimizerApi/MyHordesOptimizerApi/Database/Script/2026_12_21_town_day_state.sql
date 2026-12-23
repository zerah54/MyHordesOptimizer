-- ============================================================
-- Migration : town-day-state
-- Description : état d'une ville (chaos, dévastation) enregistré à la première mise à jour de chaque jour.
--               Reprise : état actuel des villes en cours, et dévastations déduites des gazettes.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API (après 2026_12_10_town_gazette.sql).
-- Syntaxe MariaDB, comme les autres scripts.
-- ============================================================

-- idTown : Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK vers Town.
CREATE TABLE IF NOT EXISTS TownDayState
(
    idTown
    INT
    NOT
    NULL,
    day
    INT
    NOT
    NULL,
    isChaos
    TINYINT
(
    1
) NOT NULL,
    isDevasted TINYINT
(
    1
) NOT NULL,
    PRIMARY KEY
(
    idTown,
    day
)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

-- La gazette du jour J affiche une défense nulle quand la ville était déjà dévastée avant l'attaque : dévastée en J-1 et J.
-- Attaque nulle exclue : après une explosion du réacteur, la gazette ne porte aucune valeur.
INSERT
IGNORE INTO TownDayState (idTown, day, isChaos, isDevasted)
SELECT gazette.idTown, gazette.day - past.shift, 1, 1
FROM TownGazette gazette
         CROSS JOIN (SELECT 0 AS shift UNION ALL SELECT 1) past
WHERE gazette.defense = 0
  AND gazette.attack > 0
  AND gazette.day > 1;

-- Le jour et l'état de Town viennent de la même mise à jour.
INSERT
IGNORE INTO TownDayState (idTown, day, isChaos, isDevasted)
SELECT idTown, day, isChaos, isDevasted
FROM Town
WHERE isFinished = 0
  AND day
    > 0;
