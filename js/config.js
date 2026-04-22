// js/config.js

// Debug PDF: window.DEBUG_DOC_VARS = true (no console) para ver Products vs Services no PDF
if (typeof window.DEBUG_DOC_VARS === 'undefined') window.DEBUG_DOC_VARS = false;

// Fluxo da proposta (etapas) no console: window.PROPOSTA_FLOW_LOG = false para silenciar
// Servidor Node: PROPOSTA_FLOW_LOG=false no .env
if (typeof window.PROPOSTA_FLOW_LOG === 'undefined') window.PROPOSTA_FLOW_LOG = true;

// Listas 55 / 59: logs extras no console durante salvar (além de window._listSaveDiag)
if (typeof window.DEBUG_LIST_SAVE === 'undefined') window.DEBUG_LIST_SAVE = false;

// Copiar no console cada payload lists.element.add (55 e 59). Sempre há snapshot em window._lastProposalPayloads
if (typeof window.DEBUG_PROPOSAL_PAYLOAD === 'undefined') window.DEBUG_PROPOSAL_PAYLOAD = false;

// Produtos: log no console de SKU, part number, NCM, origem, fornecedor (normalize + buildItem + list CRM)
// 1) Console: window.DEBUG_PRODUCT_FIELDS = true
// 2) Recarregue a página ou selecione o negócio de novo (carregar produtos)
// 3) Opcional: window.logProductFieldsSnapshot() — tabela resumida de ALL_PRODUCTS
// 4) Um produto: window.diagnoseProduto(ID) — já existente em products.js
if (typeof window.DEBUG_PRODUCT_FIELDS === 'undefined') window.DEBUG_PRODUCT_FIELDS = false;

// Busca / lista de produtos do negócio: prefixo [BUSCA_PRODUTOS] no console (+ painel com ?debugsearch=1)
if (typeof window.DEBUG_PRODUCT_SEARCH === 'undefined') window.DEBUG_PRODUCT_SEARCH = true;

let CONTACT_DATA = null;

// ====== CONFIG ======
let PRODUCT_GROUPS = [];
let ACTIVE_GROUP_FILTER = null;

const ENTITY_TYPE_ID_DEAL = 2;

// Mesma origem pública do app (npm start + túnel). No Bitrix, alinhe também <meta name="app-static-origin"> no index.html.
const BACKEND_URL = 'https://sanjuana-reputable-tonisha.ngrok-free.dev';
const LIST_ID = 55; // Lista de produtos/itens da proposta
const VERSION_LIST_ID = 59; // Lista de versionamento de propostas
window.VERSION_LIST_ID = VERSION_LIST_ID; // Expor globalmente

// Versionamento: 'database' (API REST em backend/) ou 'list' (lista Bitrix VERSION_LIST_ID)
window.VERSION_STORAGE = window.VERSION_STORAGE || 'database';
// Em localhost (frontend e API no mesmo servidor Express): mesma origem + /api/versions.
// Fora disso (ex.: iframe Bitrix): usa BACKEND_URL (ngrok etc.).
window.VERSION_API_BASE =
  window.VERSION_API_BASE ||
  (function () {
    try {
      var h = typeof location !== 'undefined' && location.hostname;
      if (h && /^(localhost|127\.0\.0\.1)$/i.test(String(h))) {
        return String(location.origin || '').replace(/\/$/, '') + '/api/versions';
      }
    } catch (e) {}
    return String(BACKEND_URL || '').replace(/\/$/, '') + '/api/versions';
  })();
// Opcional — se definir VERSIONS_API_KEY no servidor (env), envie a mesma chave:
window.VERSION_API_KEY = window.VERSION_API_KEY || '';

// Fallback para usuários sem permissão na lista de versionamento (ID 59).
// Se o versionamento não funcionar: no console execute window.debugVersionList() e copie
// o JSON gerado para este objeto (substituindo o vazio).
window.VERSION_LIST_FIELD_CODES_FALLBACK = window.VERSION_LIST_FIELD_CODES_FALLBACK || {};

