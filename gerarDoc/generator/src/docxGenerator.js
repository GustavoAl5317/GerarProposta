import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { config } from './config.js';
import { safeValue } from './utils.js';

// Parser Angular permite usar {$index} e {$index + 1} nos loops
const require = createRequire(import.meta.url);
const expressionParser = require('docxtemplater/expressions.js');

/**
 * Garante que nenhum valor undefined chegue ao Docxtemplater
 */
function sanitizeData(data) {
  const out = {};
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      out[key] = value.map((item) =>
        typeof item === 'object' && item !== null
          ? Object.fromEntries(
              Object.entries(item).map(([k, v]) => [k, v === undefined || v === null ? '' : v])
            )
          : safeValue(item)
      );
    } else {
      out[key] = value === undefined || value === null ? '' : value;
    }
  }
  return out;
}

/**
 * Gera arquivo .docx a partir do template e dados
 * @param {Object} templateData - Dados para o template
 * @param {string} outputFileName - Nome do arquivo de saída
 * @param {string} [templatePath] - Caminho do template (se omitido, usa config.paths.template)
 */
export function generateDocx(templateData, outputFileName, templatePath) {
  const pathToUse = templatePath || config.paths.template;
  if (!fs.existsSync(pathToUse)) {
    throw new Error(`Template não encontrado: ${pathToUse}`);
  }

  const content = fs.readFileSync(pathToUse, 'binary');
  const zip = new PizZip(content);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '',
    parser: expressionParser,
  });

  const sanitized = sanitizeData(templateData);
  doc.render(sanitized);

  // STORE: evita recompressão do pacote; melhor fidelidade de imagens no LibreOffice
  const buf = doc.getZip().generate({
    type: 'nodebuffer',
    compression: 'STORE',
  });

  const outputDir = config.paths.output;
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = path.join(outputDir, outputFileName);
  fs.writeFileSync(outputPath, buf);
  return outputPath;
}
