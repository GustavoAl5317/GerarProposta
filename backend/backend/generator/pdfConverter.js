'use strict';

/**
 * Converte DOCX → PDF com a melhor fidelidade disponível no ambiente.
 *
 * Ordem de tentativa:
 *   - Linux: 1) LibreOffice headless (soffice) 2) mammoth+Chrome, salvo PDF_STRICT_LIBREOFFICE=1 (aí sem fallback).
 *   - Windows: 1) Microsoft Word (COM) 2) LibreOffice 3) mammoth+Chrome.
 *   - mammoth+Chrome é último recurso (fidelidade baixa).
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { config } = require('./config');

// ─── Estratégia 1: Microsoft Word COM ───────────────────────────────────────

const WORD_PATHS = [
  process.env.WINWORD_PATH,
  'C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
  'C:\\Program Files\\Microsoft Office\\root\\Office15\\WINWORD.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
  'C:\\Program Files\\Microsoft Office\\Office16\\WINWORD.EXE',
  'C:\\Program Files\\Microsoft Office\\Office15\\WINWORD.EXE',
].filter(Boolean);

function getWordPath() {
  return WORD_PATHS.find((p) => fs.existsSync(p)) || null;
}

function convertWithWord(docxPath) {
  const wordPath = getWordPath();
  if (!wordPath) return null;

  const pdfPath = docxPath.replace(/\.docx$/i, '.pdf');

  // PowerShell chama Word COM: abre o .docx e salva como PDF (wdFormatPDF = 17)
  const ps = `
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open([ref]"${docxPath.replace(/\\/g, '\\\\')}",
    [ref]$false, [ref]$true)
  $doc.SaveAs2([ref]"${pdfPath.replace(/\\/g, '\\\\')}",
    [ref][Microsoft.Office.Interop.Word.WdSaveFormat]::wdFormatPDF)
  $doc.Close([ref]$false)
  Write-Output "OK"
} finally {
  $word.Quit()
  [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word)
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}
`.trim();

  const result = spawnSync('powershell.exe', [
    '-NonInteractive', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps,
  ], { encoding: 'utf8', timeout: 60000 });

  if (result.status !== 0 || result.error) {
    const msg = (result.stderr || '') + (result.error ? result.error.message : '');
    throw new Error(`Word COM falhou: ${msg.trim() || 'código ' + result.status}`);
  }

  if (!fs.existsSync(pdfPath)) {
    throw new Error('Word COM não gerou o PDF esperado: ' + pdfPath);
  }

  return pdfPath;
}

// ─── Estratégia 2: LibreOffice headless (Linux / servidor sem Word) ─────────

const SOFFICE_CANDIDATES = [
  process.env.SOFFICE_PATH,
  process.env.LIBREOFFICE_PATH,
  '/usr/bin/libreoffice',
  '/usr/bin/soffice',
  '/snap/bin/libreoffice',
  '/usr/local/bin/soffice',
  'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
  'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
].filter(Boolean);

function getSofficePath() {
  return SOFFICE_CANDIDATES.find((p) => fs.existsSync(p)) || null;
}

/**
 * Converte com o filtro de exportação PDF do Writer (sem interface gráfica).
 */
function convertWithLibreOffice(docxPath) {
  const soffice = getSofficePath();
  if (!soffice) return null;

  const absDocx = path.resolve(docxPath);
  const outDir = path.dirname(absDocx);
  const baseName = path.basename(absDocx, path.extname(absDocx));
  const expectedPdf = path.join(outDir, `${baseName}.pdf`);

  if (fs.existsSync(expectedPdf)) {
    try {
      fs.unlinkSync(expectedPdf);
    } catch (e) {
      /* ignore */
    }
  }

  const result = spawnSync(
    soffice,
    ['--headless', '--convert-to', 'pdf', '--outdir', outDir, absDocx],
    { encoding: 'utf8', timeout: 120000, env: process.env }
  );

  if (result.status !== 0) {
    const msg = (result.stderr || '') + (result.stdout || '');
    throw new Error(`LibreOffice falhou: ${msg.trim() || 'código ' + result.status}`);
  }

  if (!fs.existsSync(expectedPdf)) {
    throw new Error(`LibreOffice não criou o PDF esperado: ${expectedPdf}`);
  }

  return expectedPdf;
}

// ─── Estratégia 3: mammoth + puppeteer-core (último recurso) ────────────────

