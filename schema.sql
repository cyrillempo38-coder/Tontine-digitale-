-- ============================================================
-- Tontine Digitale — Schéma PostgreSQL v2
-- Reprend exactement les tables fournies dans le cahier des charges,
-- complétées par les tables du moteur de tontine (groupes, cotisations,
-- versements, journal d'audit métier).
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- pour gen_random_uuid()

-- ---------- Utilisateurs ----------
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name       VARCHAR(255),
  phone           VARCHAR(30) UNIQUE NOT NULL,
  password_hash   TEXT NOT NULL,
  country         VARCHAR(80),
  country_code    VARCHAR(2),  -- ISO 3166-1 alpha-2 (ex: GH, CI, SN...) — voir config/countryConfig.js
  currency        VARCHAR(3),  -- ISO 4217 (ex: GHS, XOF, XAF, NGN) — dérivé automatiquement du pays
  momo_provider   VARCHAR(20) CHECK (momo_provider IN ('MTN','ORANGE','MOOV','AIRTEL','VODAFONE','AIRTELTIGO','FREE','EXPRESSO','TOGOCOM','TELECEL','GLO','9MOBILE')),
  role            VARCHAR(20) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER','ADMIN','SUPPORT')),
  -- Statuts détaillés : PENDING (inscrit, OTP non vérifié) -> PENDING_KYC (OTP ok, KYC à soumettre)
  -- -> PENDING_REVIEW (KYC soumis, en attente d'un admin) -> ACTIVE -> SUSPENDED / CLOSED / REJECTED
  status          VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','PENDING_KYC','PENDING_REVIEW','ACTIVE','REJECTED','SUSPENDED','CLOSED')),
  token_version   INTEGER NOT NULL DEFAULT 0, -- incrémenté -> invalide toute session existante (déconnexion forcée)
  last_login_at   TIMESTAMP,
  last_login_ip   VARCHAR(64),
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until    TIMESTAMP,
  preferred_lang  VARCHAR(5) DEFAULT 'fr' CHECK (preferred_lang IN ('fr','en','ar','es','pt')),
  created_at      TIMESTAMP DEFAULT NOW()
);

CREATE TABLE otp_codes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash     VARCHAR(128) NOT NULL,
  purpose       VARCHAR(20) NOT NULL DEFAULT 'LOGIN' CHECK (purpose IN ('LOGIN','REGISTER','WITHDRAWAL')),
  expires_at    TIMESTAMP NOT NULL,
  consumed_at   TIMESTAMP,
  created_at    TIMESTAMP DEFAULT NOW()
);

-- ---------- KYC ----------
CREATE TABLE kyc_documents (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES users(id) ON DELETE CASCADE,
  document_type   VARCHAR(50) CHECK (document_type IN ('ID_CARD','PASSPORT','RESIDENT_CARD')),
  document_number VARCHAR(100),
  document_image  TEXT, -- en prod : référence de stockage chiffré (S3/R2), pas l'image brute
  selfie_image    TEXT,
  ocr_extracted   JSONB,      -- résultat OCR (nom, numéro, date d'expiration...)
  facial_score    NUMERIC(4,3), -- score de correspondance document/selfie (0.000 - 1.000)
  status          VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  rejection_reason TEXT,
  reviewed_by     UUID REFERENCES users(id), -- doit être un ADMIN
  reviewed_at     TIMESTAMP,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- ---------- Parrainage ----------
CREATE TABLE referrals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id    UUID REFERENCES users(id),
  referred_id   UUID REFERENCES users(id),
  bonus         NUMERIC(12,2) DEFAULT 0,
  status        VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CREDITED')),
  created_at    TIMESTAMP DEFAULT NOW()
);

-- ---------- Journal d'audit (actions admin) ----------
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id        UUID REFERENCES users(id),
  action          VARCHAR(100) CHECK (action IN
                  ('APPROVE_KYC','REJECT_KYC','SUSPEND_USER','REACTIVATE_USER','FORCE_LOGOUT','UPDATE_SETTINGS','CLOSE_ACCOUNT')),
  target_user_id  UUID,
  meta            JSONB,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- ---------- Portefeuille & transactions Mobile Money ----------
CREATE TABLE wallets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  balance         NUMERIC(14,2) NOT NULL DEFAULT 0,
  updated_at      TIMESTAMP DEFAULT NOW()
);

CREATE TABLE wallet_transactions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id           UUID REFERENCES wallets(id) ON DELETE CASCADE,
  type                VARCHAR(12) NOT NULL CHECK (type IN ('DEPOSIT','WITHDRAWAL','CONTRIBUTION','PAYOUT','PENALTY')),
  amount              NUMERIC(14,2) NOT NULL,
  momo_provider       VARCHAR(20),
  momo_transaction_id VARCHAR(120),
  idempotency_key     VARCHAR(150) UNIQUE NOT NULL,
  risk_level          VARCHAR(10) CHECK (risk_level IN ('LOW','MEDIUM','HIGH')),
  review_required     BOOLEAN NOT NULL DEFAULT FALSE,
  status              VARCHAR(12) NOT NULL CHECK (status IN ('SUCCESS','FAILED','PENDING','HELD_FOR_REVIEW')),
  created_at          TIMESTAMP DEFAULT NOW()
);