// Departamento de Engenharia
const ENGENHARIA_DEPARTMENT_ID = 5; // ID do departamento de Engenharia
const ENGENHARIA_ENTITY_TYPE_ID = 187; // Tipo de entidade (SPA) de Engenharia
window.ENGENHARIA_DEPARTMENT_ID = ENGENHARIA_DEPARTMENT_ID; // Expor globalmente
window.ENGENHARIA_ENTITY_TYPE_ID = ENGENHARIA_ENTITY_TYPE_ID; // Expor globalmente

// Campos do cadastro de produto no Bitrix (conforme schema do catálogo)
// PROPERTY_323=Origem, PROPERTY_321=Tipo Part Number, PROPERTY_319=SKU, PROPERTY_317=CFOP
// PROPERTY_181=Valor Venda, PROPERTY_179=Valor Custo, PROPERTY_175=NCM, PROPERTY_93=Mais fotos
// PROPERTY_321 values: 215=HW, 217=SW, 219=LC, 221=SRV, 223=ST
// PROPERTY_323 values: 227=Nacional, 229=Importado
// PROPERTY_327 = Fornecedor (tipo lista no catálogo) — mapeie valueId → nome exibido
window.CATALOG_PROPERTY_MAP = window.CATALOG_PROPERTY_MAP || {};

window.SERVICO_INTERATELL_FORNECEDOR_LABEL =
  window.SERVICO_INTERATELL_FORNECEDOR_LABEL || "Serviço Interatell";

window.FORNECEDOR_ENUM = window.FORNECEDOR_ENUM || {};

// ID da propriedade no catálogo para catalog.productPropertyEnum.list (se diferente de 327, defina aqui).
window.FORNECEDOR_CATALOG_PROPERTY_ID = window.FORNECEDOR_CATALOG_PROPERTY_ID || null;

// Negócio: UF da IE no card (opcional). Segunda chamada crm.deal.get só com esse campo — não quebra o carregamento se o UF não existir no negócio. '' = não buscar IE no deal.
if (typeof window.DEAL_CLIENT_IE_UF === 'undefined') {
  window.DEAL_CLIENT_IE_UF = 'UF_CRM_1776177788';
}

// Variação Bitrix: remover sufixo final _1…_999 (até 3 dígitos) do CODE/part number (defina false para desligar).
if (typeof window.STRIP_BITRIX_PART_VARIANT_SUFFIX === 'undefined') {
  window.STRIP_BITRIX_PART_VARIANT_SUFFIX = true;
}

window.PARTNUMBER_TYPE_ENUM = window.PARTNUMBER_TYPE_ENUM || {
  215: 'HW',   // Hardware
  217: 'SW',   // Software
  219: 'LC',   // Licença
  221: 'SRV',  // Serviço Interatell
  223: 'ST'    // Serviços de Terceiros
};

// PROPERTY_323 (Origem) — IDs do enum Bitrix
window.ORIGIN_ENUM = window.ORIGIN_ENUM || {
  227: 'Nacional',
  229: 'Importado'
};

window.PRODUCT_CUSTOM_FIELDS = {
  ORIGIN:          'PROPERTY_323',
  PARTNUMBER_TYPE: 'PROPERTY_321',
  PARTNUMBER:      'CODE',           // Bitrix: CODE ou PROPERTY_XXX do Part Number
  SKU:             'PROPERTY_319',
  CFOP:            'PROPERTY_317',
  MARGIN:          'PROPERTY_243',
  SALE:            'PROPERTY_181',
  COST:            'PROPERTY_179',
  NCM:             'PROPERTY_175',
  MORE_PHOTOS:     'PROPERTY_93',
  FORNECEDOR:      'PROPERTY_327',   // lista — use FORNECEDOR_ENUM no config
  IS_SERVICE:      'UF_CRM_IS_SERVICE'
};
const PRODUCT_CUSTOM_FIELDS = window.PRODUCT_CUSTOM_FIELDS;

