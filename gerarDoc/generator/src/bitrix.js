import axios from 'axios';
import { config } from './config.js';

/**
 * Chama método da API REST do Bitrix24
 */
async function bitrixCall(method, params = {}) {
  const url = config.bitrix.webhookUrl;
  if (!url) {
    throw new Error('BITRIX_WEBHOOK_URL não configurado no .env');
  }
  const { data } = await axios.get(`${url}${method}`, { params });
  if (data.error) {
    throw new Error(data.error_description || data.error || 'Erro na API Bitrix');
  }
  return data;
}

/**
 * Busca as product rows (itens) vinculados ao negócio no Bitrix.
 * Fonte: crm.deal.productrows.get
 */
export async function getDealProductRows(dealId) {
  const dealIdNum = Number(dealId);
  if (!dealIdNum || isNaN(dealIdNum)) {
    throw new Error('dealId inválido');
  }

  const data = await bitrixCall('crm.deal.productrows.get', { id: dealIdNum });
  const result = data.result ?? data ?? [];

  return Array.isArray(result) ? result : [];
}

/**
 * Busca dados completos do negócio/proposta para gerar o documento
 */
export async function fetchDealData(dealId) {
  const dealIdNum = Number(dealId);
  if (!dealIdNum || isNaN(dealIdNum)) {
    throw new Error('dealId inválido');
  }

  const [dealRes, dealProductRows] = await Promise.all([
    bitrixCall('crm.deal.get', { id: dealIdNum }),
    getDealProductRows(dealIdNum),
  ]);

  const deal = dealRes?.result ?? dealRes;

  let company = null;
  let contact = null;

  if (deal?.COMPANY_ID) {
    try {
      const companyRes = await bitrixCall('crm.company.get', { id: deal.COMPANY_ID });
      company = companyRes?.result ?? companyRes;
    } catch {
      company = null;
    }
  }

  if (deal?.CONTACT_ID) {
    try {
      const contactIds = Array.isArray(deal.CONTACT_ID) ? deal.CONTACT_ID : [deal.CONTACT_ID];
      const firstId = contactIds[0];
      if (firstId) {
        const contactRes = await bitrixCall('crm.contact.get', { id: firstId });
        contact = contactRes?.result ?? contactRes;
      }
    } catch {
      contact = null;
    }
  }

  return {
    deal,
    company,
    contact,
    dealProductRows: Array.isArray(dealProductRows) ? dealProductRows : [],
  };
}
