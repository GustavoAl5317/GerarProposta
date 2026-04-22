# Análise dos Payloads de Exemplo e Fluxo de Geração

## 1. Estrutura dos arquivos de exemplo

Existem 3 cenários na pasta `exemplo/payload/`:

| Arquivo | Cenário | products | services |
|---------|---------|----------|----------|
| payload-products.json | Só produtos | ✓ | — |
| payloaf-servces.json | Só serviços | — | ✓ |
| payload-misto.json | Produtos + Serviços | ✓ | ✓ |

> **Nota:** O arquivo `payloaf-servces.json` tem typo no nome (payloaf → payload).

---

## 2. Schema do payload esperado (formato exemplo)

```json
{
  "proposalNumber": "PROP-2026-001",
  "companyName": "Nome da empresa",
  "companyDocument": "12.345.678/0001-99",
  "companyAddress": "Endereço completo",
  "business": "Tipo de negócio",
  "companyContact": "Nome do contato",
  "responsible": "Nome do responsável",
  "responsibleEmail": "email@...",
  "responsiblePhone": "(11) 99999-9999",
  "responsibleExtension": "123",
  "engineerName": "Nome do engenheiro",
  "engineerEmail": "email@...",
  "engineerPhone": "(11) 98888-8888",
  "engineerExtension": "456",
  "supervisorName": "Nome do supervisor",
  "supervisorEmail": "email@...",
  "supervisorPhone": "(11) 97777-7777",
  "supervisorExtension": "789",
  "versioning": [
    { "versionDate": "2026-03-18", "version": "1.0", "versionChange": "Descrição" }
  ],
  "products": [
    { "sku", "partNumber", "description", "qty", "unitPrice", "billing?", "deliveryDeadline?" }
  ],
  "services": [
    { "sku", "partNumber", "description", "qty", "unitPrice", "billing?", "deliveryDeadline?" }
  ],
  "objective": "Objetivo da proposta",
  "paymentMethod": "Forma de pagamento",
  "deliveryAddress": "Endereço de entrega",
  "billingAddress": "Endereço de faturamento"
}
```

---

## 3. Mapeamento: App atual → Payload exemplo

| Campo payload | Fonte no app | Observação |
|--------------|--------------|------------|
| **proposalNumber** | `QUOTE_ID` ou gerar "PROP-{ano}-{id}" | Não existe hoje; pode ser `quoteId` ou número customizado |
| **companyName** | `COMPANY_DATA.TITLE` ou `CompanyTitle` | ✓ |
| **companyDocument** | `COMPANY_DATA[CNPJ]` via `COMPANY_CUSTOM_FIELDS.CNPJ` | ✓ |
| **companyAddress** | `COMPANY_DATA.ADDRESS` + cidade/UF/CEP | Montar endereço completo |
| **business** | `deal.TITLE` ou tipo do negócio | Pode vir do negócio |
| **companyContact** | `CONTACT_DATA` (NAME + LAST_NAME) | ✓ |
| **responsible** | `ufCrmResponsavel` (user.get do ASSIGNED_BY_ID) | ✓ |
| **responsibleEmail** | `ufCrmResponsavelEmail` | ✓ |
| **responsiblePhone** | `ufCrmResponsavelPersonalPhone` ou WORK_PHONE | ✓ |
| **responsibleExtension** | — | Não existe; usar vazio ou campo customizado |
| **engineerName** | `ufCrmEngRespNome` (SPA Engenharia) | ✓ |
| **engineerEmail** | `ufCrmEngRespEmail` | ✓ |
| **engineerPhone** | `ufCrmEngRespPersonalPhone` ou WorkPhone | ✓ |
| **engineerExtension** | — | Não existe |
| **supervisorName** | `ufCrmSupervisorNome` | ✓ |
| **supervisorEmail** | `ufCrmSupervisorEmail` | ✓ |
| **supervisorPhone** | `ufCrmSupervisorPersonalPhone` ou WorkPhone | ✓ |
| **supervisorExtension** | — | Não existe |
| **versioning** | Lista de versionamento (VERSION_LIST_ID 59) | `versionDate`, `version`, `versionChange` |
| **products** | `SELECTED_PRODUCTS` (itens não-SRV) | Ver mapeamento de produto abaixo |
| **services** | `SELECTED_SERVICES_CATALOG` + `MANUAL_SERVICES` | Ver mapeamento de serviço abaixo |
| **objective** | `CLIENT_OPTIONS.proposalObjective` | ✓ |
| **paymentMethod** | `CLIENT_OPTIONS.proposalPagamento` | ✓ |
| **deliveryAddress** | Endereço da empresa ou customizado | Montar |
| **billingAddress** | Endereço de faturamento (CNPJ Barueri/ES) | Montar |

### Mapeamento de produto (products)

