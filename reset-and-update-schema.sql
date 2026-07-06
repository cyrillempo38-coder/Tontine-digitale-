-- ============================================================
-- Script de mise à jour — à utiliser UNIQUEMENT parce qu'aucune vraie
-- donnée client n'existe encore (phase de test). Il supprime les tables
-- existantes puis on recolle le contenu de schema.sql par-dessus pour
-- repartir sur la version à jour (avec pays/devise/opérateurs étendus).
-- ============================================================
DROP TABLE IF EXISTS ledger_entries CASCADE;
DROP TABLE IF EXISTS payouts CASCADE;
DROP TABLE IF EXISTS contributions CASCADE;
DROP TABLE IF EXISTS group_members CASCADE;
DROP TABLE IF EXISTS groups CASCADE;
DROP TABLE IF EXISTS wallet_transactions CASCADE;
DROP TABLE IF EXISTS wallets CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS referrals CASCADE;
DROP TABLE IF EXISTS kyc_documents CASCADE;
DROP TABLE IF EXISTS otp_codes CASCADE;
DROP TABLE IF EXISTS users CASCADE;
