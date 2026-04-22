'use strict';

/**
 * Gera interatell-bundle.css na raiz do wizard (um nível acima de backend/).
 * Assim GET /interatell-bundle.css funciona só com express.static (sem rota extra).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PARTS = [
  'css/style.css',
  'css/ui.css',
  'css/ux-enhancements.css',
  'css/design-polish.css',
  'css/versions-step.css',
];

const outPath = path.join(ROOT, 'interatell-bundle.css');
let merged = '/* Gerado por backend/build-css-bundle.js — não edite à mão */\n\n';
for (const rel of PARTS) {
  const fp = path.join(ROOT, rel);
  merged += fs.readFileSync(fp, 'utf8') + '\n\n';
}
fs.writeFileSync(outPath, merged, 'utf8');
console.log('[build-css-bundle] wrote', path.relative(ROOT, outPath));