| Campo payload | Fonte no app |
|--------------|--------------|
| sku | `p.SKU` ou `p.ProductSku` |
| partNumber | `p.PARTNUMBER` ou `p.ProductPartnumber` |
| description | `p.NAME` ou `p.DESCRIPTION` |
| qty | `p.QUANTITY` ou `p.ProductQuantity` |
| unitPrice | `p.SALE` ou `p.PRICE` (número) |
| billing | `values.ufCrmFormaPagamento` ou vazio |
| deliveryDeadline | `values.ufCrmPrazoDeEntrega` + " dias" |

### Mapeamento de serviço (services)

| Campo payload | Fonte no app |
|--------------|--------------|
| sku | `s.SKU` ou `s.ServiceSku` |
| partNumber | `s.PARTNUMBER` ou `s.ServicePartnumber` |
| description | `s.NAME` ou `s.DESCRIPTION` |
| qty | `s.QUANTITY` ou `s.ServiceQuantity` |
| unitPrice | `s.SALE` ou `s.PRICE` (número) |
| billing | `values.ufCrmFormaPagamento` |
| deliveryDeadline | `values.ufCrmPrazoDeEntrega` + " dias" |

---

## 4. Dados que estão faltando no app

Comparando o payload de exemplo com o que o app reúne hoje:

| Campo payload | Situação no app | Solução |
|---------------|-----------------|---------|
| **companyContact** | `CONTACT_DATA` existe (NAME, LAST_NAME) mas **não é passado para values** | Adicionar em `generateDocumentForEntity`: `values.ContactName = CONTACT_DATA ? [CONTACT_DATA.NAME, CONTACT_DATA.LAST_NAME].filter(Boolean).join(" ") : ""` |
| **billing** (por item) | App tem só `proposalPagamento` global | No payload exemplo, cada produto/serviço pode ter billing próprio ("À vista", "30 dias"). Hoje o app não tem por item. Usar o global em todos ou adicionar campo por item no futuro |
| **deliveryDeadline** (por item) | App tem só `proposalPrazoEntrega` global | No payload exemplo, cada item pode ter prazo próprio ("30 dias", "15 dias", "7 dias"). Hoje o app não tem por item. Usar o global em todos ou adicionar campo por item no futuro |
| **deliveryAddress** | App tem `CompanyAddress` + cidade/UF/CEP | Montar: `[CompanyAddress, CompanyCity, CompanyRegion].filter(Boolean).join(" - ")` |
| **billingAddress** | App tem `CnpjFaturamento` (CNPJ) | O exemplo usa endereço completo. Se a API precisar de endereço: usar o endereço da empresa ou "CNPJ " + CnpjFaturamento. Confirmar com o backend |
| **business** | Pode vir de `deal.TITLE` ou tipo do negócio | Não há campo específico; usar título do negócio como fallback |
| **responsibleExtension**, **engineerExtension**, **supervisorExtension** | Não existem no app | Enviar string vazia `""` |
| **totalPrice** / **total** por item | App calcula mas não envia no formato exemplo | O exemplo não tem total por linha; o backend pode calcular (qty × unitPrice). Se precisar, adicionar |

### Resumo: o que precisa ser adicionado no código

1. **ContactName** – preencher a partir de `CONTACT_DATA` em `generateDocumentForEntity`
2. **Endereços completos** – montar `deliveryAddress` e `billingAddress` a partir dos dados da empresa
3. **Billing/deliveryDeadline por item** – hoje inexistentes; usar valores globais em todos os itens ou evoluir o app para suportar por item

---

## 5. Fluxo atual vs fluxo desejado

### Fluxo atual (docs.js + proposalDocxGenerator.js)

1. Usuário clica em "Gerar proposta" (btn-generate)
2. `createDocumentAccordingToTemplate(scenario, dealId, quoteId, comments)`
3. `generateDocumentForEntity()` monta `values` (Products, Services, CompanyTitle, etc.)
4. `createDocumentWithProjectDocx(values, scenario, dealId, quoteId)` chama:
5. `generateProposalDocxFromTemplate()` → POST para `BACKEND_URL/generate-proposal-docx`
6. Payload enviado: `{ scenario, values, productsTable, servicesTable }`
7. Backend retorna `{ base64, filename }` → download do DOCX

### Fluxo desejado (com formato exemplo)

1. Usuário clica em "Gerar proposta"
2. Reunir dados do app (COMPANY_DATA, CONTACT_DATA, SELECTED_PRODUCTS, etc.)
3. **Transformar** para o formato do payload exemplo (camelCase, products/services)
4. POST para a **URL configurada** (ex: BACKEND_URL ou outra)
5. API retorna o documento (base64 ou blob)
6. Fazer download do arquivo

---

## 6. Onde reunir as informações no app

| Dado | Arquivo / variável global |
|------|---------------------------|
| Empresa | `window.COMPANY_DATA` |
| Contato | `window.CONTACT_DATA` |
| Negócio | `window.SELECTED_DEAL` |
| Produtos selecionados | `window.SELECTED_PRODUCTS` ou `AppState.SELECTED_PRODUCTS` |
| Serviços catálogo | `window.SELECTED_SERVICES_CATALOG` |
| Serviços manuais | `window.MANUAL_SERVICES` |
| Opções do cliente | `window.CLIENT_OPTIONS` (proposalPagamento, proposalPrazoEntrega, proposalObjective) |
| Responsável, gerente, supervisor | Buscados via BX24 em `generateDocumentForEntity` |
| Engenharia | `buscarDadosEngenharia(dealId)` |
| Versionamento | `getAllVersionsFromList(dealId, quoteId)` + `buildProposalControlRows` |
| Quote ID | Passado no fluxo (quoteId) |