async function convertWithPuppeteer(docxPath) {
  const mammoth = require('mammoth');
  const puppeteer = require('puppeteer-core');

  const browserPath = config.browser.executablePath;
  if (!browserPath || !fs.existsSync(browserPath)) {
    throw new Error(
      'Chrome/Edge não encontrado. Defina BROWSER_PATH no .env.\n' +
        'Exemplos:\n' +
        '  C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe\n' +
        '  C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    );
  }

  const { value: html } = await mammoth.convertToHtml({ path: docxPath });

  const styledHtml = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.4;
         color: #000; margin: 0; padding: 20mm 20mm 20mm 25mm; }
  h1,h2,h3 { font-weight: bold; margin: 0.5em 0; }
  table { width: 100%; border-collapse: collapse; margin: 0.5em 0; }
  th,td { border: 1px solid #ccc; padding: 4px 8px; font-size: 10pt; }
  th { background: #f0f0f0; font-weight: bold; }
  p { margin: 0.3em 0; }
  @page { size: A4; margin: 20mm 20mm 20mm 25mm; }
</style></head><body>${html}</body></html>`;

  const browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(styledHtml, { waitUntil: 'networkidle0' });
    const pdfPath = docxPath.replace(/\.docx$/i, '.pdf');
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '25mm' },
    });
    return pdfPath;
  } finally {
    await browser.close();
  }
}

// ─── Exportado ───────────────────────────────────────────────────────────────

function isStrictLibreOfficeEnv() {
  const v = String(process.env.PDF_STRICT_LIBREOFFICE || '').toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

async function convertDocxToPdf(docxPath) {
  if (!fs.existsSync(docxPath)) throw new Error(`Arquivo não encontrado: ${docxPath}`);

  const isLinux = process.platform === 'linux';

  // ── Linux: PDF = LibreOffice (soffice --headless). Não existe Word COM aqui. ──
  if (isLinux) {
    const sofficeBin = getSofficePath();
    if (sofficeBin) {
      try {
        console.log(
          '[pdfConverter] Linux: a gerar PDF com LibreOffice headless (' + path.basename(sofficeBin) + ')…'
        );
        const pdfPath = convertWithLibreOffice(docxPath);
        console.log('[pdfConverter] PDF gerado (LibreOffice):', path.basename(pdfPath));
        return pdfPath;
      } catch (loErr) {
        if (isStrictLibreOfficeEnv()) {
          throw new Error(
            'Linux: LibreOffice é obrigatório (PDF_STRICT_LIBREOFFICE) mas falhou: ' + loErr.message
          );
        }
        console.warn('[pdfConverter] Linux: LibreOffice falhou, a tentar HTML+Chrome:', loErr.message);
      }
    } else {
      console.warn(
        '[pdfConverter] Linux: não foi encontrado soffice/libreoffice. ' +
          'Instale, por exemplo: sudo apt install libreoffice-writer. ' +
          'Ou defina SOFFICE_PATH. Sem LibreOffice, o PDF usa o fallback HTML+Chrome (pior fidelidade).'
      );
      if (isStrictLibreOfficeEnv()) {
        throw new Error(
          'Linux: PDF_STRICT_LIBREOFFICE=1 exige LibreOffice. Instale-o ou defina SOFFICE_PATH.'
        );
      }
    }
  } else {
    // Windows (e raros ambientes com Word): Word → LibreOffice
    if (getWordPath()) {
      try {
        console.log('[pdfConverter] Usando Microsoft Word (fidelidade máxima)…');
        const pdfPath = convertWithWord(docxPath);
        console.log('[pdfConverter] PDF gerado via Word:', path.basename(pdfPath));
        return pdfPath;
      } catch (wordErr) {
        console.warn('[pdfConverter] Word falhou, a tentar LibreOffice / fallback:', wordErr.message);
      }
    }

    if (getSofficePath()) {
      try {
        console.log('[pdfConverter] A gerar PDF com LibreOffice headless…');
        const pdfPath = convertWithLibreOffice(docxPath);
        console.log('[pdfConverter] PDF gerado (LibreOffice):', path.basename(pdfPath));
        return pdfPath;
      } catch (loErr) {
        console.warn('[pdfConverter] LibreOffice falhou, a tentar fallback HTML+Chrome:', loErr.message);
      }
    }
  }

  // Último recurso: HTML intermédio (no Linux, só se não houver LO ou tiver falhado, salvo estrito)
  console.log('[pdfConverter] A usar mammoth + Chrome (fidelidade limitada, último recurso)…');
  const pdfPath = await convertWithPuppeteer(docxPath);
  console.log('[pdfConverter] PDF gerado via Chrome:', path.basename(pdfPath));
  return pdfPath;
}

module.exports = { convertDocxToPdf, getWordPath, getSofficePath };
