-- ============================================================
-- Migration : user-addon-param-set
-- Description : Sets d'options de l'addon et sets de styles du forum d'un utilisateur.
-- ============================================================
CREATE TABLE UserForumStyleSet
(
    idUserForumStyleSet INT                                                          NOT NULL AUTO_INCREMENT,
    idUser              INT                                                          NOT NULL,
    name                VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    rules               MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci  NOT NULL,
    updatedAt           DATETIME                                                     NOT NULL,
    PRIMARY KEY (idUserForumStyleSet),
    UNIQUE KEY uq_userforumstyleset_user_name (idUser, name),
    CONSTRAINT fk_userforumstyleset_user FOREIGN KEY (idUser) REFERENCES Users (idUser)
);

CREATE TABLE UserAddonParamSet
(
    idUserAddonParamSet INT                                                          NOT NULL AUTO_INCREMENT,
    idUser              INT                                                          NOT NULL,
    name                VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    parameters          TEXT                                                         NOT NULL,
    -- Lien optionnel : appliquer le set d'options applique aussi ce set de styles
    idForumStyleSet     INT NULL,
    updatedAt           DATETIME                                                     NOT NULL,
    PRIMARY KEY (idUserAddonParamSet),
    UNIQUE KEY uq_useraddonparamset_user_name (idUser, name),
    CONSTRAINT fk_useraddonparamset_user FOREIGN KEY (idUser) REFERENCES Users (idUser),
    CONSTRAINT fk_useraddonparamset_forumstyleset FOREIGN KEY (idForumStyleSet) REFERENCES UserForumStyleSet (idUserForumStyleSet) ON DELETE SET NULL
);
