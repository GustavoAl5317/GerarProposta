/**
 * Persistência no Supabase (PostgreSQL, driver `pg`).
 *
 * Obrigatório: DATABASE_URL — Supabase → Project Settings → Database → Connection string (URI).
 * Opcional: SUPABASE_DB_URL (alias). Pool: PG_POOL_MAX (padrão 10).
 * Se db.REF.supabase.co der ENOTFOUND: defina SUPABASE_POOL_REGION (região do projeto no painel Supabase).
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const dataDir = path.join(__dirname, 'data');
const legacyJsonPath = path.join(dataDir, 'proposal-versions.json');

let pool = null;

/** Pooler transacional Supabase (6543): exige pgbouncer=true no URI para o driver `pg`. */
function normalizeDatabaseUrl(raw) {
  const u = String(raw || '').trim();
  if (!u) return u;
  const needsPgbouncer =
    /pooler\.supabase\.com/i.test(u) || /:6543(\/|\?|$)/.test(u);
  if (!needsPgbouncer || /pgbouncer=true/i.test(u)) return u;
  return u.includes('?') ? `${u}&pgbouncer=true` : `${u}?pgbouncer=true`;
}

/**
 * Host db.REF.supabase.co costuma ser só IPv6 → ENOTFOUND em redes só IPv4 (ex.: corporativas).
 * Com SUPABASE_POOL_REGION (ex.: sa-east-1, igual em Settings → General do projeto), reescreve para o pooler (6543).
 */
