-- ============================================================
-- Migration : map-history
-- Description : historique de la carte d'une ville : en-tête de version, état
--               JSON des cases modifiées et position/état des citoyens.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

-- idTown : Town.IdTown résolu (clé provisoire -mapId possible) : pas de FK vers Town.
CREATE TABLE IF NOT EXISTS MapHistoryVersion
(
    idMapHistoryVersion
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
    dateUpdate DATETIME NOT NULL,
    idUser INT
(
    11
) NULL,
    PRIMARY KEY
(
    idMapHistoryVersion
),
    KEY MapHistoryVersion_idTown_day
(
    idTown,
    day,
    idMapHistoryVersion
),
    KEY MapHistoryVersion_idUser
(
    idUser
)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

-- state : JSON de l'état de la case à cette version.
CREATE TABLE IF NOT EXISTS MapCellHistory
(
    idMapHistoryVersion
    INT
(
    11
) NOT NULL,
    idTown INT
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
    state LONGTEXT NOT NULL,
    PRIMARY KEY
(
    idMapHistoryVersion,
    x,
    y
),
    KEY MapCellHistory_idTown_x_y
(
    idTown,
    x,
    y,
    idMapHistoryVersion
),
    CONSTRAINT MapCellHistory_ibfk_1 FOREIGN KEY
(
    idMapHistoryVersion
)
    REFERENCES MapHistoryVersion
(
    idMapHistoryVersion
) ON DELETE CASCADE
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS MapCitizenHistory
(
    idMapHistoryVersion
    INT
(
    11
) NOT NULL,
    idTown INT
(
    11
) NOT NULL,
    idUser INT
(
    11
) NOT NULL,
    positionX INT
(
    11
) NULL,
    positionY INT
(
    11
) NULL,
    dead TINYINT
(
    1
) NULL,
    PRIMARY KEY
(
    idMapHistoryVersion,
    idUser
),
    KEY MapCitizenHistory_idTown_idUser
(
    idTown,
    idUser,
    idMapHistoryVersion
),
    CONSTRAINT MapCitizenHistory_ibfk_1 FOREIGN KEY
(
    idMapHistoryVersion
)
    REFERENCES MapHistoryVersion
(
    idMapHistoryVersion
) ON DELETE CASCADE
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;