-- ---------- Groupes de tontine ----------
CREATE TABLE groups (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                  VARCHAR(150) NOT NULL,
  creator_id            UUID NOT NULL REFERENCES users(id),
  visibility            VARCHAR(12) NOT NULL DEFAULT 'PRIVATE' CHECK (visibility IN ('PUBLIC','PRIVATE','ENTERPRISE','FAMILY')),
  daily_amount          NUMERIC(12,2) NOT NULL CHECK (daily_amount > 0),
  participant_count     INTEGER NOT NULL CHECK (participant_count >= 2),
  duration_days         INTEGER NOT NULL CHECK (duration_days >= 1),
  cutoff_hour           SMALLINT NOT NULL CHECK (cutoff_hour BETWEEN 0 AND 23),
  cutoff_minute         SMALLINT NOT NULL CHECK (cutoff_minute BETWEEN 0 AND 59),
  grace_period_minutes  INTEGER NOT NULL DEFAULT 150,
  rotation_mode         VARCHAR(10) NOT NULL CHECK (rotation_mode IN ('FIXED','RANDOM')),
  status                VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','COMPLETED','CANCELLED')),
  current_day           INTEGER NOT NULL DEFAULT 1,
  wallet_balance        NUMERIC(14,2) NOT NULL DEFAULT 0,
  penalty_pool          NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at            TIMESTAMP DEFAULT NOW()
);

CREATE TABLE group_members (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id            UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id             UUID NOT NULL REFERENCES users(id),
  rotation_position   INTEGER NOT NULL,
  status              VARCHAR(12) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
  reliability_score   SMALLINT NOT NULL DEFAULT 100 CHECK (reliability_score BETWEEN 0 AND 100),
  total_contributed   NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_received      NUMERIC(14,2) NOT NULL DEFAULT 0,
  times_received      INTEGER NOT NULL DEFAULT 0,
  arrears             NUMERIC(14,2) NOT NULL DEFAULT 0,
  UNIQUE (group_id, user_id),
  UNIQUE (group_id, rotation_position)
);

CREATE TABLE contributions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id              UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  member_id             UUID NOT NULL REFERENCES group_members(id),
  day_number            INTEGER NOT NULL,
  amount_paid           NUMERIC(12,2) NOT NULL DEFAULT 0,
  penalty_amount        NUMERIC(12,2) NOT NULL DEFAULT 0,
  lateness              VARCHAR(10) NOT NULL CHECK (lateness IN ('ON_TIME','LATE','MISSED')),
  momo_transaction_id   VARCHAR(100),
  idempotency_key       VARCHAR(150) UNIQUE NOT NULL,
  paid_at               TIMESTAMP,
  created_at            TIMESTAMP DEFAULT NOW(),
  UNIQUE (group_id, member_id, day_number)
);

CREATE TABLE payouts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id              UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  beneficiary_id        UUID NOT NULL REFERENCES group_members(id),
  day_number            INTEGER NOT NULL,
  amount                NUMERIC(14,2) NOT NULL,
  momo_transaction_id   VARCHAR(100),
  status                VARCHAR(12) NOT NULL CHECK (status IN ('SUCCESS','FAILED','PENDING')),
  idempotency_key       VARCHAR(150) UNIQUE NOT NULL,
  created_at            TIMESTAMP DEFAULT NOW(),
  UNIQUE (group_id, day_number)
);

CREATE TABLE ledger_entries (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id      UUID REFERENCES groups(id),
  member_id     UUID REFERENCES group_members(id),
  type          VARCHAR(15) NOT NULL CHECK (type IN ('CONTRIBUTION','PENALTY','PAYOUT','ARREARS')),
  amount        NUMERIC(14,2) NOT NULL,
  day_number    INTEGER,
  meta          JSONB,
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_kyc_status ON kyc_documents(status);
CREATE INDEX idx_audit_target ON audit_logs(target_user_id);
CREATE INDEX idx_referrals_sponsor ON referrals(sponsor_id);
CREATE INDEX idx_wallet_tx_wallet ON wallet_transactions(wallet_id);
CREATE INDEX idx_contributions_group_day ON contributions(group_id, day_number);
CREATE INDEX idx_ledger_group ON ledger_entries(group_id);

-- Sécurité : le rôle applicatif ne doit ni UPDATE ni DELETE les tables d'audit.
-- REVOKE UPDATE, DELETE ON audit_logs, ledger_entries FROM app_role;
-- GRANT SELECT, INSERT ON audit_logs, ledger_entries TO app_role;
