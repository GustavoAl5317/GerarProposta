/**
 * API + persistência de regras do passo Produtos (fator, contas EB, comissão, etc.).
 * GET/PUT  /api/panel/config
 * Token opcional: PANEL_WRITE_KEY no .env — envie header Authorization: Bearer <chave> ou X-Panel-Key.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const router = express.Router();

/** Raiz do wizard (index.html, interatell-bundle.css, css/) — um nível acima de backend/ */
const FRONTEND_ROOT = path.join(__dirname, '..', '..');

const DATA_FILE = path.join(__dirname, '..', 'data', 'app-logic.json');

const DEFAULTS = {
  productStep: {
    defaultFactor: 1.3,
    minFactor: 1.3,
    /** Participação "Empresa bruta" — cliente isento de ICMS */
    ebRateIsento: 0.6,
    /** Participação "Empresa bruta" — cliente não isento */
    ebRateNaoIsento: 0.565,
    commissionBands: [
      { min: 10, max: 12.99, ratePercent: 0.7 },
      { min: 13, max: 13.99, ratePercent: 1.5 },
      { min: 14, max: 14.99, ratePercent: 2.1 },
      { min: 15, max: 16.99, ratePercent: 2.4 },
      { min: 17, max: null, ratePercent: 2.7 },
    ],
    /** Tabela do passo 3: oculta linhas SRV (só no grid; lógica de listas mantém-se em EXCLUDE_SERVICES) */
    excludeServicesFromProductTable: true,
  },
};

function ensureDataDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readStored() {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const p = JSON.parse(raw);
    return p && typeof p === 'object' ? p : {};
  } catch (e) {
    console.error('[panel] leitura app-logic.json:', e.message);
    return {};
  }
}

/**
 * @param {object} base
 * @param {object} over
 */
