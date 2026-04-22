'use strict';

const { config } = require('./config');

// TODO: implementar upload via Bitrix REST API (crm.deal.update ou disk.storage.uploadfile)
async function uploadFileToDeal({ dealId, filePath }) {
  if (!config.bitrix.webhookUrl) throw new Error('BITRIX_WEBHOOK_URL não configurado');
  throw new Error('Upload no Bitrix não implementado — implemente conforme sua necessidade.');
}

module.exports = { uploadFileToDeal };