// CAMPOS CUSTOMIZADOS DA EMPRESA (✅ AGORA GLOBAL)
window.COMPANY_CUSTOM_FIELDS = {
  CNPJ: 'UF_CRM_62C328883F39D',
  IE:   'UF_CRM_1776177788',
  /** Contato da empresa (texto no card Empresa) → documento {companyContact} / {contato} */
  CONTATO_EMPRESA: 'UF_CRM_1776833761',
};
const COMPANY_CUSTOM_FIELDS = window.COMPANY_CUSTOM_FIELDS;

// BACKEND CNPJ (legado - pode ser usado como proxy se desejar)
const GOV_CNPJ_BACKEND_URL = 'https://sanjuana-reputable-tonisha.ngrok-free.dev/cnpj-lookup';
window.GOV_CNPJ_BACKEND_URL = GOV_CNPJ_BACKEND_URL; // Expor globalmente

// API pública de CNPJ (CNPJ.ws)
// Exemplo de chamada direta: https://publica.cnpj.ws/cnpj/06990590000123
const PUBLIC_CNPJ_API_URL = 'https://publica.cnpj.ws/cnpj';
window.PUBLIC_CNPJ_API_URL = PUBLIC_CNPJ_API_URL;

// API do Hub do Desenvolvedor (não utilizada mais para cliente)
const HUB_API_URL = 'https://sanjuana-reputable-tonisha.ngrok-free.dev/cnpj-lookup';
window.HUB_API_URL = HUB_API_URL; // Expor globalmente

// LISTA: campos opcionais
let LIST_FIELD_CODES = {};

// Ramal/extensão: campo do Bitrix24 para extensão telefônica interna (user.get)
// Pode ser UF_PHONE_INNER (padrão) ou customizado no seu portal
window.USER_RAMAL_FIELD = window.USER_RAMAL_FIELD || 'UF_PHONE_INNER';

// EMPRESA: possíveis campos de isenção
const COMPANY_ISENTO_FIELDS = ['UF_CRM_ISENTO_ICMS','UF_CRM_IE_ISENTA','UF_CRM_ISENCAO_ICMS'];

let CURRENT_USER = null;
let SELECTED_DEAL = null;
let COMPANY_DATA = null;

// CLIENT_OPTIONS - inicializado com valores padrão
let CLIENT_OPTIONS = {
  faturamentoUF: 'SP',
  isentoICMS: false,
  hasProducts: true,
  hasServices: true
};
window.CLIENT_OPTIONS = window.CLIENT_OPTIONS || CLIENT_OPTIONS;

let ALL_PRODUCTS = [];
let SELECTED_PRODUCTS = {}; // { [id]: {...} }

// Serviços
let ALL_SERVICES = [];
let SELECTED_SERVICES_CATALOG = {};
let MANUAL_SERVICES = []; // {NAME, QUANTITY, SALE/PRICE, CURRENCY_ID, GROUP}

// Fornecedor
let FORNECEDOR_DATA = null;
window.FORNECEDOR_DATA = window.FORNECEDOR_DATA || null;

// Wizard — ordem dos IDs no DOM (não é 1..N contínuo: não há step 5)
const WIZARD_STEP_IDS = [0, 1, 2, 3, 4, 6];
window.WIZARD_STEP_IDS = WIZARD_STEP_IDS;
let CURRENT_STEP = 0; // Primeiro passo: Versão
try {
  window.CURRENT_STEP = 0;
} catch (e) {}
const TOTAL_STEPS = 6;


let PRODUCT_SEARCH_TEXT = '';
let SERVICE_SEARCH_TEXT = '';
let PRODUCT_NEXT_START = 0;
let SERVICE_NEXT_START = 0;
