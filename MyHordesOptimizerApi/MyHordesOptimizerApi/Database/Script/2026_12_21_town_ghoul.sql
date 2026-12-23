-- ============================================================
-- Migration : town-ghoul
-- Description : suivi déclaratif des goules d'une ville : goules, repas par jour, réglages.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

-- idTown : Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK vers Town.
CREATE TABLE IF NOT EXISTS TownGhoul
(
    idTown
    INT
    NOT
    NULL,
    idUser
    INT
    NOT
    NULL,
    startDay
    INT
    NOT
    NULL,
    endDay
    INT
    NULL,
    PRIMARY
    KEY
(
    idTown,
    idUser
)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS TownGhoulMeal
(
    idTown
    INT
    NOT
    NULL,
    idUser
    INT
    NOT
    NULL,
    day
    INT
    NOT
    NULL,
    mealKey
    VARCHAR
(
    16
) NOT NULL,
    PRIMARY KEY
(
    idTown,
    idUser,
    day,
    mealKey
)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS TownGhoulSetting
(
    idTown
    INT
    NOT
    NULL,
    chaosDay
    INT
    NULL,
    PRIMARY
    KEY
(
    idTown
)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

-- Colonnes de la première version du script, retirées.
ALTER TABLE TownGhoul
DROP
COLUMN IF EXISTS startVoracity;
ALTER TABLE TownGhoulSetting
DROP
COLUMN IF EXISTS bloodthirst;
