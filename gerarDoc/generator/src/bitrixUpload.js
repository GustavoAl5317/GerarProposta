/**
 * Upload/anexo de arquivos no Bitrix (opcional - implementar conforme necessidade)
 *
 * Exemplo de uso futuro:
 *   await uploadFileToDeal({ dealId: 123, filePath: '/path/to/proposta.pdf' })
 *
 * API Bitrix: crm.deal.update com campo de anexo, ou disk.storage.uploadfile
 */

import { config } from './config.js';

/**
 * Placeholder para upload de arquivo no negócio Bitrix
 * Implementar usando crm.deal.update ou disk.storage.uploadfile conforme documentação Bitrix
 */
export async function uploadFileToDeal({ dealId, filePath }) {
  if (!config.bitrix.webhookUrl) {
    throw new Error('BITRIX_WEBHOOK_URL não configurado');
  }
  // TODO: implementar upload via Bitrix REST API
  throw new Error('Upload no Bitrix não implementado - implemente conforme sua necessidade');
}
