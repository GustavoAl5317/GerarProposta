'use strict';

const fs = require('fs');
const path = require('path');
const { fetchDealData } = require('./bitrix');
const { mapBitrixToTemplate, mapPayloadToTemplate } = require('./mapper');
const { generateDocx } = require('./docxGenerator');
const { convertDocxToPdf } = require('./pdfConverter');
const { config, getTemplatePathForData } = require('./config');
const { sanitizeFileName } = require('./utils');
const { flowLog, summarizeCrmEntity, summarizeTemplateData } = require('./flowLog');

function ensureDirectories() {
  [config.paths.output, config.paths.tmp].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

/**
 * Gera proposta comercial em DOCX e opcionalmente PDF.
 * @param {{ dealId?: number, templateData?: object, skipPdf?: boolean }} options
 * @returns {Promise<{ success, docxPath?, pdfPath?, fileName?, error? }>}
 */
async function generateProposal({ dealId, templateData, skipPdf = false }) {
  try {
    let data;

    if (templateData) {
      flowLog('gerador:entrada', {
        modo: 'payload_json',
        skipPdf: !!skipPdf,
        chavesPayload: templateData && typeof templateData === 'object' ? Object.keys(templateData).length : 0,
        amostra: summarizeTemplateData(
          {
            companyName: templateData?.companyName,
            companyIe: templateData?.companyIe ?? templateData?.ie,
            supplierName: templateData?.supplierName,
            nProdutos: templateData?.products?.length,
            nServicos: templateData?.services?.length,
          },
          20
        ),
      });
      data = mapPayloadToTemplate(templateData);
    } else if (dealId) {
      flowLog('gerador:entrada', { modo: 'bitrix_deal', dealId, skipPdf: !!skipPdf });
      const rawData = await fetchDealData(dealId);
      flowLog('gerador:bitrix_bruto', {
        deal: summarizeCrmEntity(rawData?.deal, 25),
        company: summarizeCrmEntity(rawData?.company, 25),
        contact: rawData?.contact
          ? { ID: rawData.contact.ID, NAME: rawData.contact.NAME, LAST_NAME: rawData.contact.LAST_NAME }
          : null,
        linhasProduto: Array.isArray(rawData?.dealProductRows) ? rawData.dealProductRows.length : 0,
      });
      data = mapBitrixToTemplate(rawData);
    } else {
      throw new Error('dealId ou templateData (payload) é obrigatório');
    }

    flowLog('gerador:apos_mapear_template', summarizeTemplateData(data, 50));

    ensureDirectories();

    const baseName = sanitizeFileName(data.companyName ?? data.clientName);
    const proposalNum = String(data.proposalNumber || '').replace(/\s/g, '-');
    const fileNameBase = `proposta-${proposalNum || baseName}-${Date.now()}`;
    const docxFileName = `${fileNameBase}.docx`;

    const templatePath = getTemplatePathForData(data);
    flowLog('gerador:docx_inicio', { arquivo: docxFileName, template: String(templatePath || '') });
    const docxPath = generateDocx(data, docxFileName, templatePath);
    flowLog('gerador:docx_ok', { path: docxPath });

    let pdfPath = null;
    if (!skipPdf) {
      try {
        console.log('[generator] Convertendo DOCX → PDF...');
        pdfPath = await convertDocxToPdf(docxPath);
        console.log('[generator] PDF gerado:', pdfPath);
      } catch (pdfErr) {
        console.error('[generator] Falha ao gerar PDF:', pdfErr.message);
        if (pdfErr.stack) console.error(pdfErr.stack);
        pdfPath = null;
      }
    } else {
      console.log('[generator] skipPdf=true — PDF pulado.');
    }

    const finalFileName = pdfPath ? path.basename(pdfPath) : docxFileName;
    console.log('[generator] Resultado:', pdfPath ? 'DOCX + PDF' : 'só DOCX', '→', finalFileName);
    flowLog('gerador:concluido', { fileName: finalFileName, temPdf: !!pdfPath });

    return {
      success: true,
      docxPath,
      pdfPath: pdfPath || undefined,
      fileName: finalFileName,
    };
  } catch (err) {
    flowLog('gerador:erro', { mensagem: err.message });
    return { success: false, error: err.message };
  }
}

module.exports = { generateProposal };
