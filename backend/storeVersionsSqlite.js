'use strict';

/**
 * Versionamento em SQLite (arquivo local) via sql.js — sem addon nativo (compatível com qualquer Node.js).
 */

const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, 'data');
const legacyJsonPath = path.join(dataDir, 'proposal-versions.json');

let SQL = null;
let db = null;

function getDbPath() {
  const env = process.env.VERSIONS_SQLITE_PATH;
  if (env && String(env).trim()) {
    const s = String(env).trim();
    return path.isAbsolute(s) ? s : path.join(__dirname, s);
  }
  return path.join(dataDir, 'versions.sqlite');
}

/**
 * Gravação estável: em Windows copyFileSync substitui o destino; em POSIX rename no mesmo FS é atômico.
 * Evita .sqlite corrompido (0 bytes) se o processo morrer no meio de writeFile direto no arquivo final.
 */
function persist() {
  if (!db) return;
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });
  const buf = Buffer.from(db.export());
  const tmp = path.join(dir, `versions.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, buf);
  try {
    if (process.platform === 'win32') {
      fs.copyFileSync(tmp, dbPath);
      fs.unlinkSync(tmp);
    } else {
      fs.renameSync(tmp, dbPath);
    }
  } catch (e) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (_) {}
    throw e;
  }
}

function formatDateTime(v) {
  if (v == null) return '';
  if (v instanceof Date) {
    return v.toISOString().replace('T', ' ').slice(0, 19);
  }
  const s = String(v);
  return s.includes('T') ? s.replace('T', ' ').slice(0, 19) : s.slice(0, 19);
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

function scalar(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (!stmt.step()) {
    stmt.free();
    return null;
  }
  const row = stmt.get();
  stmt.free();
  return row && row.length ? row[0] : null;
}

function selectOne(sql, params) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (!stmt.step()) {
    stmt.free();
    return null;
  }
  const o = stmt.getAsObject();
  stmt.free();
  return o;
}

function selectAll(sql, params) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function migrateFromJsonIfEmpty() {
  const n = Number(scalar('SELECT COUNT(*) FROM proposal_versions', []) || 0);
  if (n > 0) return;
  if (!fs.existsSync(legacyJsonPath)) return;

  let rows;
  try {
    const raw = fs.readFileSync(legacyJsonPath, 'utf8');
    const parsed = JSON.parse(raw);
    rows = Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('[versions-sqlite] migração JSON ignorada:', e.message);
    return;
  }
  if (rows.length === 0) return;

  try {
    for (const r of rows) {
      const created =
        r.createdAt != null
          ? String(r.createdAt).replace(' ', 'T')
          : new Date().toISOString().replace('T', ' ').slice(0, 19);
      db.run(
        `INSERT INTO proposal_versions (deal_id, quote_id, version, alteracao, autor, disk_file_id, docx_path, pdf_path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(r.dealId),
          r.quoteId != null && Number(r.quoteId) > 0 ? Number(r.quoteId) : null,
          Number(r.version),
          r.alteracao != null ? String(r.alteracao) : null,
          r.autor != null ? String(r.autor) : null,
          r.diskFileId != null && String(r.diskFileId).trim() !== '' ? String(r.diskFileId).trim() : null,
          r.docxPath != null && String(r.docxPath).trim() !== '' ? String(r.docxPath).trim() : null,
          r.pdfPath != null && String(r.pdfPath).trim() !== '' ? String(r.pdfPath).trim() : null,
          created,
        ]
      );
    }
    console.log('[versions-sqlite] migrados', rows.length, 'registros de proposal-versions.json');
  } catch (e) {
    console.error('[versions-sqlite] falha na migração JSON:', e.message);
  }
}

