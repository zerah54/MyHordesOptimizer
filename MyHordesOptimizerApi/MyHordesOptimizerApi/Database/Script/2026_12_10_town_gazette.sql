-- ============================================================
-- Migration : town-gazette
-- Description : gazette de la ville, capturée une fois par jour par la MAJ outils :
--               attaque, défense, eau perdue et niveaux des bâtiments (JSON { uid: niveau }).
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- Syntaxe MariaDB, comme les autres scripts.
-- ============================================================

-- idTown : Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK vers Town.
CREATE TABLE IF NOT EXISTS TownGazette
(
    idTown
    INT
    NOT
    NULL,
    day
    INT
    NOT
    NULL,
    attack
    INT
    NULL,
    defense
    INT
    NULL,
    waterLost
    INT
    NULL,
    buildingLevels
    LONGTEXT
    NOT
    NULL,
    idLastUpdateInfo
    INT
    NULL,
    PRIMARY
    KEY
(
    idTown,
    day
)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;
