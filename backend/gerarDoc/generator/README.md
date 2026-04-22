# Gerador de Propostas Comerciais

Backend-only em Node.js que gera propostas comerciais em PDF a partir de um template Word (.docx), integrando com Bitrix24 via REST API.

## Requisitos

- Node.js 18+
- LibreOffice (para conversão DOCX → PDF)
- Conta Bitrix24 com webhook configurado

## Instalação

```bash
cd generator
npm install
```

## Configuração

1. Copie o arquivo de exemplo:

```bash
copy .env.example .env
```

2. Edite o `.env` e configure:

```
BITRIX_WEBHOOK_URL=https://seu-portal.bitrix24.com.br/rest/1/SEU-WEBHOOK/
```

3. (Opcional) Ajuste templates, caminhos e LibreOffice:

```
# Templates (seleção automática conforme payload)
TEMPLATE_PRODUTOS=./templates/proposta-produtos-only.docx
TEMPLATE_SERVICOS=./templates/proposta-servicos-only.docx
TEMPLATE_MISTO=./templates/proposta-misto.docx

OUTPUT_PATH=./output
TMP_PATH=./tmp
LIBREOFFICE_PATH=C:\Program Files\LibreOffice\program\soffice.exe
```

## Criar o template

Execute o script para gerar um template base:

```bash
npm run create-template
```

Isso cria `templates/proposta-base.docx` com as variáveis e tabelas necessárias. Você pode editar o arquivo no Word para personalizar o layout.

Ou crie manualmente seguindo `templates/ESTRUTURA-DO-TEMPLATE.md`.

## Uso

### Via payload (sistema externo)

O gerador aceita um payload JSON com todos os dados. O sistema externo envia o payload e recebe os caminhos dos arquivos gerados:

```javascript
import { generateProposal } from './generator/src/index.js';

const result = await generateProposal({
  templateData: {
    proposalNumber: 'PROP-2026-001',
    clientName: 'Empresa XPTO',
    companyDocument: '12.345.678/0001-99',
    date: '2026-03-18',
    sellerName: 'Gustavo',
    validity: '15 dias',
    products: [
      { code: 'HW-001', description: 'Firewall', qty: 2, unitPrice: 10000 },
    ],
    services: [
      { code: 'SRV-001', description: 'Implantação', qty: 1, unitPrice: 5000 },
    ],
  },
});
```

**Estrutura completa do payload e variáveis do template:** `docs/PAYLOAD.md`

### Via linha de comando

**Com dados do Bitrix (dealId):**

```bash
node src/index.js 123
```

**Com dados mockados (sem Bitrix):**

```bash
node src/index.js --mock
```

**Sem conversão PDF** (útil se LibreOffice não estiver instalado):

```bash
node src/index.js --mock --no-pdf
```

### Via código (integração)

```javascript
import { generateProposal } from './src/index.js';

// Com ID do negócio Bitrix
const result = await generateProposal({ dealId: 123 });

// Com dados mockados/customizados
const result = await generateProposal({
  templateData: {
    proposalNumber: 'PROP-2026-001',
    clientName: 'Empresa XPTO',
    companyDocument: '12.345.678/0001-99',
    date: '18/03/2026',
    sellerName: 'Gustavo',
    validity: '15 dias',
    products: [
      { code: 'HW-001', description: 'Firewall', qty: 2, unitPrice: 'R$ 10.000,00', total: 'R$ 20.000,00' },
    ],
    services: [
      { code: 'SRV-001', description: 'Implantação', qty: 1, unitPrice: 'R$ 5.000,00', total: 'R$ 5.000,00' },
    ],
    productsTotal: 'R$ 20.000,00',
    servicesTotal: 'R$ 5.000,00',
    grandTotal: 'R$ 25.000,00',
  },
});

// Sem conversão PDF
const result = await generateProposal({ dealId: 123, skipPdf: true });
```

### Saída esperada

```json
{
  "success": true,
  "docxPath": "C:\\...\\output\\proposta-PROP-2026-001-1234567890.docx",
  "pdfPath": "C:\\...\\output\\proposta-PROP-2026-001-1234567890.pdf",
  "fileName": "proposta-PROP-2026-001-1234567890.pdf"
}
```