async function initStore() {
  const initSqlJs = require('sql.js');
  if (!SQL) {
    SQL = await initSqlJs();
  }

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  db = null;
  if (fs.existsSync(dbPath)) {
    const st = fs.statSync(dbPath);
    if (st.size === 0) {
      console.warn('[versions-sqlite] arquivo vazio (0 bytes) — ignorando:', dbPath);
      try {
        fs.renameSync(dbPath, dbPath + '.empty.' + Date.now());
      } catch (_) {}
      db = new SQL.Database();
    } else {
      try {
        const raw = fs.readFileSync(dbPath);
        db = new SQL.Database(new Uint8Array(raw));
      } catch (e) {
        console.error('[versions-sqlite] não foi possível abrir o SQLite — backup .bad e novo banco:', e.message);
        try {
          fs.renameSync(dbPath, dbPath + '.bad.' + Date.now());
        } catch (_) {}
        db = new SQL.Database();
      }
    }
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS proposal_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deal_id INTEGER NOT NULL,
      quote_id INTEGER,
      version INTEGER NOT NULL,
      alteracao TEXT,
      autor TEXT,
      disk_file_id TEXT,
      docx_path TEXT,
      pdf_path TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(deal_id, version)
    );
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_proposal_versions_deal_id ON proposal_versions (deal_id);`);

  migrateFromJsonIfEmpty();
  persist();

  const n = Number(scalar('SELECT COUNT(*) FROM proposal_versions', []) || 0);
  console.log('[versions-sqlite] pronto — arquivo:', path.resolve(dbPath), '| linhas:', n);
}

function nowSqlite() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

async function insertVersion({ dealId, quoteId, version, alteracao, autor, diskFileId, docxPath, pdfPath }) {
  db.run(
    `INSERT INTO proposal_versions (deal_id, quote_id, version, alteracao, autor, disk_file_id, docx_path, pdf_path, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(dealId),
      quoteId != null && Number(quoteId) > 0 ? Number(quoteId) : null,
      Number(version),
      alteracao != null ? String(alteracao) : null,
      autor != null ? String(autor) : null,
      diskFileId != null && String(diskFileId).trim() !== '' ? String(diskFileId).trim() : null,
      docxPath != null && String(docxPath).trim() !== '' ? String(docxPath).trim() : null,
      pdfPath != null && String(pdfPath).trim() !== '' ? String(pdfPath).trim() : null,
      nowSqlite(),
    ]
  );
  const lastId = scalar('SELECT last_insert_rowid()', []);
  const row = selectOne('SELECT * FROM proposal_versions WHERE id = ?', [Number(lastId)]);
  persist();
  return rowToApi(row);
}

async function listByDeal(dealId) {
  const rows = selectAll('SELECT * FROM proposal_versions WHERE deal_id = ? ORDER BY version ASC', [Number(dealId)]);
  return rows.map(rowToApi);
}

async function listAllDesc(limit) {
  const lim = Math.min(Math.max(Number(limit) || 2000, 1), 10000);
  const rows = selectAll('SELECT * FROM proposal_versions ORDER BY id DESC LIMIT ?', [lim]);
  return rows.map(rowToApi);
}

async function updateDisk(id, diskFileId) {
  db.run('UPDATE proposal_versions SET disk_file_id = ? WHERE id = ?', [String(diskFileId).trim(), Number(id)]);
  if (db.getRowsModified() === 0) return null;
  const row = selectOne('SELECT * FROM proposal_versions WHERE id = ?', [Number(id)]);
  persist();
  return rowToApi(row);
}

async function updateFiles(id, docxPath, pdfPath) {
  const d = docxPath != null && String(docxPath).trim() !== '' ? String(docxPath).trim() : null;
  const p = pdfPath != null && String(pdfPath).trim() !== '' ? String(pdfPath).trim() : null;
  db.run(
    `UPDATE proposal_versions SET docx_path = COALESCE(?, docx_path), pdf_path = COALESCE(?, pdf_path) WHERE id = ?`,
    [d, p, Number(id)]
  );
  if (db.getRowsModified() === 0) return null;
  const row = selectOne('SELECT * FROM proposal_versions WHERE id = ?', [Number(id)]);
  persist();
  return rowToApi(row);
}

async function getById(id) {
  const row = selectOne('SELECT * FROM proposal_versions WHERE id = ?', [Number(id)]);
  return rowToApi(row);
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
