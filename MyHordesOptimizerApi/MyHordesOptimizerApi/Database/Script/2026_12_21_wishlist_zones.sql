-- ============================================================
-- Migration : wishlist-zones
-- Description : liste de courses — zones avec un début et une fin, consigne par ligne, zones perso d'un utilisateur,
--               et retrait des dépôts « Banque » / « Zone de rapatriement » / « Non défini ».
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

-- zoneXPa garde son rôle : c'est la fin de la zone (0 = sans limite). Les zones existantes commencent donc à 0.
ALTER TABLE TownWishListItem
    ADD COLUMN IF NOT EXISTS zoneMin INT NOT NULL DEFAULT 0 AFTER priority,
    ADD COLUMN IF NOT EXISTS instruction VARCHAR (32) NULL AFTER shouldSignal;

ALTER TABLE TownWishListItem
DROP
PRIMARY KEY,
    ADD PRIMARY KEY (idTown, idItem, zoneMin, zoneXPa);

ALTER TABLE TownWishListGroup
    ADD COLUMN IF NOT EXISTS zoneMin INT NOT NULL DEFAULT 0 AFTER priority;

-- Il ne reste que « à ramener » (0) et « ne pas ramener » (< -1).
UPDATE TownWishListItem
SET depot = 0
WHERE depot >= -1
  AND depot <> 0;
UPDATE TownWishListGroup
SET depot = 0
WHERE depot >= -1
  AND depot <> 0;

CREATE TABLE IF NOT EXISTS UserWishListZone
(
    idUserWishListZone
    INT
    NOT
    NULL
    AUTO_INCREMENT,
    idUser
    INT
    NOT
    NULL,
    name
    VARCHAR
(
    64
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    zoneMin INT NOT NULL,
    zoneMax INT NOT NULL,
    updatedAt DATETIME NOT NULL,
    PRIMARY KEY
(
    idUserWishListZone
),
    UNIQUE KEY uq_userwishlistzone_user_name
(
    idUser,
    name
),
    CONSTRAINT fk_userwishlistzone_user FOREIGN KEY
(
    idUser
) REFERENCES Users
(
    idUser
)
    );
