/**
 * Versionamento de propostas — persistência em PostgreSQL (Supabase).
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const store = require('../versionStoreAdapter');
const { config } = require('../generator/config');

const router = express.Router();

function requireApiKey(req, res, next) {
  const expected = process.env.VERSIONS_API_KEY;
  if (!expected) return next();
  const got = req.get('X-API-Key') || req.get('x-api-key') || '';
  if (got !== expected) {
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return;
  }
  next();
}

router.use(requireApiKey);

const BACKEND_ROOT = path.join(__dirname, '..');

function safeOutputFilePath(rel) {
  if (rel == null || String(rel).trim() === '') return null;
  const normalized = String(rel).trim().replace(/\\/g, '/').replace(/^[/]+/, '');
  if (!normalized || normalized.includes('..')) return null;
  const abs = path.resolve(BACKEND_ROOT, normalized);
  const outRoot = path.resolve(config.paths.output);
  if (!abs.startsWith(outRoot)) return null;
  if (!fs.existsSync(abs)) return null;
  return abs;
}

function isDuplicateVersion(e) {
  if (!e) return false;
  if (e.code === '23505') return true;
  const msg = String(e.message || e.toString?.() || '');
  return /UNIQUE constraint failed/i.test(msg);
}

router.get('/', async (req, res) => {
  try {
    const dealId = req.query.dealId != null && req.query.dealId !== '' ? Number(req.query.dealId) : null;
    const limit = Math.min(Number(req.query.limit) || 2000, 10000);

    if (dealId != null && !Number.isFinite(dealId)) {
      res.status(400).json({ ok: false, error: 'dealId inválido' });
      return;
    }

    if (dealId != null && dealId > 0) {
      const rows = await store.listByDeal(dealId);
      res.json({ ok: true, versions: rows });
      return;
    }

    const rows = await store.listAllDesc(limit);
    res.json({ ok: true, versions: rows });
  } catch (e) {
    console.error('[versions] GET /', e);
    res.status(500).json({ ok: false, error: e.message || 'Erro interno' });
  }
});

router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    const dealId = Number(body.dealId);
    const version = Number(body.version);
    const quoteId = body.quoteId != null && body.quoteId !== '' ? Number(body.quoteId) : null;

    if (!Number.isFinite(dealId) || dealId <= 0) {
      res.status(400).json({ ok: false, error: 'dealId obrigatório e numérico' });
      return;
    }
    if (!Number.isFinite(version) || version <= 0) {
      res.status(400).json({ ok: false, error: 'version obrigatória e numérica' });
      return;
    }

    const alteracao = body.alteracao != null ? String(body.alteracao) : null;
    const autor = body.autor != null ? String(body.autor) : null;
    const diskFileId =
      body.diskFileId != null && String(body.diskFileId).trim() !== '' ? String(body.diskFileId).trim() : null;
    const docxPath =
      body.docxPath != null && String(body.docxPath).trim() !== '' ? String(body.docxPath).trim() : null;
    const pdfPath =
      body.pdfPath != null && String(body.pdfPath).trim() !== '' ? String(body.pdfPath).trim() : null;

    const qValid = quoteId != null && Number.isFinite(quoteId) && quoteId > 0 ? quoteId : null;

    const row = await store.insertVersion({
      dealId,
      quoteId: qValid,
      version,
      alteracao,
      autor,
      diskFileId,
      docxPath,
      pdfPath,
    });

    res.status(201).json({ ok: true, version: row });
  } catch (e) {
    if (isDuplicateVersion(e)) {
      res.status(409).json({ ok: false, error: 'Já existe versão com esse número para este negócio' });
      return;
    }
    console.error('[versions] POST /', e);
    res.status(500).json({ ok: false, error: e.message || 'Erro interno' });
  }
});

router.get('/:id/file', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'id inválido' });
      return;
    }
    const type = String(req.query.type || 'pdf').toLowerCase();
    if (type !== 'pdf' && type !== 'docx') {
      res.status(400).json({ ok: false, error: 'type deve ser pdf ou docx' });
      return;
    }

    const row = await store.getById(id);
    if (!row) {
      res.status(404).json({ ok: false, error: 'Versão não encontrada' });
      return;
    }

    const rel = type === 'pdf' ? row.pdfPath : row.docxPath;
    const abs = safeOutputFilePath(rel);
    if (!abs) {
      res.status(404).json({ ok: false, error: 'Arquivo não disponível para esta versão' });
      return;
    }

    const downloadName = `proposta-deal${row.dealId}-v${row.version}.${type === 'pdf' ? 'pdf' : 'docx'}`;
    res.download(abs, downloadName, (err) => {
      if (err && !res.headersSent) res.status(500).json({ ok: false, error: err.message });
    });
  } catch (e) {
    console.error('[versions] GET /:id/file', e);
    res.status(500).json({ ok: false, error: e.message || 'Erro interno' });
  }
});

router.patch('/:id/disk', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'id inválido' });
      return;
    }
    const diskFileId = req.body && req.body.diskFileId != null ? String(req.body.diskFileId).trim() : '';
    if (!diskFileId) {
      res.status(400).json({ ok: false, error: 'diskFileId obrigatório' });
      return;
    }

    const row = await store.updateDisk(id, diskFileId);
    if (!row) {
      res.status(404).json({ ok: false, error: 'Versão não encontrada' });
      return;
    }

    res.json({ ok: true, version: row });
  } catch (e) {
    console.error('[versions] PATCH /:id/disk', e);
    res.status(500).json({ ok: false, error: e.message || 'Erro interno' });
  }
});

module.exports = router;
