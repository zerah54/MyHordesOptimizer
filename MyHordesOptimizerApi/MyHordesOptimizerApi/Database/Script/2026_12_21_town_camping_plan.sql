-- ============================================================
-- Migration : town-camping-plan
-- Description : plan de camping massif d'une ville, un par jour.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

-- idTown : Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK.
-- content : JSON typé côté API (CampingPlanContentDto).
-- version : concurrence optimiste, incrémentée à chaque modification.
CREATE TABLE IF NOT EXISTS TownCampingPlan
(
    idTownCampingPlan
    INT
(
    11
) NOT NULL AUTO_INCREMENT,
    idTown INT
(
    11
) NOT NULL,
    day INT
(
    11
) NOT NULL,
    content LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    version INT
(
    11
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
    idTownCampingPlan
),
    UNIQUE KEY TownCampingPlan_idTown_day
(
    idTown,
    day
)
    ) ENGINE = InnoDB
    DEFAULT CHARSET = utf8mb4
    COLLATE = utf8mb4_unicode_ci;
