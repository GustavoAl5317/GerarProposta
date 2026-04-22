/**
 * Testa os 3 templates (produtos-only, servicos-only, misto)
 * Execute: node scripts/test-templates.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateProposal } from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');

const payloads = {
  produtos: JSON.parse(fs.readFileSync(path.join(rootDir, 'payload-produtos-only.json'), 'utf8')),
  servicos: JSON.parse(fs.readFileSync(path.join(rootDir, 'payload-servicos-only.json'), 'utf8')),
  misto: JSON.parse(fs.readFileSync(path.join(rootDir, 'payload-teste.json'), 'utf8')),
};

async function run() {
  console.log('Testando templates...\n');

  for (const [nome, payload] of Object.entries(payloads)) {
    process.stdout.write(`${nome}: `);
    const result = await generateProposal({ templateData: payload, skipPdf: true });
    if (result.success) {
      console.log('OK ->', result.docxPath);
    } else {
      console.log('ERRO:', result.error);
    }
  }
}

run().catch(console.error);
