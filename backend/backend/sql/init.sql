-- Supabase: SQL Editor → New query → Run
-- Cria a tabela de versionamento (o backend também cria na primeira subida).

CREATE TABLE IF NOT EXISTS proposal_versions (
  id BIGSERIAL PRIMARY KEY,
  deal_id BIGINT NOT NULL,
  quote_id BIGINT NULL,
  version INTEGER NOT NULL,
  alteracao TEXT NULL,
  autor VARCHAR(512) NULL,
  disk_file_id VARCHAR(512) NULL,
  docx_path TEXT NULL,
  pdf_path TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_proposal_versions_deal_version UNIQUE (deal_id, version)
);

CREATE INDEX IF NOT EXISTS idx_proposal_versions_deal_id ON proposal_versions (deal_id);