function deepMergeProductStep(base, over) {
  if (!over || typeof over !== 'object') return base;
  const out = { ...base };
  for (const k of Object.keys(over)) {
    const v = over[k];
    if (k === 'commissionBands' && Array.isArray(v)) {
      out[k] = v.map((b) => ({ ...b }));
    } else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = deepMergeProductStep(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function sortBands(bands) {
  if (!Array.isArray(bands)) return [];
  return [...bands].sort((a, b) => (Number(a.min) || 0) - (Number(b.min) || 0));
}

function isWriteKeySet() {
  return String(process.env.PANEL_WRITE_KEY || '').trim() !== '';
}

const ACCESS_COOKIE = 'interatell_panel_a';

function getAccessKey() {
  return String(process.env.PANEL_ACCESS_KEY || '').trim();
}

function isAccessKeySet() {
  return getAccessKey() !== '';
}

/** Valor de cookie HttpOnly (não expõe a chave; serve só para a mesma chave = mesmo token). */
function makeAccessCookieValue() {
  const k = getAccessKey();
  if (!k) return '';
  return crypto.createHmac('sha256', k).update('interatell-panel-access-v1').digest('base64url');
}

function parseCookies(req) {
  const o = {};
  const raw = String(req.headers.cookie || '');
  if (!raw) return o;
  raw.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const name = part.slice(0, i).trim();
    o[name] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return o;
}

/**
 * Sessão do painel: cookie definido por POST /api/panel/login, ou o mesmo segredo no header
 * (útil sem cookies em alguns iframes).
 */
function hasPanelAccess(req) {
  if (!isAccessKeySet()) return true;
  const v = makeAccessCookieValue();
  const c = parseCookies(req)[ACCESS_COOKIE];
  if (c && c === v) return true;
  const h = String(req.get('Authorization') || '');
  const bearer = h.replace(/^Bearer\s+/i, '').trim();
  const k = getAccessKey();
  if (bearer === k) return true;
  return false;
}

function getConfig() {
  const stored = readStored();
  const productStep = deepMergeProductStep(
    { ...DEFAULTS.productStep, commissionBands: DEFAULTS.productStep.commissionBands.map((b) => ({ ...b })) },
    stored.productStep && typeof stored.productStep === 'object' ? stored.productStep : {}
  );
  productStep.commissionBands = sortBands(productStep.commissionBands);
  return {
    productStep,
    writeKeyRequired: isWriteKeySet(),
    accessKeyRequired: isAccessKeySet(),
  };
}

function validateConfig(body) {
  const err = (msg) => new Error(msg);
  if (!body || typeof body !== 'object') throw err('Body JSON inválido.');
  const ps = body.productStep;
  if (!ps || typeof ps !== 'object') throw err('Falta productStep.');

  const num = (v, name, min, max) => {
    const n = Number(v);
    if (Number.isNaN(n) || n <= 0) throw err(name + ' deve ser um número > 0.');
    if (min != null && n < min) throw err(name + ' abaixo do mínimo.');
    if (max != null && n > max) throw err(name + ' acima do máximo.');
    return n;
  };

  const def = num(ps.defaultFactor, 'defaultFactor', 0.01, 100);
  const minF = num(ps.minFactor, 'minFactor', 0.01, 100);
  if (minF > def) throw err('minFactor não pode ser maior que defaultFactor (ajuste os dois).');

  const eb1 = Number(ps.ebRateIsento);
  const eb2 = Number(ps.ebRateNaoIsento);
  if (Number.isNaN(eb1) || eb1 < 0 || eb1 > 1) throw err('ebRateIsento deve ser 0 a 1.');
  if (Number.isNaN(eb2) || eb2 < 0 || eb2 > 1) throw err('ebRateNaoIsento deve ser 0 a 1.');

  if (!Array.isArray(ps.commissionBands) || ps.commissionBands.length === 0) {
    throw err('commissionBands deve ser um array com pelo menos uma faixa.');
  }
  for (const b of ps.commissionBands) {
    if (!b || typeof b !== 'object') throw err('Cada faixa de comissão deve ser um objeto.');
    const mn = Number(b.min);
    if (Number.isNaN(mn)) throw err('Faixa: min inválido.');
    let mx = b.max;
    if (mx != null && mx !== '') {
      mx = Number(mx);
      if (Number.isNaN(mx)) throw err('Faixa: max inválido.');
      if (mx < mn) throw err('Faixa: max < min.');
    } else {
      mx = null;
    }
    const rp = Number(b.ratePercent);
    if (Number.isNaN(rp) || rp < 0 || rp > 100) throw err('ratePercent deve ser 0–100.');
  }

  if (typeof ps.excludeServicesFromProductTable !== 'boolean') {
    throw err('excludeServicesFromProductTable deve ser true ou false.');
  }

  const bandsClean = sortBands(
    ps.commissionBands.map((b) => ({
      min: Number(b.min),
      max: b.max == null || b.max === '' ? null : Number(b.max),
      ratePercent: Number(b.ratePercent),
    }))
  );
  for (let i = 0; i < bandsClean.length - 1; i++) {
    if (bandsClean[i].max == null) {
      throw err(
        'Em cada faixa, preencha a margem máx. (%) em todas, exceto na última (a última pode ficar vazia = "para cima"). ' +
          'Isto evita a comissão errada para todos os itens.'
      );
    }
  }

  return {
    productStep: {
      defaultFactor: def,
      minFactor: minF,
      ebRateIsento: eb1,
      ebRateNaoIsento: eb2,
      commissionBands: bandsClean,
      excludeServicesFromProductTable: ps.excludeServicesFromProductTable,
    },
  };
}

/**
 * CSS do painel: não depende de express.static nem de /interatell-bundle na raiz do URL.
 * GET /api/panel/app.css
 */
router.get('/app.css', (req, res) => {
  const bundle = path.join(FRONTEND_ROOT, 'interatell-bundle.css');
  const fallback = path.join(FRONTEND_ROOT, 'css', 'style.css');
  const file = fs.existsSync(bundle) ? bundle : fs.existsSync(fallback) ? fallback : null;
  if (!file) {
    console.error('[panel] app.css: ficheiro em falta. Esperado', bundle, 'ou', fallback);
    return res
      .status(404)
      .type('text/css')
      .send('/* Erro: corra npm run build:css na raiz do projeto ou verifique se existe css/style.css */');
  }
  res.type('text/css');
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.sendFile(file, (err) => {
    if (err) {
      console.error('[panel] app.css:', err.message);
      if (!res.headersSent) res.status(500).end();
    }
  });
});

function checkWriteKey(req) {
  const key = String(process.env.PANEL_WRITE_KEY || '').trim();
  if (!key) {
    console.warn('[panel] PUT /api/panel/config sem PANEL_WRITE_KEY — permitido (defina a chave em produção).');
    return true;
  }
  const h = String(req.get('Authorization') || '');
  const bearer = h.replace(/^Bearer\s+/i, '').trim();
  const x = String(req.get('X-Panel-Key') || '').trim();
  if (bearer === key || x === key) return true;
  return false;
}

/** Metadado público (sem dados da config). */
router.get('/meta', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    accessKeyRequired: isAccessKeySet(),
    writeKeyRequired: isWriteKeySet(),
  });
});

