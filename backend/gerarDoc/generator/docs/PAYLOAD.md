# Estrutura do Payload

O gerador recebe um JSON com todos os dados da proposta. O sistema externo envia esse payload e recebe de volta os caminhos dos arquivos (ou os arquivos em si).

## API HTTP (localhost + tunnel)

Para expor localmente e receber requisições do Bitrix24:

**Opção recomendada – Cloudflare Tunnel** (sem bloqueio de CORS):

```bash
# Terminal 1: subir o servidor
npm run server

# Terminal 2: expor com Cloudflare (gratuito, sem página de aviso)
cloudflared tunnel --url http://localhost:3000
```

Baixe o cloudflared em: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/

**Alternativa – ngrok** (pode bloquear preflight CORS no plano gratuito):

```bash
ngrok http 3000
```

**Endpoints:**

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/health` | Health check |
| POST | `/generate` | Gera proposta (body: JSON payload) |
| POST | `/generate/:dealId` | Gera a partir do Bitrix |

**Query params para `/generate`:**
- `?return=pdf` – Retorna o PDF como download
- `?return=docx` – Retorna o DOCX como download
- `?skipPdf=true` – Não converte para PDF (mais rápido)

**Exemplo com curl (após tunnel):**
```bash
# Retornar JSON com caminhos
curl -X POST https://SEU-URL.trycloudflare.com/generate \
  -H "Content-Type: application/json" \
  -d '{"companyName":"Teste","products":[],"services":[]}'

# Baixar PDF diretamente
curl -X POST "https://SEU-URL.trycloudflare.com/generate?return=pdf" \
  -H "Content-Type: application/json" \
  -d '{"companyName":"Teste","products":[],"services":[]}' \
  -o proposta.pdf

# Usar arquivo payload-teste.json (PowerShell)
curl.exe -X POST "http://localhost:3000/generate?return=docx" -H "Content-Type: application/json; charset=utf-8" -d "@payload-teste.json" -o proposta.docx
```

**Chamando do Bitrix24:**

Use a URL do Cloudflare Tunnel (ex: `https://xxx.trycloudflare.com`). O ngrok gratuito bloqueia o preflight CORS e costuma falhar com o Bitrix24.

## Payload de entrada

```json
{
  "proposalNumber": "PROP-2026-001",
  "companyName": "Empresa XPTO Ltda",
  "business": "Tecnologia",
  "companyContact": "João Silva",
  "responsible": "Maria Santos",
  "responsibleEmail": "maria@empresa.com",
  "responsiblePhone": "(11) 99999-9999",
  "responsibleExtension": "123",
  "engineerName": "Carlos Engenheiro",
  "engineerEmail": "carlos@empresa.com",
  "engineerPhone": "(11) 98888-8888",
  "engineerExtension": "456",
  "supervisorName": "Ana Supervisor",
  "supervisorEmail": "ana@empresa.com",
  "supervisorPhone": "(11) 97777-7777",
  "supervisorExtension": "789",
  "versioning": [
    {
      "versionDate": "2026-03-18",
      "version": "1.0",
      "versionChange": "Versão inicial"
    }
  ],
  "products": [
    {
      "sku": "HW-001",
      "partNumber": "PN-001",
      "description": "Firewall Fortinet 100F",
      "qty": 2,
      "unitPrice": 10000,
      "total": 20000,
      "billing": "À vista",
      "deliveryDeadline": "30 dias"
    }
  ],
  "services": [
    {
      "sku": "SRV-001",
      "partNumber": "PN-SRV-001",
      "description": "Implantação",
      "qty": 1,
      "unitPrice": 5000,
      "total": 5000,
      "billing": "30 dias",
      "deliveryDeadline": "15 dias"
    }
  ],
  "objective": "Modernização da infraestrutura de TI",
  "paymentMethod": "Boleto em 3 parcelas",
  "deliveryAddress": "Rua Exemplo, 123 - São Paulo/SP",
  "billingAddress": "Rua Faturamento, 456 - São Paulo/SP"
}
```

## Campos do payload

