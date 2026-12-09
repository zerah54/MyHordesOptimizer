-- ============================================================
-- Migration : town-gazette-built-buildings
-- Description : la gazette garde aussi la liste des chantiers construits (JSON [ uid ]),
--               relue par la Veille pour l'état réel d'un jour passé. NULL pour les captures antérieures.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API (après 2026_12_10_town_gazette.sql).
-- Syntaxe MariaDB, comme les autres scripts.
-- ============================================================

ALTER TABLE TownGazette
    ADD COLUMN IF NOT EXISTS builtBuildingUids LONGTEXT NULL AFTER buildingLevels;
