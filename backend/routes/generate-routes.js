'use strict';

/**
 * Rotas de geração de proposta (DOCX/PDF).
 *
 * POST /generate            – body: payload JSON
 * POST /generate/:dealId    – busca dados do Bitrix
 *
 * Query params:
 *   ?return=pdf|docx  – devolve o arquivo como download
 *   ?skipPdf=true     – pula conversão PDF (mais rápido; útil se Chrome não estiver disponível)
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const { generateProposal } = require('../generator/index');
const { flowLog } = require('../generator/flowLog');
const versionStore = require('../versionStoreAdapter');

const router = express.Router();

const BACKEND_ROOT = path.join(__dirname, '..');

function resolveVersionRowId(req) {
  const qRaw = req.query.versionRowId != null ? req.query.versionRowId : req.query.versionId;
  let versionRowId = qRaw != null && qRaw !== '' ? Number(qRaw) : NaN;
  if (Number.isFinite(versionRowId) && versionRowId > 0) return versionRowId;
  const b = req.body && typeof req.body === 'object' ? req.body : null;
  if (b) {
    const br = b._versionRowId != null ? b._versionRowId : b.versionRowId;
    if (br != null && br !== '') {
      versionRowId = Number(br);
      if (Number.isFinite(versionRowId) && versionRowId > 0) return versionRowId;
    }
  }
  return NaN;
}

async function attachVersionFilePaths(req, result) {
  const versionRowId = resolveVersionRowId(req);
  if (!result.success || !Number.isFinite(versionRowId) || versionRowId <= 0) return;
  if (typeof versionStore.updateFiles !== 'function') return;
  try {
    const docxRel = path.relative(BACKEND_ROOT, result.docxPath).replace(/\\/g, '/');
    const pdfRel = result.pdfPath ? path.relative(BACKEND_ROOT, result.pdfPath).replace(/\\/g, '/') : null;
    await versionStore.updateFiles(versionRowId, docxRel, pdfRel);
  } catch (e) {
    console.error('[generate] registrar caminhos na versão:', e.message);
  }
}

function sendFile(res, filePath, fileName) {
  if (filePath && fs.existsSync(filePath)) {
    return res.download(filePath, fileName, (err) => {
      if (err && !res.headersSent) res.status(500).json({ success: false, error: err.message });
    });
  }
  res.status(404).json({ success: false, error: 'Arquivo não encontrado após geração.' });
}

/** POST /generate  –  body = payload JSON */
router.post('/', async (req, res) => {
  try {
    const payload = req.body;
    const returnFile = req.query.return;
    const skipPdf = req.query.skipPdf === 'true';

    const bodyKeys =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? Object.keys(payload)
        : [];
    console.log('[generate] POST / — corpo:', {
      contentType: req.get('Content-Type') || null,
      chaves: bodyKeys.length ? bodyKeys.slice(0, 40) : '(vazio ou não-JSON)',
      return: returnFile || null,
    });

    if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
      return res.status(400).json({ success: false, error: 'Payload JSON é obrigatório no body.' });
    }

    console.log(
      '[generate] Gerando proposta — company:', payload.companyName ?? '?',
      '| products:', payload.products?.length ?? 0,
      '| services:', payload.services?.length ?? 0
    );
    console.log('[generate] parâmetros IE / documento / fornecedor no body:', {
      companyIe: payload.companyIe ?? payload.CompanyIE ?? null,
      ie: payload.ie ?? payload.IE ?? null,
      companyDocument: payload.companyDocument ?? payload.cnpj ?? null,
      supplierName: payload.supplierName ?? payload.fornecedorDistribuidor ?? null,
    });

    flowLog('http:generate:antes_gerar', { returnFile: returnFile || null, skipPdf });
    const result = await generateProposal({ templateData: payload, skipPdf });
    flowLog('http:generate:depois_gerar', { ok: result.success, error: result.error || null, fileName: result.fileName || null });

    if (!result.success) return res.status(400).json(result);
    await attachVersionFilePaths(req, result);
    if (returnFile === 'pdf') return sendFile(res, result.pdfPath, result.fileName);
    if (returnFile === 'docx') return sendFile(res, result.docxPath, path.basename(result.docxPath));
    res.json(result);
  } catch (err) {
    console.error('[generate] Erro:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/** POST /generate/:dealId  –  busca dados do Bitrix24 */
router.post('/:dealId', async (req, res) => {
  try {
    const dealId = parseInt(req.params.dealId, 10);
    const returnFile = req.query.return;
    const skipPdf = req.query.skipPdf === 'true';

    if (!dealId || isNaN(dealId)) {
      return res.status(400).json({ success: false, error: 'dealId inválido.' });
    }

    console.log('[generate] POST /:dealId — Bitrix dealId:', dealId, 'return:', returnFile || null);

    flowLog('http:generate_deal:antes_gerar', { dealId, returnFile: returnFile || null, skipPdf });
    const result = await generateProposal({ dealId, skipPdf });
    flowLog('http:generate_deal:depois_gerar', { ok: result.success, error: result.error || null, fileName: result.fileName || null });

    if (!result.success) return res.status(400).json(result);
    await attachVersionFilePaths(req, result);
    if (returnFile === 'pdf') return sendFile(res, result.pdfPath, result.fileName);
    if (returnFile === 'docx') return sendFile(res, result.docxPath, path.basename(result.docxPath));
    res.json(result);
  } catch (err) {
    console.error('[generate] Erro:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
