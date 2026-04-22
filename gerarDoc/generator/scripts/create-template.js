/**
 * Gera um template .docx mínimo para testes
 * Execute: node scripts/create-template.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PizZip from 'pizzip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const templateDir = path.join(__dirname, '..', 'templates');
const outputPath = path.join(templateDir, 'proposta-base.docx');
const outputRefPath = path.join(templateDir, 'proposta-base-referencia.docx');
const outputProdutosOnly = path.join(templateDir, 'proposta-produtos-only.docx');
const outputServicosOnly = path.join(templateDir, 'proposta-servicos-only.docx');
const outputMisto = path.join(templateDir, 'proposta-misto.docx');

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`;

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>PROPOSTA COMERCIAL Nº {proposalNumber}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>Cliente: {clientName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>CNPJ: {companyDocument}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Data: {date}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Vendedor: {sellerName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Validade: {validity}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>PRODUTOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tr><w:tc><w:p><w:r><w:t>Código</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Descrição</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Qtd</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Preço Unit.</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>{#products}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{code}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>{/products}</w:t></w:r></w:p></w:tc><w:tc/><w:tc/><w:tc/><w:tc/></w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Subtotal produtos: {productsTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>SERVIÇOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tr><w:tc><w:p><w:r><w:t>Código</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Descrição</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Qtd</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Preço Unit.</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>{#services}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{code}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>{/services}</w:t></w:r></w:p></w:tc><w:tc/><w:tc/><w:tc/><w:tc/></w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Subtotal serviços: {servicesTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>TOTAL GERAL: {grandTotal}</w:t></w:r></w:p>
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

// Docxtemplater expects the loop tags to be in separate runs - the table structure needs correct XML
// The above might not work correctly for loops. Let me simplify - the docx structure for table loops
// in docxtemplater is specific. I'll create a simpler document that works for basic variables and
// document the table structure in the README. For the table loop, the user may need to create manually.

// Docxtemplater: {#tag} e {/tag} devem estar em células separadas, na mesma linha
const documentXmlSimple = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>PROPOSTA COMERCIAL Nº </w:t></w:r><w:r><w:t>{proposalNumber}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>Cliente: </w:t></w:r><w:r><w:t>{clientName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>CNPJ: </w:t></w:r><w:r><w:t>{companyDocument}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Endereço: </w:t></w:r><w:r><w:t>{companyAddress}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Data: </w:t></w:r><w:r><w:t>{date}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Vendedor: </w:t></w:r><w:r><w:t>{sellerName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Validade: </w:t></w:r><w:r><w:t>{validity}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>PRODUTOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Nº</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Código</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Descrição</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Qtd</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Preço Unit.</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Faturamento</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#products}{$index + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{code}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{billing}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/products}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Subtotal produtos: </w:t></w:r><w:r><w:t>{productsTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>SERVIÇOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Nº</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Código</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Descrição</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Qtd</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Preço Unit.</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Faturamento</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#services}{$index + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{code}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{billing}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/services}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Subtotal serviços: </w:t></w:r><w:r><w:t>{servicesTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>Endereço entrega: </w:t></w:r><w:r><w:t>{deliveryAddress}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Endereço faturamento: </w:t></w:r><w:r><w:t>{billingAddress}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>TOTAL GERAL: </w:t></w:r><w:r><w:t>{grandTotal}</w:t></w:r></w:p>
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

// Bloco comum: cabeçalho
const headerBlock = `
    <w:p><w:r><w:t>PROPOSTA COMERCIAL Nº </w:t></w:r><w:r><w:t>{proposalNumber}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Cliente: </w:t></w:r><w:r><w:t>{companyName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>CNPJ: </w:t></w:r><w:r><w:t>{companyDocument}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Endereço: </w:t></w:r><w:r><w:t>{companyAddress}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Data: </w:t></w:r><w:r><w:t>{date}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Vendedor: </w:t></w:r><w:r><w:t>{sellerName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Validade: </w:t></w:r><w:r><w:t>{validity}</w:t></w:r></w:p>
    <w:p/><w:p/>`;

// Tabela de versionamento
const versioningTableBlock = `
    <w:p><w:r><w:t>VERSIONAMENTO</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1500" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Data</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Versão</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Alteração</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="1500" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#versioning}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1500" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{versionDate}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{version}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{versionChange}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/versioning}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p/><w:p/>`;

// Tabela de produtos
const productsTableBlock = `
    <w:p><w:r><w:t>PRODUTOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Nº</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Código</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Descrição</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Qtd</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Preço Unit.</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Faturamento</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#products}{$index + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{code}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{billing}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/products}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Subtotal produtos: </w:t></w:r><w:r><w:t>{productsTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>`;

// Tabela de serviços
const servicesTableBlock = `
    <w:p><w:r><w:t>SERVIÇOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Nº</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Código</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Descrição</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Qtd</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Preço Unit.</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Faturamento</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#services}{$index + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{code}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{billing}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/services}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Subtotal serviços: </w:t></w:r><w:r><w:t>{servicesTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>`;

// Rodapé comum
const footerBlock = `
    <w:p><w:r><w:t>Endereço entrega: </w:t></w:r><w:r><w:t>{deliveryAddress}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Endereço faturamento: </w:t></w:r><w:r><w:t>{billingAddress}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>TOTAL GERAL: </w:t></w:r><w:r><w:t>{grandTotal}</w:t></w:r></w:p>
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>`;

// Template apenas produtos
const documentXmlProdutosOnly = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${headerBlock}${versioningTableBlock}${productsTableBlock}${footerBlock}
  </w:body>
</w:document>`;

// Template apenas serviços
const documentXmlServicosOnly = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${headerBlock}${versioningTableBlock}${servicesTableBlock}${footerBlock}
  </w:body>
</w:document>`;

// Template misto (produtos + serviços)
const documentXmlMisto = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${headerBlock}${versioningTableBlock}${productsTableBlock}${servicesTableBlock}${footerBlock}
  </w:body>
</w:document>`;

// Template de referência: Produtos e Serviços com todas as colunas, estruturas separadas
const documentXmlRef = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>PROPOSTA COMERCIAL Nº </w:t></w:r><w:r><w:t>{proposalNumber}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Cliente: </w:t></w:r><w:r><w:t>{companyName}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Endereço: </w:t></w:r><w:r><w:t>{companyAddress}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>PRODUTOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Nº</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>SKU</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>PART NUMBER</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>DESCRIÇÃO</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="600" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>QTD</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>UN (R$)</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>TOTAL (R$)</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>FATURAMENTO</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>PRAZO ENT</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#products}{$index + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{sku}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{partNumber}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="600" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{billing}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{deliveryDeadline}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/products}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>VALOR TOTAL PRODUTOS: </w:t></w:r><w:r><w:t>{productsTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>SERVIÇOS</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Nº</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>SKU</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>PART NUMBER</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>DESCRIÇÃO</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="600" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>QTD</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>UN (R$)</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>TOTAL (R$)</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>FATURAMENTO</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>PRAZO ENT</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p/></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{#services}{$index + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{sku}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{partNumber}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{description}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="600" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{qty}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{unitPrice}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{total}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{billing}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{deliveryDeadline}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="200" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>{/services}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>VALOR TOTAL SERVIÇOS: </w:t></w:r><w:r><w:t>{servicesTotal}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>Endereço entrega: </w:t></w:r><w:r><w:t>{deliveryAddress}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Endereço faturamento: </w:t></w:r><w:r><w:t>{billingAddress}</w:t></w:r></w:p>
    <w:p/><w:p/>
    <w:p><w:r><w:t>TOTAL GERAL: </w:t></w:r><w:r><w:t>{grandTotal}</w:t></w:r></w:p>
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

const zip = new PizZip();
zip.file('[Content_Types].xml', contentTypes);
zip.file('_rels/.rels', rels);
zip.file('word/_rels/document.xml.rels', docRels);
zip.file('word/document.xml', documentXmlSimple);

const buf = zip.generate({
  type: 'nodebuffer',
  compression: 'DEFLATE',
});

const zipRef = new PizZip();
zipRef.file('[Content_Types].xml', contentTypes);
zipRef.file('_rels/.rels', rels);
zipRef.file('word/_rels/document.xml.rels', docRels);
zipRef.file('word/document.xml', documentXmlRef);

const bufRef = zipRef.generate({
  type: 'nodebuffer',
  compression: 'DEFLATE',
});

if (!fs.existsSync(templateDir)) {
  fs.mkdirSync(templateDir, { recursive: true });
}

try {
  fs.writeFileSync(outputPath, buf);
  console.log('Template criado:', outputPath);
} catch (e) {
  if (e.code === 'EBUSY') console.log('(proposta-base.docx está aberto, pulando)');
  else throw e;
}
fs.writeFileSync(outputRefPath, bufRef);
console.log('Template de referência (2 tabelas completas):', outputRefPath);

// proposta-base01.docx = cópia do template de referência (com endereços)
const outputPath01 = path.join(templateDir, 'proposta-base01.docx');
try {
  fs.writeFileSync(outputPath01, bufRef);
  console.log('Template proposta-base01:', outputPath01);
} catch (e) {
  if (e.code === 'EBUSY') console.log('(proposta-base01.docx está aberto, pulando)');
}

// --- Templates por tipo de payload ---
function writeDocxTemplate(xmlContent, outPath) {
  const z = new PizZip();
  z.file('[Content_Types].xml', contentTypes);
  z.file('_rels/.rels', rels);
  z.file('word/_rels/document.xml.rels', docRels);
  z.file('word/document.xml', xmlContent);
  const b = z.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  try {
    fs.writeFileSync(outPath, b);
    console.log('Template criado:', outPath);
  } catch (e) {
    if (e.code === 'EBUSY') console.log(`(${path.basename(outPath)} está aberto, pulando)`);
  }
}

writeDocxTemplate(documentXmlProdutosOnly, outputProdutosOnly);
writeDocxTemplate(documentXmlServicosOnly, outputServicosOnly);
writeDocxTemplate(documentXmlMisto, outputMisto);