Em caso de erro:

```json
{
  "success": false,
  "error": "Mensagem do erro"
}
```

## Estrutura do projeto

```
generator/
  src/
    index.js       # Orquestração principal
    bitrix.js      # fetchDealData, getDealProductRows (crm.deal.productrows.get)
    mapper.js      # Normalização, classificação produto/serviço, mapeamento → template
    docxGenerator.js
    pdfConverter.js
    config.js
    utils.js
  templates/
    proposta-base.docx
  output/          # Arquivos gerados
  tmp/
  scripts/
    create-template.js
```

## Produtos e serviços (Bitrix)

Os itens do documento vêm do **negócio no Bitrix**, via `crm.deal.productrows.get`. Ao passar um `dealId`, o gerador busca:

1. Dados do negócio (deal)
2. Empresa (company)
3. Contato (contact)
4. **Product rows do negócio** (itens vinculados ao deal)

A **classificação produto vs serviço** é feita no backend (`mapper.js`), não no template. Alguns portais usam tudo como product rows; a função `isService()` identifica quais linhas são serviços.

## Mapeamento Bitrix

O arquivo `src/mapper.js` centraliza o mapeamento. Ajuste conforme seu portal:

- `BITRIX_FIELDS` – mapeamento de campos (deal, company, contact)
- `CLASSIFICATION` – regras para distinguir produto vs serviço:
  - **`partNumberTypeField`** – campo "tipo do part number" do Bitrix (ex.: UF_CRM_XXX). Ajuste para o código real do seu portal.
  - **`servicePartNumberTypeValues`** – valores desse campo que indicam serviço (ex.: "serviço", "service", "srv")
  - `byTypeId` – TYPE_ID 2 = serviço
  - `serviceProductIds` – IDs de produto que são serviços
  - `serviceSectionIds` – IDs de seção/categoria
  - `serviceKeywords` – palavras no nome (fallback; ex.: "srv" pega itens como SRV00001)
  - `serviceNamePattern` – regex no nome
  - `customTypeField` – campo customizado alternativo (UF_CRM_XXX)

Para descobrir o nome exato do campo "tipo do part number": use a API `crm.item.productrow.fields` ou inspecione a resposta de `crm.deal.productrows.get` no seu portal.

## Variáveis do template

| Variável        | Descrição          |
|-----------------|--------------------|
| proposalNumber | Número da proposta |
| clientName      | Nome do cliente    |
| companyDocument | CNPJ/CPF           |
| date            | Data               |
| sellerName      | Vendedor           |
| validity        | Validade           |
| products        | Array de produtos  |
| services        | Array de serviços  |
| productsTotal   | Subtotal produtos  |
| servicesTotal   | Subtotal serviços  |
| grandTotal      | Total geral        |

Cada item de `products` e `services`: `code`, `description`, `qty`, `unitPrice`, `total`.

## Deploy global (produção)

### Docker (recomendado)

O Dockerfile inclui LibreOffice. Funciona em qualquer servidor (AWS, Azure, GCP, K8s, etc.):

```bash
docker build -t proposal-generator .
docker run --env-file .env -v $(pwd)/output:/app/output proposal-generator 8401
```

- `--env-file .env` – variáveis de ambiente (BITRIX_WEBHOOK_URL, etc.)
- `-v $(pwd)/output:/app/output` – monta a pasta output (no Windows PowerShell use `-v ${PWD}/output:/app/output`)

### Sem LibreOffice

Se o LibreOffice não estiver instalado, o gerador ainda retorna o **DOCX** com sucesso. O `pdfPath` fica `undefined`. Use `--no-pdf` para pular a tentativa de conversão.

## LibreOffice (local)

No Windows: instale o LibreOffice. O caminho padrão é `C:\Program Files\LibreOffice\program\soffice.exe`.

No Linux: `sudo apt install libreoffice` (Ubuntu/Debian).

## Próximos passos (opcional)

- Upload/anexo do PDF no Bitrix via API
- Webhook para disparar geração automaticamente