/**
 * Sessão do painel (cookie) — o GET /config fica público para o index.html (Gerador) ler regras.
 * O painel usa isto para saber se mostra o ecrã de entrada.
 */
router.get('/access-status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAccessKeySet()) {
    return res.json({ accessKeyRequired: false, authenticated: true });
  }
  return res.json({
    accessKeyRequired: true,
    authenticated: hasPanelAccess(req),
  });
});

router.get('/config', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json(getConfig());
  } catch (e) {
    res.status(500).json({ error: (e && e.message) || 'Erro ao ler config.' });
  }
});

function setAccessCookie(res) {
  const v = makeAccessCookieValue();
  if (!v) return;
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  const maxAge = 7 * 24 * 60 * 60;
  res.append(
    'Set-Cookie',
    `${ACCESS_COOKIE}=${encodeURIComponent(v)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${
      isProd ? '; Secure' : ''
    }`
  );
}

function clearAccessCookie(res) {
  res.append('Set-Cookie', `${ACCESS_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

router.post('/login', (req, res) => {
  if (!isAccessKeySet()) {
    return res.json({ ok: true, accessKeyRequired: false, writeKeyRequired: isWriteKeySet() });
  }
  const key = (req.body && String(req.body.accessKey || '').trim()) || '';
  if (key !== getAccessKey()) {
    return res.status(401).json({ error: 'Chave de acesso incorreta.', code: 'ACCESS_DENIED' });
  }
  setAccessCookie(res);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, accessKeyRequired: true, writeKeyRequired: isWriteKeySet() });
});

router.post('/logout', (req, res) => {
  clearAccessCookie(res);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true });
});

router.put('/config', (req, res) => {
  if (isAccessKeySet() && !hasPanelAccess(req)) {
    return res
      .status(401)
      .json({ error: 'Sessão do painel inválida. Entre de novo (PANEL_ACCESS_KEY).', code: 'ACCESS_REQUIRED' });
  }
  if (!checkWriteKey(req)) {
    return res.status(401).json({ error: 'Não autorizado. Defina PANEL_WRITE_KEY no .env e envie o header correto.' });
  }
  try {
    const validated = validateConfig(req.body);
    ensureDataDir();
    fs.writeFileSync(DATA_FILE, JSON.stringify(validated, null, 2), 'utf8');
    res.json({ ok: true, config: getConfig() });
  } catch (e) {
    const code = (e && e.message && e.message.length) ? 400 : 500;
    res.status(code).json({ error: (e && e.message) || 'Erro ao gravar.' });
  }
});

module.exports = { router, getConfig, DEFAULTS, DATA_FILE };
