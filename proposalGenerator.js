/**
 * proposalGenerator.js - Backend
 * Gera DOCX a partir de templates Word com tabelas dinâmicas.
 *
 * ESTRATÉGIA: Docxtemplater FREE Table Loop
 * - Tabela Word REAL (não texto)
 * - Template contém a estrutura da tabela com loop {#products}{sku}...{/products}
 * - Sem marcadores [[TABELA_*]] - a tabela está no template
 * - Sem módulos pagos - usa apenas docxtemplater open-source
 *
 * Ref: https://docxtemplater.com/docs/tag-types/#creating-multiple-table-rows
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import https from "https";
import http from "http";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    lib.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchUrl(res.headers.location).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    }).on("error", reject);
  });
}

/**
 * Gera o DOCX a partir do payload.
 * Usa docxtemplater com Table Loop - tabela real no template, loop expande as linhas.
 * Template pode vir de: arquivo local, URL ou base64 no payload.
 *
 * @param {Object} payload - { scenario, values, productsTable, servicesTable, templateFiles, templateUrls, templateBase64 }
 * @returns {Promise<Buffer>}
 */
export async function generateProposalDocx(payload) {
  const Docx = await import("docxtemplater");
  const Piz = await import("pizzip");
  const Docxtemplater = Docx.default || Docx;
  const PizZip = Piz.default || Piz;

  const { scenario, values = {}, productsTable, servicesTable, templateFiles, templateUrls, templateBase64 } = payload;

  let content;

  // 1) Template em base64 (enviado pelo frontend - ex: baixado do Bitrix)
  if (templateBase64 && typeof templateBase64 === "string") {
    content = Buffer.from(templateBase64, "base64");
  }
  // 2) Template via URL
  else if (templateUrls && typeof templateUrls === "object") {
    const url = templateUrls[scenario] || templateUrls.produtos;
    if (!url || typeof url !== "string") {
      throw new Error("templateUrls não contém URL para cenário: " + scenario);
    }
    const buf = await fetchUrl(url);
    content = buf;
  }
  // 3) Arquivo local
  else {
    const templatesDir = path.join(__dirname, "templates");
    const defaultMap = {
      produtos: "template-produtos.docx",
      servicos: "template-servicos.docx",
      misto: "template-misto.docx",
    };
    const templateMap = (templateFiles && typeof templateFiles === "object")
      ? { ...defaultMap, ...templateFiles }
      : defaultMap;

    const templateName = templateMap[scenario] || templateMap.produtos;
    const templatePath = path.join(templatesDir, templateName);

    if (!fs.existsSync(templatePath)) {
      throw new Error(
        `Template não encontrado: ${templateName}. Use templateUrls no config ou execute: node scripts/createMinimalTemplates.js`
      );
    }

    content = fs.readFileSync(templatePath, "binary");
  }

  const contentBuffer = Buffer.isBuffer(content) ? content : Buffer.from(content, "binary");
  const zip = new PizZip(contentBuffer);

  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => "",
  });

  function sanitizeRow(row) {
    return {
      sku: (row.sku != null ? String(row.sku) : "") || "",
      partnumber: (row.partnumber != null ? String(row.partnumber) : "") || "",
      description: (row.description != null ? String(row.description) : "") || "",
      quantity: (row.quantity != null ? Number(row.quantity) : 1) || 1,
      unitPriceFormatted: (row.unitPriceFormatted != null ? String(row.unitPriceFormatted) : "") || "",
      totalFormatted: (row.totalFormatted != null ? String(row.totalFormatted) : "") || "",
      billing: (row.billing != null ? String(row.billing) : "") || "",
      deadline: (row.deadline != null ? String(row.deadline) : "") || "",
    };
  }

  const productsRows = (productsTable?.rows || []).map(sanitizeRow);
  const servicesRows = (servicesTable?.rows || []).map(sanitizeRow);
  const productTotalFormatted =
    (productsTable?.productTotalFormatted != null ? String(productsTable.productTotalFormatted) : "") || "R$ 0,00";
  const serviceTotalFormatted =
    (servicesTable?.serviceTotalFormatted != null ? String(servicesTable.serviceTotalFormatted) : "") || "R$ 0,00";

  const data = {
    ...values,
    products: productsRows,
    services: servicesRows,
    hasProducts: productsRows.length > 0,
    hasServices: servicesRows.length > 0,
    productTotalFormatted,
    serviceTotalFormatted,
  };

  doc.render(data);

  const buf = doc.getZip().generate({
    type: "nodebuffer",
    compression: "DEFLATE",
  });

  return buf;
}
