'use strict';

const axios = require('axios');
const { config } = require('./config');

async function bitrixCall(method, params = {}) {
  const url = config.bitrix.webhookUrl;
  if (!url) throw new Error('BITRIX_WEBHOOK_URL não configurado no .env');
  const { data } = await axios.get(`${url}${method}`, { params });
  if (data.error) throw new Error(data.error_description || data.error || 'Erro na API Bitrix');
  return data;
}

async function getDealProductRows(dealId) {
  const id = Number(dealId);
  if (!id || isNaN(id)) throw new Error('dealId inválido');
  const data = await bitrixCall('crm.deal.productrows.get', { id });
  const result = data.result ?? data ?? [];
  return Array.isArray(result) ? result : [];
}

async function fetchDealData(dealId) {
  const id = Number(dealId);
  if (!id || isNaN(id)) throw new Error('dealId inválido');

  const [dealRes, dealProductRows] = await Promise.all([
    bitrixCall('crm.deal.get', { id }),
    getDealProductRows(id),
  ]);

  const deal = dealRes?.result ?? dealRes;
  let company = null;
  let contact = null;

  if (deal?.COMPANY_ID) {
    try {
      const r = await bitrixCall('crm.company.get', { id: deal.COMPANY_ID });
      company = r?.result ?? r;
    } catch { company = null; }
  }

  if (deal?.CONTACT_ID) {
    try {
      const ids = Array.isArray(deal.CONTACT_ID) ? deal.CONTACT_ID : [deal.CONTACT_ID];
      if (ids[0]) {
        const r = await bitrixCall('crm.contact.get', { id: ids[0] });
        contact = r?.result ?? r;
      }
    } catch { contact = null; }
  }

  return { deal, company, contact, dealProductRows: Array.isArray(dealProductRows) ? dealProductRows : [] };
}

module.exports = { fetchDealData, getDealProductRows };
