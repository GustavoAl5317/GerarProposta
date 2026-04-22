'use strict';

const path = require('path');
const { existsSync } = require('fs');

// Raiz do backend (uma pasta acima de generator/)
const backendDir = path.resolve(__dirname, '..');

// Templates: TEMPLATES_DIR no .env, ou gerarDoc/generator/templates/ por padrão
const defaultTemplatesDir = path.resolve(backendDir, '../gerarDoc/generator/templates');

function resolveTemplatePath(envValue, defaultFile) {
  const dir = process.env.TEMPLATES_DIR
    ? (path.isAbsolute(process.env.TEMPLATES_DIR)
        ? process.env.TEMPLATES_DIR
        : path.resolve(backendDir, process.env.TEMPLATES_DIR))
    : defaultTemplatesDir;
  if (envValue) {
    return path.isAbsolute(envValue) ? envValue : path.resolve(dir, envValue);
  }
  return path.join(dir, defaultFile);
}

function getSystemBrowserPath() {
  if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
  ];
  return candidates.find((p) => existsSync(p)) || null;
}

const config = {
  bitrix: {
    webhookUrl: process.env.BITRIX_WEBHOOK_URL || '',
  },
  paths: {
    template: resolveTemplatePath(process.env.TEMPLATE_PATH, 'proposta-misto.docx'),
    templateProdutosOnly: resolveTemplatePath(process.env.TEMPLATE_PRODUTOS, 'proposta-produtos-only.docx'),
    templateServicosOnly: resolveTemplatePath(process.env.TEMPLATE_SERVICOS, 'proposta-servicos-only.docx'),
    templateMisto: resolveTemplatePath(process.env.TEMPLATE_MISTO, 'proposta-misto.docx'),
    output: process.env.OUTPUT_PATH || path.join(backendDir, 'output'),
    tmp: process.env.TMP_PATH || path.join(backendDir, 'tmp'),
  },
  browser: {
    executablePath: getSystemBrowserPath(),
  },
};

function getTemplatePathForData(data) {
  const hasProducts = Array.isArray(data?.products) && data.products.length > 0;
  const hasServices = Array.isArray(data?.services) && data.services.length > 0;
  if (hasProducts && !hasServices) return config.paths.templateProdutosOnly;
  if (hasServices && !hasProducts) return config.paths.templateServicosOnly;
  return config.paths.templateMisto;
}

module.exports = { config, getTemplatePathForData };