function rewriteDirectSupabaseToPooler(rawUrl) {
  const region = String(process.env.SUPABASE_POOL_REGION || '').trim();
  if (!region) return rawUrl;

  const u = String(rawUrl || '').trim();
  const m = u.match(
    /^(postgres(?:ql)?:\/\/)([^:]+):([^@]+)@db\.([a-z0-9]+)\.supabase\.co(?::\d+)?(\/[^?]*)?(\?[^#]*)?$/i
  );
  if (!m) return rawUrl;

  const user = m[2];
  const password = m[3];
  const projectRef = m[4];
  let dbPath = (m[5] || '/postgres').replace(/^\//, '') || 'postgres';
  const query = m[6] || '';

  const poolUser = /^postgres$/i.test(user) ? `postgres.${projectRef}` : user;
  const host = `aws-0-${region}.pooler.supabase.com`;
  const poolPort = String(process.env.SUPABASE_POOL_PORT || '6543').trim() || '6543';
  let out = `postgresql://${poolUser}:${password}@${host}:${poolPort}/${dbPath}`;
  if (query) out += query.startsWith('?') ? query : `?${query}`;

  console.log(
    `[versions-store] DATABASE_URL db.*.supabase.co → pooler ${host}:${poolPort} (SUPABASE_POOL_REGION=${region}).`
  );
  return out;
}

/** `sslmode=require` na URI faz o pg 8+ exigir cadeia confiável; em proxy SSL corporativo falha. SSL continua ativo via `ssl` no Pool. */
function stripSslModeFromUrl(url) {
  let s = String(url || '');
  s = s.replace(/([?&])sslmode=[^&]*/gi, '$1').replace(/\?&/g, '?');
  s = s.replace(/[?&]$/g, '');
  return s;
}

function getPoolConfig() {
  const raw = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
  const url = normalizeDatabaseUrl(rewriteDirectSupabaseToPooler(raw));
  const max = Number(process.env.PG_POOL_MAX || 10);

  if (!url) {
    const envFile = path.join(__dirname, '.env');
    throw new Error(
      `DATABASE_URL está vazio. Abra "${envFile}", coloque a URI na mesma linha (sem aspas): ` +
        `DATABASE_URL=postgresql://... ` +
        `Origem: Supabase → Project Settings → Database → Connection string → URI. ` +
        `Se a senha tiver @ # % etc., use "Reset database password" ou codifique a senha na URI.`
    );
  }

  if (!/^postgres(ql)?:\/\//i.test(url)) {
    throw new Error(
      'DATABASE_URL precisa ser a URI do Postgres (começa com postgresql://...), não a URL https://xxx.supabase.co do painel. ' +
        'No Supabase: Settings → Database → Connection string → escolha URI (Session ou Transaction pooler).'
    );
  }

  const connectionString = stripSslModeFromUrl(url);

  return {
    connectionString,
    max,
    // Redes corporativas (proxy SSL) geram "self-signed certificate in certificate chain".
    // Tráfego segue cifrado; desliga apenas verificação estrita do certificado.
    ssl: { rejectUnauthorized: false },
  };
}

function formatDateTime(v) {
  if (v == null) return '';
  if (v instanceof Date) {
    // ISO com Z: o cliente interpreta o instante corretamente (evita "dia -1" no Brasil).
    return v.toISOString();
  }
  return String(v);
}

function rowToApi(r) {
  if (!r) return null;
  return {
    id: Number(r.id),
    dealId: Number(r.deal_id),
    quoteId: r.quote_id != null ? Number(r.quote_id) : null,
    version: Number(r.version),
    alteracao: r.alteracao != null ? String(r.alteracao) : null,
    autor: r.autor != null ? String(r.autor) : null,
    diskFileId: r.disk_file_id != null && String(r.disk_file_id).trim() !== '' ? String(r.disk_file_id).trim() : null,
    docxPath: r.docx_path != null && String(r.docx_path).trim() !== '' ? String(r.docx_path).trim() : null,
    pdfPath: r.pdf_path != null && String(r.pdf_path).trim() !== '' ? String(r.pdf_path).trim() : null,
    createdAt: formatDateTime(r.created_at),
  };
}

async function ensureSchema() {
  const p = pool;
  await p.query(`
    CREATE TABLE IF NOT EXISTS proposal_versions (
      id BIGSERIAL PRIMARY KEY,
      deal_id BIGINT NOT NULL,
      quote_id BIGINT NULL,
      version INTEGER NOT NULL,
      alteracao TEXT NULL,
      autor VARCHAR(512) NULL,
      disk_file_id VARCHAR(512) NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_proposal_versions_deal_version UNIQUE (deal_id, version)
    );
  `);
  await p.query(`
    CREATE INDEX IF NOT EXISTS idx_proposal_versions_deal_id ON proposal_versions (deal_id);
  `);
  await p.query(`ALTER TABLE proposal_versions ADD COLUMN IF NOT EXISTS docx_path TEXT;`);
  await p.query(`ALTER TABLE proposal_versions ADD COLUMN IF NOT EXISTS pdf_path TEXT;`);
}

async function migrateFromJsonIfEmpty() {
  const p = pool;
  const { rows: countRows } = await p.query('SELECT COUNT(*)::int AS c FROM proposal_versions');
  const n = Number(countRows[0].c);
  if (n > 0) return;
  if (!fs.existsSync(legacyJsonPath)) return;

  let rows;
  try {
    const raw = fs.readFileSync(legacyJsonPath, 'utf8');
    const parsed = JSON.parse(raw);
    rows = Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('[versions-store] migração JSON ignorada:', e.message);
    return;
  }
  if (rows.length === 0) return;

  const sql = `
    INSERT INTO proposal_versions (deal_id, quote_id, version, alteracao, autor, disk_file_id, docx_path, pdf_path, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)
  `;
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      const created =
        r.createdAt != null
          ? String(r.createdAt).replace(' ', 'T')
          : new Date().toISOString();
      await client.query(sql, [
        Number(r.dealId),
        r.quoteId != null && Number(r.quoteId) > 0 ? Number(r.quoteId) : null,
        Number(r.version),
        r.alteracao != null ? String(r.alteracao) : null,
        r.autor != null ? String(r.autor) : null,
        r.diskFileId != null && String(r.diskFileId).trim() !== '' ? String(r.diskFileId).trim() : null,
        r.docxPath != null && String(r.docxPath).trim() !== '' ? String(r.docxPath).trim() : null,
        r.pdfPath != null && String(r.pdfPath).trim() !== '' ? String(r.pdfPath).trim() : null,
        created,
      ]);
    }
    await client.query('COMMIT');
    console.log('[versions-store] migrados', rows.length, 'registros de proposal-versions.json → Supabase (novos ids)');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Inicializa pool, cria tabela e roda migração JSON opcional.
 * @returns {Promise<void>}
 */
async function initStore() {
  pool = new Pool(getPoolConfig());
  pool.on('error', (err) => {
    console.error('[versions-store] erro inesperado no pool:', err.message);
  });
  await ensureSchema();
  await migrateFromJsonIfEmpty();
}

function nowIso() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * @returns {Promise<{ id, dealId, quoteId, version, alteracao, autor, diskFileId, createdAt }>}
 */
async function insertVersion({ dealId, quoteId, version, alteracao, autor, diskFileId, docxPath, pdfPath }) {
  const p = pool;
  const { rows } = await p.query(
    `
      INSERT INTO proposal_versions (deal_id, quote_id, version, alteracao, autor, disk_file_id, docx_path, pdf_path, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamp)
      RETURNING *
    `,
    [
      Number(dealId),
      quoteId != null && Number(quoteId) > 0 ? Number(quoteId) : null,
      Number(version),
      alteracao != null ? String(alteracao) : null,
      autor != null ? String(autor) : null,
      diskFileId != null && String(diskFileId).trim() !== '' ? String(diskFileId).trim() : null,
      docxPath != null && String(docxPath).trim() !== '' ? String(docxPath).trim() : null,
      pdfPath != null && String(pdfPath).trim() !== '' ? String(pdfPath).trim() : null,
      nowIso(),
    ]
  );
  return rowToApi(rows[0]);
}

/**
 * @returns {Promise<object[]>}
 */
async function listByDeal(dealId) {
  const d = Number(dealId);
  const { rows } = await pool.query('SELECT * FROM proposal_versions WHERE deal_id = $1 ORDER BY version ASC', [d]);
  return rows.map(rowToApi);
}

/**
 * @returns {Promise<object[]>}
 */
async function listAllDesc(limit) {
  const lim = Math.min(Math.max(Number(limit) || 2000, 1), 10000);
  const { rows } = await pool.query('SELECT * FROM proposal_versions ORDER BY id DESC LIMIT $1', [lim]);
  return rows.map(rowToApi);
}

/**
 * @returns {Promise<object|null>}
 */
async function updateDisk(id, diskFileId) {
  const p = pool;
  const { rows, rowCount } = await p.query(
    'UPDATE proposal_versions SET disk_file_id = $1 WHERE id = $2 RETURNING *',
    [String(diskFileId).trim(), Number(id)]
  );
  if (rowCount === 0) return null;
  return rowToApi(rows[0]);
}

async function updateFiles(id, docxPath, pdfPath) {
  const p = pool;
  const d = docxPath != null && String(docxPath).trim() !== '' ? String(docxPath).trim() : null;
  const pdf = pdfPath != null && String(pdfPath).trim() !== '' ? String(pdfPath).trim() : null;
  const { rows, rowCount } = await p.query(
    `UPDATE proposal_versions SET docx_path = COALESCE($1, docx_path), pdf_path = COALESCE($2, pdf_path) WHERE id = $3 RETURNING *`,
    [d, pdf, Number(id)]
  );
  if (rowCount === 0) return null;
  return rowToApi(rows[0]);
}

async function getById(id) {
  const { rows } = await pool.query('SELECT * FROM proposal_versions WHERE id = $1', [Number(id)]);
  return rowToApi(rows[0]);
}

module.exports = {
  initStore,
  insertVersion,
  listByDeal,
  listAllDesc,
  updateDisk,
  updateFiles,
  getById,
};
