import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { config } from './config.js';

/**
 * Converte arquivo .docx em PDF usando LibreOffice headless
 */
export function convertDocxToPdf(docxPath) {
  if (!fs.existsSync(docxPath)) {
    throw new Error(`Arquivo não encontrado: ${docxPath}`);
  }

  const libreOfficePath = config.libreOffice.path;
  if (!fs.existsSync(libreOfficePath)) {
    throw new Error(
      `LibreOffice não encontrado em: ${libreOfficePath}. Instale o LibreOffice ou defina LIBREOFFICE_PATH no .env`
    );
  }

  const docxDir = path.dirname(docxPath);
  const docxName = path.basename(docxPath);

  return new Promise((resolve, reject) => {
    const args = [
      '--headless',
      '--convert-to',
      'pdf',
      '--outdir',
      docxDir,
      docxPath,
    ];

    const proc = spawn(libreOfficePath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    proc.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    proc.on('close', (code) => {
      const pdfName = docxName.replace(/\.docx$/i, '.pdf');
      const pdfPath = path.join(docxDir, pdfName);

      if (code !== 0) {
        reject(new Error(`LibreOffice falhou (código ${code}): ${stderr || 'sem mensagem'}`));
        return;
      }

      if (!fs.existsSync(pdfPath)) {
        reject(new Error(`PDF não foi gerado: ${pdfPath}`));
        return;
      }

      resolve(pdfPath);
    });

    proc.on('error', (err) => {
      reject(new Error(`Erro ao executar LibreOffice: ${err.message}`));
    });
  });
}
