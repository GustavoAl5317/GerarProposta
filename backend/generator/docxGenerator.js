'use strict';

const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const expressionParser = require('docxtemplater/expressions.js');
const { config } = require('./config');
const { safeValue } = require('./utils');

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

function generateDocx(templateData, outputFileName, templatePath) {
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

  doc.render(sanitizeData(templateData));

  // STORE: sem recompressão ZIP; DEFLATE pode alterar bytes e o LibreOffice “ajusta” mídias/posição.
  const buf = doc.getZip().generate({ type: 'nodebuffer', compression: 'STORE' });

  const outputDir = config.paths.output;
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const outputPath = path.join(outputDir, outputFileName);
  fs.writeFileSync(outputPath, buf);
  return outputPath;
}

module.exports = { generateDocx };