### Empresa / Cliente

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `companyName` | string | Sim | Nome da empresa |
| `companyDocument` | string | Não | CNPJ/CPF do cliente |
| `companyAddress` | string | Não | Endereço da empresa |
| `business` | string | Não | Negócio/ramo de atividade |
| `companyContact` | string | Não | Contato da empresa |
| `responsible` | string | Não | Responsável |
| `responsibleEmail` | string | Não | Email do responsável |
| `responsiblePhone` | string | Não | Telefone do responsável |
| `responsibleExtension` | string | Não | Ramal do responsável |

### Engenheiro responsável

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `engineerName` | string | Não | Nome do engenheiro responsável |
| `engineerEmail` | string | Não | Email do engenheiro |
| `engineerPhone` | string | Não | Telefone do engenheiro |
| `engineerExtension` | string | Não | Ramal do engenheiro |

### Supervisor responsável

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `supervisorName` | string | Não | Nome do supervisor responsável |
| `supervisorEmail` | string | Não | Email do supervisor |
| `supervisorPhone` | string | Não | Telefone do supervisor |
| `supervisorExtension` | string | Não | Ramal do supervisor |

### Versionamento

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `versioning` | array | Não | Lista de versões do documento |

**Item de versionamento:**

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `versionDate` | string | Sim | Data da versão |
| `version` | string | Sim | Número/identificador da versão |
| `versionChange` | string | Não | Descrição da alteração |
| `responsible` / `author` | string | Não | Autor da versão (fallback: `responsible` da raiz) |

### Produtos

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `products` | array | Sim | Lista de produtos (pode ser `[]`) |

**Item de produto:**

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `sku` | string | Sim | SKU do produto |
| `partNumber` | string | Não | Part Number do produto |
| `description` | string | Sim | Descrição do produto |
| `qty` | number | Sim | Quantidade |
| `unitPrice` | number | Sim | Valor unitário (numérico) |
| `total` | number | Não | Valor total (se omitido: qty × unitPrice) |
| `billing` | string | Não | Faturamento |
| `deliveryDeadline` | string | Não | Prazo de entrega |

### Serviços

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `services` | array | Sim | Lista de serviços (pode ser `[]`) |

**Item de serviço:** mesmos campos do item de produto (`sku`, `partNumber`, `description`, `qty`, `unitPrice`, `total`, `billing`, `deliveryDeadline`).

### Outros

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `proposalNumber` | string | Sim | Número da proposta |
| `objective` | string | Não | Objetivo da proposta |
| `paymentMethod` | string | Não | Forma de pagamento |
| `deliveryAddress` | string | Não | Endereço de entrega |
| `billingAddress` | string | Não | Endereço de faturamento |

**Nota:** O gerador formata `unitPrice` e `total` em R$ para o documento. Envie valores numéricos (ex: 10000 para R$ 10.000,00).

## Totais

Os totais `productsTotal`, `servicesTotal` e `grandTotal` são calculados automaticamente pelo gerador a partir dos itens.

## Variáveis disponíveis no template Word

Use estas tags no seu arquivo .docx:

### Empresa / Cliente

| Variável | Descrição |
|----------|-----------|
| `{companyName}` | Nome da empresa |
| `{companyDocument}` | CNPJ/CPF do cliente |
| `{companyAddress}` | Endereço da empresa |
| `{business}` | Negócio |
| `{companyContact}` | Contato da empresa |
| `{responsible}` | Responsável |
| `{responsibleEmail}` | Email do responsável |
| `{responsiblePhone}` | Telefone do responsável |
| `{responsibleExtension}` | Ramal do responsável |

### Engenheiro responsável

| Variável | Descrição |
|----------|-----------|
| `{engineerName}` | Engenheiro responsável |
| `{engineerEmail}` | Email do engenheiro |
| `{engineerPhone}` | Telefone do engenheiro |
| `{engineerExtension}` | Ramal do engenheiro |

### Supervisor responsável

| Variável | Descrição |
|----------|-----------|
| `{supervisorName}` | Supervisor responsável |
| `{supervisorEmail}` | Email do supervisor |
| `{supervisorPhone}` | Telefone do supervisor |
| `{supervisorExtension}` | Ramal do supervisor |

