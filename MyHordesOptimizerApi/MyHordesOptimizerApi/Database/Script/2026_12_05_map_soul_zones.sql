-- ============================================================
-- Migration : map-soul-zones
-- Description : zones d'âmes. Partie 1 : date propre au SOL d'une case (MapCell.idFloorLastUpdateInfo),
--               posée seulement quand le sol est réellement réécrit (saisie de case, sol de l'API,
--               sol relevé par l'addon), pas à chaque relevé de la case (zombies seuls, etc.).
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

ALTER TABLE MapCell
    ADD COLUMN IF NOT EXISTS idFloorLastUpdateInfo INT (11) NULL;

ALTER TABLE MapCell
    ADD INDEX IF NOT EXISTS idFloorLastUpdateInfo (idFloorLastUpdateInfo);

ALTER TABLE MapCell
    ADD CONSTRAINT MapCell_ibfk_5 FOREIGN KEY IF NOT EXISTS (idFloorLastUpdateInfo)
    REFERENCES LastUpdateInfo(idLastUpdateInfo);

-- ============================================================
-- Partie 2 : zones d'âmes signalées par le chaman (carré {x-1, x} x {y-1, y}, case marquée = (x, y)).
-- idTown : Town.IdTown résolu (clé provisoire -mapId possible : la ligne Town existe, migrée par MigrateTownId).
-- ============================================================
CREATE TABLE IF NOT EXISTS MapSoulZone
(
    idTown
    INT
(
    11
) NOT NULL,
    x INT
(
    11
) NOT NULL,
    y INT
(
    11
) NOT NULL,
    createdAt DATETIME NOT NULL,
    idUser INT
(
    11
) NULL,
    PRIMARY KEY
(
    idTown,
    x,
    y
),
    CONSTRAINT MapSoulZone_ibfk_1 FOREIGN KEY
(
    idTown
) REFERENCES Town
(
    idTown
) ON DELETE CASCADE
    );
