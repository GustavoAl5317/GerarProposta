/**
 * API de versionamento (Supabase) + frontend estático na mesma porta.
 */

require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const versionStore = require('./versionStoreAdapter');
const versionRoutes = require('./routes/version-routes');
const generateRoutes = require('./routes/generate-routes');
const panelModule = require('./routes/panel-routes');

const app = express();
const PORT = process.env.PORT || 3001;

/** Pasta do wizard (index.html, js/, css/) — um nível acima de backend/ */
const FRONTEND_ROOT = path.join(__dirname, '..');

/** Regista no terminal cada pedido (útil para ver se o tráfego chega ao Node). Desligar: HTTP_LOG=false no .env */
const HTTP_LOG = process.env.HTTP_LOG !== 'false';
if (HTTP_LOG) {
  app.use((req, res, next) => {
    const started = Date.now();
    const url = req.originalUrl || req.url || '';
    res.on('finish', () => {
      const ms = Date.now() - started;
      console.log(`[HTTP] ${req.method} ${url} → ${res.statusCode} (${ms}ms)`);
    });
    next();
  });
}

app.use(cors());
app.use(express.json({ limit: '512kb' }));

app.use('/api/versions', versionRoutes);
app.use('/api/panel', panelModule.router);
app.use('/generate', generateRoutes);

function sendPanelPage(req, res) {
  res.type('html');
  res.sendFile(path.join(__dirname, 'panel', 'panel.html'));
}
/** Bitrix abre o manipulador com POST — a mesma lógica do / para o index. */
app.get('/panel', sendPanelPage);
app.post('/panel', sendPanelPage);
app.get('/painel', sendPanelPage);
app.post('/painel', sendPanelPage);

app.get('/health', (req, res) => {
  const storage =
    String(process.env.VERSIONS_DB || '').toLowerCase() === 'postgres' ? 'postgres' : 'sqlite';
  res.json({
    ok: true,
    service: 'proposal-versions',
    storage,
  });
});

/** CSS agregado: interatell-bundle.css na raiz (npm run build:css). Rota explícita evita 404 se o static falhar. */
app.get('/interatell-bundle.css', (req, res) => {
  const bundle = path.join(FRONTEND_ROOT, 'interatell-bundle.css');
  const fallback = path.join(FRONTEND_ROOT, 'css', 'style.css');
  const file = fs.existsSync(bundle) ? bundle : fallback;
  res.type('text/css');
  res.setHeader('Cache-Control', 'public, max-age=120');
  res.sendFile(file, (err) => {
    if (err) {
      console.error('[App] interatell-bundle.css:', err.message);
      if (!res.headersSent) res.status(404).end();
    }
  });
});

/** Bitrix abre o app com POST no manipulador — serve index.html normalmente. */
app.post('/', (req, res) => {
  res.sendFile(path.join(FRONTEND_ROOT, 'index.html'));
});

/** Não expor backend, node_modules nem dotenv pelo static */
app.use((req, res, next) => {
  const p = req.path || '';
  if (
    p.startsWith('/backend') ||
    p.startsWith('/node_modules') ||
    /\.env$/i.test(p) ||
    p.includes('..')
  ) {
    res.status(404).end();
    return;
  }
  next();
});

app.use(
  express.static(FRONTEND_ROOT, {
    index: 'index.html',
    dotfiles: 'ignore',
    extensions: ['html'],
  })
);

versionStore
  .initStore()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[App] http://localhost:${PORT}/  (frontend + API)`);
      console.log(`[App] ngrok/túnel: use a mesma porta (ex.: ngrok http ${PORT}) senão o CSS e o /painel não batem neste servidor.`);
      console.log(`[App] GET/POST /api/versions  GET /api/versions/:id/file  PATCH /api/versions/:id/disk`);
      console.log('[App] GET/POST /panel e /painel  |  GET/PUT /api/panel/config  (lógica do passo Produtos)');
      console.log('[App] POST /generate  POST /generate/:dealId  (?return=pdf|docx&skipPdf=true&versionRowId=)');
      console.log(
        `[App] Logs de pedidos HTTP no terminal: ${HTTP_LOG ? 'ligados (HTTP_LOG≠false)' : 'desligados'} — só verá [generate]… após POST /generate com JSON`
      );
      console.log(
        `[App] Rastreio [FLUXO:…] no gerador: ${process.env.PROPOSTA_FLOW_LOG !== 'false' ? 'ligado (defina PROPOSTA_FLOW_LOG=false no .env para silenciar)' : 'desligado'}`
      );
      const st =
        String(process.env.VERSIONS_DB || '').toLowerCase() === 'postgres' ? 'Postgres (DATABASE_URL)' : 'SQLite';
      console.log('[App] Versionamento:', st);
    });
  })
  .catch((err) => {
    const msg =
      (err && err.message) ||
      (typeof err === 'string' ? err : null) ||
      (err && err.code) ||
      'Erro desconhecido';
    console.error('[App] Falha ao inicializar armazenamento de versões:', msg);
    if (err && err.stack) console.error(err.stack);
    process.exit(1);
  });