### Tabela de versionamento (loop)

```
{#versioning}
{versionDate} | {version} | {versionChange}
{/versioning}
```

| Variável | Descrição |
|----------|-----------|
| `{versionDate}` | Data da versão (formatada pt-BR) |
| `{version}` | Número da versão |
| `{versionChange}` | Alteração da versão |

### Tabela de produtos (loop)

```
{#products}
{index} | {sku} | {partNumber} | {description} | {qty} | {unitPrice} | {total} | {billing} | {deliveryDeadline}
{/products}
```

| Variável | Descrição |
|----------|-----------|
| `{index}` ou `{itemNumber}` | Número do item (1, 2, 3...) – gerado automaticamente |
| `{sku}` | SKU do produto |
| `{partNumber}` | Part Number do produto |
| `{description}` | Descrição do produto |
| `{qty}` | Quantidade |
| `{unitPrice}` | Valor unitário (R$ formatado) |
| `{total}` | Valor total (R$ formatado) |
| `{billing}` ou `{faturamento}` | Faturamento (por item, repetível no loop) |
| `{deliveryDeadline}` | Prazo de entrega |

### Tabela de serviços (loop)

```
{#services}
{index} | {sku} | {partNumber} | {description} | {qty} | {unitPrice} | {total} | {billing} | {deliveryDeadline}
{/services}
```

Mesmas variáveis da tabela de produtos (inclui `{index}`).

### Totais e outros

| Variável | Descrição |
|----------|-----------|
| `{proposalNumber}` | Número da proposta |
| `{productsTotal}` | Total de todos os produtos |
| `{servicesTotal}` | Total de todos os serviços |
| `{grandTotal}` | Total geral |
| `{objective}` | Objetivo da proposta |
| `{paymentMethod}` | Forma de pagamento |
| `{deliveryAddress}` | Endereço de entrega |
| `{billingAddress}` | Endereço de faturamento |

## Dica: `{index}` em branco

Se `{index}` aparecer vazio no documento, pode ser que o Word tenha fragmentado a tag ao editar o template. Tente:
1. Use `{itemNumber}` no lugar de `{index}` (mesmo valor)
2. Regenere o template: feche o .docx e execute `node scripts/create-template.js`
3. Ao editar no Word, digite `{index}` ou `{itemNumber}` de uma vez, sem parar no meio

## Compatibilidade com payload antigo

O campo `clientName` continua aceito como alias de `companyName`. O campo `companyDocument` (CNPJ) aceita os aliases `cnpj`, `companyCnpj` e `documento`. O campo `code` em produtos/serviços é aceito como alias de `sku`.

## Exemplo de uso via código

```javascript
import { generateProposal } from './src/index.js';

const payload = {
  proposalNumber: 'PROP-2026-001',
  companyName: 'Empresa XPTO',
  business: 'Tecnologia',
  responsible: 'Maria Santos',
  responsibleEmail: 'maria@empresa.com',
  engineerName: 'Carlos Engenheiro',
  objective: 'Modernização da infraestrutura',
  paymentMethod: 'Boleto em 3 parcelas',
  deliveryAddress: 'Rua Exemplo, 123 - São Paulo/SP',
  billingAddress: 'Rua Faturamento, 456 - São Paulo/SP',
  products: [
    { sku: 'HW-001', partNumber: 'PN-001', description: 'Firewall', qty: 2, unitPrice: 10000, deliveryDeadline: '30 dias' },
  ],
  services: [
    { sku: 'SRV-001', description: 'Implantação', qty: 1, unitPrice: 5000, deliveryDeadline: '15 dias' },
  ],
};

const result = await generateProposal({ templateData: payload });
```

## Resposta do gerador

```json
{
  "success": true,
  "docxPath": "C:\\...\\output\\proposta-PROP-2026-001-1234567890.docx",
  "pdfPath": "C:\\...\\output\\proposta-PROP-2026-001-1234567890.pdf",
  "fileName": "proposta-PROP-2026-001-1234567890.pdf"
}
```
