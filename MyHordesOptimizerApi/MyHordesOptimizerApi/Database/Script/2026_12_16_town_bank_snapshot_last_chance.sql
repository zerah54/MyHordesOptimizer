-- ============================================================
-- Migration : town-bank-snapshot-last-chance
-- Description : chaque version de la banque note si la Dernière chance était construite,
--               pour conserver la banque juste avant sa destruction. NULL = état inconnu.
-- IDEMPOTENT. À exécuter AVANT le déploiement de l'API.
-- Syntaxe MariaDB, comme les autres scripts.
-- ============================================================

ALTER TABLE TownBankSnapshot
    ADD COLUMN IF NOT EXISTS lastChanceBuilt TINYINT(1) NULL AFTER contentHash;
