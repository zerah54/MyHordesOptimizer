-- ============================================================
-- Migration : citizen-barricades
-- Description : nombre de Barricades à clouer posées dans la maison d'un citoyen (+1 de défense chacune),
--               saisi à la main ; NULL = jamais renseigné.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

ALTER TABLE TownCitizen
    ADD COLUMN IF NOT EXISTS barricadeCount INT (11) NULL DEFAULT NULL AFTER hasFence;
