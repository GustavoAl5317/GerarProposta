import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { generateProposal } from './index.js';
import { config } from './config.js';

const app = express();

// CORS - permite requisições do Bitrix24, ngrok, etc.
const corsOrigin = process.env.CORS_ORIGIN || '*';
const corsOptions = {
  origin: corsOrigin === '*' ? true : corsOrigin.split(',').map((o) => o.trim()),
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'],
  credentials: false,
  optionsSuccessStatus: 204,
};
app.use(cors(corsOptions));

// Handler explícito para OPTIONS (preflight) - garante resposta antes do body parser
app.options('*', cors(corsOptions));

// Parser JSON customizado para logar body inválido
app.use(express.raw({ type: 'application/json', limit: '5mb' }));
app.use((req, res, next) => {
  if (req.body && Buffer.isBuffer(req.body) && req.body.length > 0) {
    try {
      req.body = JSON.parse(req.body.toString('utf8'));
    } catch (e) {
      const raw = req.body.toString('utf8');
      console.error('[generate] JSON inválido. Body recebido (primeiros 300 chars):', raw.substring(0, 300));
      return res.status(400).json({ success: false, error: 'JSON inválido: ' + e.message });
    }
  }
  next();
});

const PORT = process.env.PORT || 3000;

/** Log de todas as requisições */
app.use((req, res, next) => {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${req.method} ${req.path} ${req.query.return ? `return=${req.query.return}` : ''}`);
  next();
});

/**
 * GET /health - Health check (útil para ngrok)
 */
app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'proposal-generator' });
});

/**
 * POST /generate - Gera proposta a partir do payload JSON
 *
 * Body: JSON conforme docs/PAYLOAD.md
 *
 * Query params:
 *   - return=pdf | docx - Se informado, retorna o arquivo como download
 *   - skipPdf=true - Não converte para PDF (mais rápido)
 *
 * Resposta padrão (JSON):
 *   { success, docxPath, pdfPath, fileName, error? }
 *
 * Com ?return=pdf ou ?return=docx:
 *   Retorna o arquivo como download
 */
app.post('/generate', async (req, res) => {
  try {
    const payload = req.body;
    const returnFile = req.query.return; // 'pdf' ou 'docx'
    const skipPdf = req.query.skipPdf === 'true';

    const hasBody = payload && Object.keys(payload).length > 0;
    console.log('[generate] Payload recebido:', hasBody ? { companyName: payload?.companyName, products: payload?.products?.length ?? 0, services: payload?.services?.length ?? 0 } : 'VAZIO');
    if (hasBody) {
      console.log('[generate] Payload completo:\n' + JSON.stringify(payload, null, 2));
    }

    if (!payload || typeof payload !== 'object' || !hasBody) {
      console.log('[generate] ERRO: payload inválido ou vazio. Envie JSON com Content-Type: application/json');
      return res.status(400).json({
        success: false,
        error: 'Payload JSON é obrigatório no body',
      });
    }

    console.log('[generate] Iniciando geração...');
    const result = await generateProposal({
      templateData: payload,
      skipPdf,
    });

    console.log('[generate] Resultado:', result.success ? 'OK' : 'ERRO', result.success ? { docxPath: result.docxPath, pdfPath: result.pdfPath } : { error: result.error });

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Retornar arquivo como download
    if (returnFile === 'pdf' && result.pdfPath && fs.existsSync(result.pdfPath)) {
      console.log('[generate] Enviando PDF:', result.fileName);
      return res.download(result.pdfPath, result.fileName, (err) => {
        if (err) res.status(500).json({ success: false, error: err.message });
      });
    }
    if (returnFile === 'docx' && result.docxPath && fs.existsSync(result.docxPath)) {
      const docxName = path.basename(result.docxPath);
      console.log('[generate] Enviando DOCX:', docxName);
      return res.download(result.docxPath, docxName, (err) => {
        if (err) res.status(500).json({ success: false, error: err.message });
      });
    }

    if (returnFile && !returnFile.match(/^(pdf|docx)$/)) {
      console.log('[generate] AVISO: return não é pdf nem docx, retornando JSON');
    }

    // Resposta JSON com caminhos
    res.json(result);
  } catch (err) {
    console.error('[generate] EXCEÇÃO:', err.message);
    console.error(err.stack);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/**
 * POST /generate/:dealId - Gera a partir do dealId do Bitrix
 */
app.post('/generate/:dealId', async (req, res) => {
  try {
    const dealId = parseInt(req.params.dealId, 10);
    const returnFile = req.query.return;
    const skipPdf = req.query.skipPdf === 'true';

    if (!dealId || isNaN(dealId)) {
      return res.status(400).json({ success: false, error: 'dealId inválido' });
    }

    const result = await generateProposal({ dealId, skipPdf });

    if (!result.success) {
      return res.status(400).json(result);
    }

    if (returnFile === 'pdf' && result.pdfPath && fs.existsSync(result.pdfPath)) {
      return res.download(result.pdfPath, result.fileName);
    }
    if (returnFile === 'docx' && result.docxPath && fs.existsSync(result.docxPath)) {
      return res.download(result.docxPath, path.basename(result.docxPath));
    }

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  console.log('');
  console.log('Endpoints:');
  console.log('  GET  /health           - Health check');
  console.log('  POST /generate         - Gera proposta (body: JSON payload)');
  console.log('  POST /generate/:dealId - Gera a partir do Bitrix');
  console.log('');
  console.log('Query params para /generate:');
  console.log('  ?return=pdf  - Retorna o PDF como download');
  console.log('  ?return=docx - Retorna o DOCX como download');
  console.log('  ?skipPdf=true - Não converte para PDF (mais rápido)');
  console.log('');
  console.log('CORS habilitado para requisições cross-origin (Bitrix24, etc.)');
  console.log('Para expor: cloudflared tunnel --url http://localhost:' + PORT);
});
