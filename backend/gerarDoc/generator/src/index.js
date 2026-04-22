import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fetchDealData } from './bitrix.js';
import { mapBitrixToTemplate, mapPayloadToTemplate, getMockTemplateData } from './mapper.js';
import { generateDocx } from './docxGenerator.js';
import { convertDocxToPdf } from './pdfConverter.js';
import { config, getTemplatePathForData } from './config.js';
import { sanitizeFileName } from './utils.js';

/**
 * Gera proposta comercial em .docx e PDF
 * @param {Object} options
 * @param {number} options.dealId - ID do negócio no Bitrix
 * @param {Object} [options.templateData] - Dados para o template (ignora Bitrix se informado)
 * @param {boolean} [options.skipPdf] - Se true, não converte para PDF
 * @returns {Promise<{success: boolean, docxPath?: string, pdfPath?: string, fileName?: string, error?: string}>}
 */
export async function generateProposal({ dealId, templateData, skipPdf = false }) {
  try {
    let data;

    if (templateData) {
      data = mapPayloadToTemplate(templateData);
    } else if (dealId) {
      const rawData = await fetchDealData(dealId);
      data = mapBitrixToTemplate(rawData);
    } else {
      throw new Error('dealId ou templateData (payload) é obrigatório');
    }

    const baseName = sanitizeFileName(data.companyName ?? data.clientName);
    const proposalNum = String(data.proposalNumber || '').replace(/\s/g, '-');
    const fileNameBase = `proposta-${proposalNum || baseName}-${Date.now()}`;
    const docxFileName = `${fileNameBase}.docx`;

    ensureDirectories();

    const templatePath = getTemplatePathForData(data);
    const docxPath = await generateDocx(data, docxFileName, templatePath);

    let pdfPath = null;
    if (!skipPdf) {
      try {
        pdfPath = await convertDocxToPdf(docxPath);
      } catch (pdfErr) {
        // PDF opcional: se LibreOffice não estiver instalado, retorna só DOCX
        pdfPath = null;
      }
    }

    const pdfFileName = pdfPath ? path.basename(pdfPath) : null;

    return {
      success: true,
      docxPath,
      pdfPath: pdfPath || undefined,
      fileName: pdfFileName || docxFileName,
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
    };
  }
}

function ensureDirectories() {
  const dirs = [config.paths.output, config.paths.tmp];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

async function main() {
  const useMock = process.argv.includes('--mock');
  const skipPdf = process.argv.includes('--no-pdf');

  if (useMock) {
    const mockData = getMockTemplateData(123);
    const result = await generateProposal({
      templateData: mockData,
      skipPdf,
    });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.success ? 0 : 1);
  }

  const dealId = process.argv[2] ? parseInt(process.argv[2], 10) : null;
  if (!dealId) {
    console.error('Uso: node src/index.js <dealId>');
    console.error('     node src/index.js --mock   (usa dados mockados)');
    process.exit(1);
  }

  const result = await generateProposal({ dealId });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.success ? 0 : 1);
}

const __filename = fileURLToPath(import.meta.url);
if (path.resolve(process.argv[1] || '') === path.resolve(__filename)) {
  main();
}
