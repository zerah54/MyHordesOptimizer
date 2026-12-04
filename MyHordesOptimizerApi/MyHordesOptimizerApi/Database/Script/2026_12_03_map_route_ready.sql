-- ============================================================
-- Migration : map-route-ready
-- Description : état « prêt » d'un tracé (MapRoute.isReady). Un tracé existant reste prêt (DEFAULT 1) ;
--               les nouveaux tracés sont créés en préparation par l'API.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- ============================================================

ALTER TABLE MapRoute
    ADD COLUMN IF NOT EXISTS isReady BIT NOT NULL DEFAULT b'1';