---

## 7. Resposta esperada da API

A URL deve retornar o documento. Duas opções comuns:

**A) JSON com base64**
```json
{
  "base64": "UEsDBBQABgAIAAAAIQ...",
  "filename": "proposta-PROP-2026-001.docx"
}
```

**B) Blob direto (Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document)**

O frontend deve tratar o tipo de resposta e fazer o download.

---

## 8. Próximos passos sugeridos

1. **Definir a URL** da API que receberá o payload (config em `config.js`).
2. **Criar função `buildPayloadExemplo()`** em `docs.js` ou em um módulo separado, que:
   - Recebe os dados já reunidos em `generateDocumentForEntity`
   - Retorna o objeto no formato do exemplo (camelCase, products, services, versioning, etc.)
3. **Ajustar `createDocumentWithProjectDocx`** ou criar um novo fluxo que:
   - Chama `buildPayloadExemplo(values, ...)`
   - Envia POST para a URL configurada
   - Trata a resposta (base64 ou blob) e dispara o download
4. **Backend/API** deve aceitar o payload no formato exemplo e devolver o DOCX.

---

## 9. Exemplo de função de transformação (pseudo-código)

```javascript
function buildPayloadExemplo(values, productsArr, servicesArr, versioningRows) {
  return {
    proposalNumber: "PROP-" + new Date().getFullYear() + "-" + (values.QUOTE_ID || ""),
    companyName: values.CompanyTitle || "",
    companyDocument: values.CompanyCNPJ || "",
    companyAddress: values.CompanyAddressFull || [values.CompanyAddress, values.CompanyCity, values.CompanyRegion].filter(Boolean).join(" - "),
    business: values.DealTitle || values.CompanyTitle || "",
    companyContact: (values.ContactName || "") || (window.CONTACT_DATA ? [window.CONTACT_DATA.NAME, window.CONTACT_DATA.LAST_NAME].filter(Boolean).join(" ") : ""),
    responsible: values.ufCrmResponsavel || "",
    responsibleEmail: values.ufCrmResponsavelEmail || "",
    responsiblePhone: values.ufCrmResponsavelPersonalPhone || values.ufCrmResponsavelWorkPhone || "",
    responsibleExtension: "",
    engineerName: values.ufCrmEngRespNome || "",
    engineerEmail: values.ufCrmEngRespEmail || "",
    engineerPhone: values.ufCrmEngRespPersonalPhone || values.ufCrmEngRespWorkPhone || "",
    engineerExtension: "",
    supervisorName: values.ufCrmSupervisorNome || "",
    supervisorEmail: values.ufCrmSupervisorEmail || "",
    supervisorPhone: values.ufCrmSupervisorPersonalPhone || values.ufCrmSupervisorWorkPhone || "",
    supervisorExtension: "",
    versioning: versioningRows.map(r => ({
      versionDate: r.DATA || "",
      version: r.VERSAO || "",
      versionChange: r.ALTERACAO || ""
    })),
    products: productsArr.map(p => ({
      sku: p.ProductSku || p.SKU || "",
      partNumber: p.ProductPartnumber || p.PARTNUMBER || "",
      description: p.ProductDescription || p.ProductName || p.NAME || "",
      qty: p.ProductQuantity || p.QUANTITY || 1,
      unitPrice: p.ProductPriceBrutto || p.SALE || p.PRICE || 0,
      billing: values.ufCrmFormaPagamento || "",
      deliveryDeadline: (values.ufCrmPrazoDeEntrega != null ? values.ufCrmPrazoDeEntrega + " dias" : "")
    })),
    services: servicesArr.map(s => ({
      sku: s.ServiceSku || s.SKU || "",
      partNumber: s.ServicePartnumber || s.PARTNUMBER || "",
      description: s.ServiceDescription || s.ServiceName || s.NAME || "",
      qty: s.ServiceQuantity || s.QUANTITY || 1,
      unitPrice: s.ServicePriceBrutto || s.SALE || s.PRICE || 0,
      billing: values.ufCrmFormaPagamento || "",
      deliveryDeadline: (values.ufCrmPrazoDeEntrega != null ? values.ufCrmPrazoDeEntrega + " dias" : "")
    })),
    objective: values.ufCrmObjetivoProposta || "",
    paymentMethod: values.ufCrmFormaPagamento || "",
    deliveryAddress: values.CompanyAddressFull || values.CompanyAddress || "",
    billingAddress: values.CompanyAddressFull || (values.CnpjFaturamento ? "CNPJ " + values.CnpjFaturamento : values.CompanyAddress || "")
  };
}
```
