import { fileURLToPath } from 'url';
import path from 'path';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.resolve(__dirname, '..');

const templatesDir = path.join(rootDir, 'templates');

function resolveTemplatePath(envValue, defaultFile) {
  if (envValue) {
    const p = path.isAbsolute(envValue) ? envValue : path.resolve(rootDir, envValue);
    return p;
  }
  return path.join(templatesDir, defaultFile);
}

export const config = {
  bitrix: {
    webhookUrl: process.env.BITRIX_WEBHOOK_URL || '',
  },

  paths: {
    template: resolveTemplatePath(process.env.TEMPLATE_PATH, 'proposta-misto.docx'),
    templateProdutosOnly: resolveTemplatePath(process.env.TEMPLATE_PRODUTOS, 'proposta-produtos-only.docx'),
    templateServicosOnly: resolveTemplatePath(process.env.TEMPLATE_SERVICOS, 'proposta-servicos-only.docx'),
    templateMisto: resolveTemplatePath(process.env.TEMPLATE_MISTO, 'proposta-misto.docx'),
    output: process.env.OUTPUT_PATH || path.join(rootDir, 'output'),
    tmp: process.env.TMP_PATH || path.join(rootDir, 'tmp'),
  },

  libreOffice: {
    path: process.env.LIBREOFFICE_PATH || getLibreOfficePath(),
  },
};

/**
 * Retorna o caminho do template conforme o payload (produtos/serviços)
 * @param {{ products: unknown[], services: unknown[] }} data - Dados mapeados
 * @returns {string} Caminho do template
 */
export function getTemplatePathForData(data) {
  const hasProducts = Array.isArray(data?.products) && data.products.length > 0;
  const hasServices = Array.isArray(data?.services) && data.services.length > 0;

  if (hasProducts && !hasServices) return config.paths.templateProdutosOnly;
  if (hasServices && !hasProducts) return config.paths.templateServicosOnly;
  return config.paths.templateMisto;
}

function getLibreOfficePath() {
  if (process.env.LIBREOFFICE_PATH) {
    return process.env.LIBREOFFICE_PATH;
  }
  const isWindows = process.platform === 'win32';
  const candidates = isWindows
    ? [
        'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
        'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
      ]
    : ['/usr/bin/libreoffice', '/usr/bin/soffice'];
  return candidates.find((p) => existsSync(p)) || candidates[0];
}
