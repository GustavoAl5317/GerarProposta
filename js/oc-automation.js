/**
 * Agente de Automação para Geração de Ordens de Compra (OC)
 * 
 * Este script monitora o Kanban "Backlog Inside Sales" e gera documentos
 * de Ordem de Compra quando encontra negócios com propostas relacionadas.
 * 
 * Kanban: https://interatell.bitrix24.com.br/crm/type/129/kanban/category/13/
 * Stage alvo: "1 - Backlog / Elaboração de OC" (STATUS_ID: "DT129_13:NEW")
 */

// ============================================================
// CONFIGURAÇÕES
// ============================================================
const OC_AUTOMATION_CONFIG = {
  DEAL_TYPE_ID: 129, // Tipo de negócio "Inside Sales"
  STAGE_ID: "DT129_13:NEW", // Stage "1 - Backlog / Elaboração de OC"
  CATEGORY_ID: 13, // Categoria do Kanban
  
  // Campos customizados do negócio
  FIELD_ORDEM_COMPRA: "ufCrm7_1658411786", // Ordem de compra
  FIELD_ORDEM_SERVICO: "ufCrm7_1679085832", // Ordem de serviço
  FIELD_NUMERO_PROPOSTA: "UF_CRM_1655489404344", // Número da proposta anexada
  
  // Listas
  LIST_ID_PRODUCTOS: 55, // Lista de produtos/itens da proposta
  VERSION_LIST_ID: 59, // Lista de versionamento de propostas
  LIST_ID_CLIENTE_FORNECEDOR: null, // Lista para cliente/fornecedor (será criada ou configurada)
  
  // Logs
  ENABLE_LOGS: true,
  LOG_PREFIX: "[OC-AUTOMATION]"
};

// ============================================================
// UTILITÁRIOS
// ============================================================

/**
 * Promisifica chamadas BX24.callMethod
 */
function promisifyBX24(method, params) {
  return new Promise((resolve, reject) => {
    BX24.callMethod(method, params, (res) => {
      if (res.error()) {
        reject(new Error(res.error()));
      } else {
        resolve(res.data());
      }
    });
  });
}

/**
 * Log formatado
 */
function log(message, data) {
  if (!OC_AUTOMATION_CONFIG.ENABLE_LOGS) return;
  const prefix = OC_AUTOMATION_CONFIG.LOG_PREFIX;
  if (data !== null && data !== undefined) {
    
  } else {
    
  }
}

/**
 * Log de erro
 */
function logError(message, error) {
  const prefix = OC_AUTOMATION_CONFIG.LOG_PREFIX;
  
}

/**
 * Log de sucesso
 */
function logSuccess(message, data) {
  const prefix = OC_AUTOMATION_CONFIG.LOG_PREFIX;
  if (data !== null && data !== undefined) {
    
  } else {
    
  }
}

/**
 * Extrai valor de campo customizado do Bitrix24
 */
function unwrapBxValue(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '';
    const first = value[0];
    if (typeof first === 'object') {
      if ('VALUE' in first) return String(first.VALUE || '');
      if ('value' in first) return String(first.value || '');
      if ('NAME' in first) return String(first.NAME || '');
    }
    return String(first || '');
  }
  if (typeof value === 'object') {
    if ('VALUE' in value) return String(value.VALUE || '');
    if ('value' in value) return String(value.value || '');
    if ('NAME' in value) return String(value.NAME || '');
  }
  return String(value);
}

/**
 * Formata CNPJ (remove caracteres não numéricos)
 */
function formatCNPJ(value) {
  if (!value) return '';
  return String(value).replace(/\D/g, '');
}

/**
 * Formata data para exibição
 */
function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    if (typeof window !== 'undefined' && typeof window.formatDateDisplayBr === 'function') {
      return window.formatDateDisplayBr(dateStr);
    }
    const date = new Date(dateStr);
    return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  } catch (e) {
    return dateStr;
  }
}

// ============================================================
// BUSCAR NEGÓCIOS NO STAGE
// ============================================================

/**
 * Busca todos os negócios no stage "DT129_13:NEW"
 */
async function fetchDealsInStage() {
  log('Buscando negócios no stage DT129_13:NEW...');
  
  try {
    const deals = await promisifyBX24('crm.deal.list', {
      filter: {
        '=TYPE_ID': OC_AUTOMATION_CONFIG.DEAL_TYPE_ID,
        '=STAGE_ID': OC_AUTOMATION_CONFIG.STAGE_ID,
        '=CATEGORY_ID': OC_AUTOMATION_CONFIG.CATEGORY_ID
      },
      select: [
        'ID',
        'TITLE',
        'COMPANY_ID',
        'CONTACT_ID',
        'ASSIGNED_BY_ID',
        'DATE_CREATE',
        'DATE_MODIFY',
        OC_AUTOMATION_CONFIG.FIELD_ORDEM_COMPRA,
        OC_AUTOMATION_CONFIG.FIELD_ORDEM_SERVICO,
        OC_AUTOMATION_CONFIG.FIELD_NUMERO_PROPOSTA
      ],
      order: { 'DATE_MODIFY': 'DESC' }
    });
    
    logSuccess(`Encontrados ${deals.length} negócios no stage`);
    return deals || [];
  } catch (error) {
    logError('Erro ao buscar negócios no stage', error);
    return [];
  }
}

// ============================================================
// VERIFICAR REFERÊNCIA DE PROPOSTA
// ============================================================

/**
 * Busca o número da proposta do campo customizado do negócio
 */
async function getProposalNumberFromDeal(dealId) {
  try {
    const deal = await promisifyBX24('crm.deal.get', {
      id: Number(dealId),
      select: [OC_AUTOMATION_CONFIG.FIELD_NUMERO_PROPOSTA]
    });
    
    if (!deal) return null;
    
    const proposalNumber = unwrapBxValue(deal[OC_AUTOMATION_CONFIG.FIELD_NUMERO_PROPOSTA]);
    
    if (proposalNumber) {
      log(`Número da proposta encontrado no negócio: ${proposalNumber}`);
      return proposalNumber.trim();
    }
    
    return null;
  } catch (error) {
    logError(`Erro ao buscar número da proposta do negócio #${dealId}`, error);
    return null;
  }
}

/**
 * Busca versões do negócio na lista de versionamento
 */
async function getDealVersions(dealId) {
  try {
    if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
      if (typeof window.versionApiFetchDealVersionsAutomation === "function") {
        return await window.versionApiFetchDealVersionsAutomation(dealId);
      }
      return [];
    }

    const F = window.VERSION_LIST_FIELD_CODES || window.LIST_FIELD_CODES || {};
    const DEAL_ID_FIELD = F["DEAL_ID"] || F["NEGOCIO_ID"] || F["NEGOCIO"];
    const QUOTE_ID_FIELD = F["QUOTE"] || F["QUOTE_ID"];
    const VERSAO_FIELD = F["VERSAO"];
    
    if (!DEAL_ID_FIELD) {
      logError('Campo DEAL_ID não encontrado na lista de versionamento');
      return [];
    }
    
    const versionListId = window.VERSION_LIST_ID || OC_AUTOMATION_CONFIG.VERSION_LIST_ID || 59;
    
    const dealFilterVal =
      typeof window.versionListFilterValueForField === 'function'
        ? window.versionListFilterValueForField(DEAL_ID_FIELD, dealId, 'deal')
        : Number(dealId);
    const elements = await promisifyBX24('lists.element.get', {
      IBLOCK_TYPE_ID: 'lists',
      IBLOCK_ID: versionListId,
      FILTER: {
        [DEAL_ID_FIELD]: dealFilterVal
      },
      order: { ID: 'DESC' }
    });
    
    const versions = Array.isArray(elements) ? elements : (elements?.elements || []);
    
    log(`Encontradas ${versions.length} versões para o negócio #${dealId}`);
    
    // Processar versões e extrair QUOTE_ID
    const processedVersions = versions.map(v => {
      const versao = unwrapBxValue(v[VERSAO_FIELD] || v.VERSAO || '');
      const quoteId = unwrapBxValue(v[QUOTE_ID_FIELD] || v.QUOTE_ID || v.QUOTE || '');
      
      return {
        elementId: v.ID,
        versao: versao ? Number(versao) : null,
        quoteId: quoteId ? Number(quoteId) : null,
        raw: v
      };
    });
    
    return processedVersions;
  } catch (error) {
    logError(`Erro ao buscar versões do negócio #${dealId}`, error);
    return [];
  }
}

/**
 * Encontra a versão correta comparando número da proposta
 */
async function findCorrectVersion(dealId, proposalNumber) {
  log(`Buscando versão correta para proposta #${proposalNumber}...`);
  
  try {
    // 1. Buscar versões do negócio
    const versions = await getDealVersions(dealId);
    
    if (versions.length === 0) {
      log('Nenhuma versão encontrada para o negócio');
      return null;
    }
    
    // 2. Buscar quotes vinculadas ao negócio
    const quotes = await promisifyBX24('crm.quote.list', {
      filter: {
        '=DEAL_ID': Number(dealId)
      },
      select: ['ID', 'TITLE', 'DATE_CREATE', 'OPPORTUNITY'],
      order: { 'DATE_CREATE': 'DESC' }
    });
    
    if (!quotes || quotes.length === 0) {
      log('Nenhuma quote encontrada para o negócio');
      return null;
    }
    
    // 3. Comparar número da proposta com os IDs das quotes
    const proposalNumberNum = Number(proposalNumber);
    
    // Procurar quote com ID correspondente ao número da proposta
    let matchingQuote = quotes.find(q => Number(q.ID) === proposalNumberNum);
    
    if (!matchingQuote) {
      // Tentar buscar pelo título (pode conter o número)
      matchingQuote = quotes.find(q => 
        String(q.TITLE || '').includes(proposalNumber) ||
        String(q.ID) === proposalNumber
      );
    }
    
    if (!matchingQuote) {
      log(`Nenhuma quote encontrada com número ${proposalNumber}`);
      // Usar a quote mais recente como fallback
      matchingQuote = quotes[0];
      log(`Usando quote mais recente como fallback: #${matchingQuote.ID}`);
    }
    
    // 4. Encontrar versão correspondente ao quoteId
    const version = versions.find(v => v.quoteId === Number(matchingQuote.ID));
    
    if (version) {
      logSuccess(`Versão encontrada: Versão ${version.versao} - Quote #${version.quoteId}`);
      return {
        type: 'quote',
        id: version.quoteId,
        title: matchingQuote.TITLE,
        date: matchingQuote.DATE_CREATE,
        opportunity: matchingQuote.OPPORTUNITY,
        versao: version.versao,
        versionElementId: version.elementId
      };
    } else {
      // Se não encontrou versão, usar a quote diretamente
      log(`Versão não encontrada na lista, usando quote diretamente: #${matchingQuote.ID}`);
      return {
        type: 'quote',
        id: matchingQuote.ID,
        title: matchingQuote.TITLE,
        date: matchingQuote.DATE_CREATE,
        opportunity: matchingQuote.OPPORTUNITY,
        versao: null,
        versionElementId: null
      };
    }
  } catch (error) {
    logError(`Erro ao encontrar versão correta`, error);
    return null;
  }
}

/**
 * Verifica se um negócio tem proposta relacionada
 * Busca pelo número da proposta no campo customizado e compara com versões
 */
async function findRelatedProposal(dealId) {
  log(`Verificando proposta relacionada para negócio #${dealId}...`);
  
  try {
    // 1. Buscar número da proposta do campo customizado
    const proposalNumber = await getProposalNumberFromDeal(dealId);
    
    if (!proposalNumber) {
      log(`Campo ${OC_AUTOMATION_CONFIG.FIELD_NUMERO_PROPOSTA} não preenchido, tentando buscar quotes diretamente...`);
      
      // Fallback: buscar quotes vinculadas ao negócio
      const quotes = await promisifyBX24('crm.quote.list', {
        filter: {
          '=DEAL_ID': Number(dealId)
        },
        select: ['ID', 'TITLE', 'DATE_CREATE', 'OPPORTUNITY'],
        order: { 'DATE_CREATE': 'DESC' }
      });
      
      if (quotes && quotes.length > 0) {
        const latestQuote = quotes[0];
        logSuccess(`Proposta encontrada (fallback): Quote #${latestQuote.ID}`);
        return {
          type: 'quote',
          id: latestQuote.ID,
          title: latestQuote.TITLE,
          date: latestQuote.DATE_CREATE,
          opportunity: latestQuote.OPPORTUNITY,
          versao: null,
          versionElementId: null
        };
      }
      
      log(`Nenhuma proposta encontrada para negócio #${dealId}`);
      return null;
    }
    
    // 2. Encontrar versão correta
    const version = await findCorrectVersion(dealId, proposalNumber);
    
    return version;
  } catch (error) {
    logError(`Erro ao buscar proposta para negócio #${dealId}`, error);
    return null;
  }
}

// ============================================================
// EXTRAIR DADOS DO CLIENTE
// ============================================================

/**
 * Extrai dados completos do cliente (empresa)
 */
async function extractClientData(companyId) {
  if (!companyId) {
    log('Company ID não fornecido');
    return null;
  }
  
  log(`Extraindo dados do cliente (Company #${companyId})...`);
  
  try {
    // Buscar empresa
    const company = await promisifyBX24('crm.company.get', {
      id: Number(companyId),
      select: [
        'ID',
        'TITLE',
        'COMPANY_TITLE',
        'ADDRESS',
        'ADDRESS_CITY',
        'ADDRESS_REGION',
        'ADDRESS_POSTAL_CODE',
        'ADDRESS_PROVINCE',
        'PHONE',
        'EMAIL',
        'WEB',
        // Campos customizados
        window.COMPANY_CUSTOM_FIELDS?.CNPJ || 'UF_CRM_62C328883F39D',
        window.COMPANY_CUSTOM_FIELDS?.IE || 'UF_CRM_1776177788'
      ]
    });
    
    if (!company) {
      logError(`Empresa #${companyId} não encontrada`);
      return null;
    }
    
    // Buscar CNPJ do campo customizado do Bitrix (fonte única de verdade)
    let cnpj = '';
    if (window.COMPANY_CUSTOM_FIELDS?.CNPJ) {
      cnpj = formatCNPJ(unwrapBxValue(company[window.COMPANY_CUSTOM_FIELDS.CNPJ]));
    }
    
    // IE
    let ie = '';
    if (window.COMPANY_CUSTOM_FIELDS?.IE) {
      ie = unwrapBxValue(company[window.COMPANY_CUSTOM_FIELDS.IE]);
    }
    
    const clientData = {
      id: company.ID,
      razaoSocial: company.TITLE || '',
      nomeFantasia: company.COMPANY_TITLE || '',
      cnpj: cnpj,
      ie: ie,
      endereco: {
        logradouro: company.ADDRESS || '',
        cidade: company.ADDRESS_CITY || '',
        estado: company.ADDRESS_REGION || '',
        cep: company.ADDRESS_POSTAL_CODE || '',
        bairro: company.ADDRESS_PROVINCE || ''
      },
      contato: {
        telefone: unwrapBxValue(company.PHONE) || '',
        email: unwrapBxValue(company.EMAIL) || '',
        website: unwrapBxValue(company.WEB) || ''
      }
    };
    
    logSuccess('Dados do cliente extraídos', clientData);
    return clientData;
  } catch (error) {
    logError(`Erro ao extrair dados do cliente (Company #${companyId})`, error);
    return null;
  }
}

/**
 * Extrai dados do contato (pessoa)
 */
async function extractContactData(contactId) {
  if (!contactId) return null;
  
  log(`Extraindo dados do contato (Contact #${contactId})...`);
  
  try {
    const contact = await promisifyBX24('crm.contact.get', {
      id: Number(contactId),
      select: [
        'ID',
        'NAME',
        'LAST_NAME',
        'SECOND_NAME',
        'PHONE',
        'EMAIL',
        'POST',
        'ADDRESS',
        'ADDRESS_CITY',
        'ADDRESS_REGION'
      ]
    });
    
    if (!contact) return null;
    
    return {
      id: contact.ID,
      nome: [contact.NAME, contact.SECOND_NAME, contact.LAST_NAME].filter(Boolean).join(' '),
      cargo: contact.POST || '',
      telefone: unwrapBxValue(contact.PHONE) || '',
      email: unwrapBxValue(contact.EMAIL) || '',
      endereco: {
        logradouro: contact.ADDRESS || '',
        cidade: contact.ADDRESS_CITY || '',
        estado: contact.ADDRESS_REGION || ''
      }
    };
  } catch (error) {
    logError(`Erro ao extrair dados do contato (Contact #${contactId})`, error);
    return null;
  }
}

// ============================================================
// EXTRAIR DADOS DO FORNECEDOR
// ============================================================

/**
 * Extrai dados do fornecedor
 * Por enquanto, busca dados do fornecedor padrão ou do campo FORNECEDOR_DATA
 */
async function extractSupplierData(dealId, quoteId) {
  log(`Extraindo dados do fornecedor para negócio #${dealId}...`);
  
  try {
    // Verificar se há fornecedor no estado global
    if (window.FORNECEDOR_DATA) {
      log('Usando fornecedor do estado global');
      return window.FORNECEDOR_DATA;
    }
    
    // Buscar fornecedor padrão da Interatell
    // TODO: Implementar busca de fornecedor específico se houver campo no negócio/quote
    
    // Dados padrão da Interatell
    const defaultSupplier = {
      razaoSocial: 'Interatell Tecnologia Ltda',
      nomeFantasia: 'Interatell',
      cnpj: '', // Preencher se necessário
      endereco: {
        logradouro: '',
        cidade: 'Barueri',
        estado: 'SP',
        cep: '',
        bairro: ''
      },
      contato: {
        telefone: '',
        email: '',
        website: 'www.interatell.com.br'
      }
    };
    
    log('Usando fornecedor padrão (Interatell)');
    return defaultSupplier;
  } catch (error) {
    logError('Erro ao extrair dados do fornecedor', error);
    return null;
  }
}

// ============================================================
// EXTRAIR ITENS DA PROPOSTA
// ============================================================

/**
 * Extrai itens (produtos/serviços) da proposta e separa por tipo
 */
async function extractProposalItems(quoteId) {
  log(`Extraindo itens da proposta #${quoteId}...`);
  
  try {
    // Buscar product rows da proposta
    const productRows = await promisifyBX24('crm.quote.productrows.get', {
      id: Number(quoteId)
    });
    
    if (!productRows || productRows.length === 0) {
      log('Nenhum item encontrado na proposta');
      return { produtos: [], servicos: [] };
    }
    
    log(`Encontrados ${productRows.length} itens na proposta`);
    
    const produtos = [];
    const servicos = [];
    
    for (const row of productRows) {
      let productData = null;
      let itemType = null;
      
      // Buscar detalhes do produto se houver PRODUCT_ID
      if (row.PRODUCT_ID) {
        try {
          productData = await promisifyBX24('crm.product.get', {
            id: Number(row.PRODUCT_ID),
            select: [
              'ID',
              'NAME',
              'PRICE',
              'CURRENCY_ID',
              'CODE',
              window.PRODUCT_CUSTOM_FIELDS?.PARTNUMBER || 'PROPERTY_171',
              window.PRODUCT_CUSTOM_FIELDS?.NCM || 'PROPERTY_175',
              window.PRODUCT_CUSTOM_FIELDS?.PARTNUMBER_TYPE || 'PROPERTY_173',
              window.PRODUCT_CUSTOM_FIELDS?.IS_SERVICE || 'UF_CRM_IS_SERVICE'
            ]
          });
          
          // Determinar tipo do item
          if (window.PRODUCT_CUSTOM_FIELDS?.PARTNUMBER_TYPE && productData) {
            const partType = unwrapBxValue(productData[window.PRODUCT_CUSTOM_FIELDS.PARTNUMBER_TYPE]);
            if (typeof window.mapPartnumberTypeToItemType === 'function') {
              itemType = window.mapPartnumberTypeToItemType(partType);
            }
          }
          
          // Fallback: verificar IS_SERVICE
          if (!itemType && window.PRODUCT_CUSTOM_FIELDS?.IS_SERVICE && productData) {
            if (typeof window.isTruthyServiceFlag === 'function') {
              const isService = window.isTruthyServiceFlag(productData[window.PRODUCT_CUSTOM_FIELDS.IS_SERVICE]);
              if (isService) itemType = 'SRV';
            }
          }
        } catch (e) {
          log(`Erro ao buscar produto #${row.PRODUCT_ID}, usando dados do row`);
        }
      }
      
      // Se não conseguiu determinar, usar padrão do row ou inferir
      if (!itemType) {
        // Tentar inferir do nome ou tipo do row
        const rowName = (row.PRODUCT_NAME || '').toUpperCase();
        if (rowName.includes('SERVICO') || rowName.includes('SERVIÇO') || rowName.includes('SERVICE')) {
          itemType = 'SRV';
        } else {
          itemType = 'HW'; // Padrão para produtos
        }
      }
      
      const item = {
        produtoId: row.PRODUCT_ID || null,
        codigo: productData ? unwrapBxValue(productData[window.PRODUCT_CUSTOM_FIELDS?.PARTNUMBER || 'PROPERTY_171']) : (row.PRODUCT_NAME || ''),
        descricao: productData ? productData.NAME : (row.PRODUCT_NAME || ''),
        quantidade: Number(row.QUANTITY || 1),
        valorUnitario: Number(row.PRICE || 0),
        total: Number(row.QUANTITY || 1) * Number(row.PRICE || 0),
        unidade: row.MEASURE_NAME || 'UN',
        ncm: productData ? unwrapBxValue(productData[window.PRODUCT_CUSTOM_FIELDS?.NCM || 'PROPERTY_175']) : '',
        moeda: row.CURRENCY_ID || 'BRL',
        desconto: Number(row.DISCOUNT_PRICE || 0),
        imposto: Number(row.TAX_RATE || 0),
        itemType: itemType
      };
      
      // Separar por tipo: SRV = Serviços Interatell, outros = Produtos
      if (itemType === 'SRV') {
        servicos.push(item);
      } else {
        produtos.push(item);
      }
    }
    
    logSuccess(`Itens extraídos: ${produtos.length} produtos, ${servicos.length} serviços Interatell`);
    return { produtos, servicos };
  } catch (error) {
    logError(`Erro ao extrair itens da proposta #${quoteId}`, error);
    return { produtos: [], servicos: [] };
  }
}

// ============================================================
// GERAR DOCUMENTO DE ORDEM DE COMPRA
// ============================================================

/**
 * Calcula totais dos itens
 */
function calculateTotals(items) {
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const totalDescontos = items.reduce((sum, item) => sum + item.desconto, 0);
  const totalImpostos = items.reduce((sum, item) => {
    const imposto = (item.total * item.imposto) / 100;
    return sum + imposto;
  }, 0);
  const totalGeral = subtotal - totalDescontos + totalImpostos;
  
  return {
    subtotal: subtotal,
    descontos: totalDescontos,
    impostos: totalImpostos,
    totalGeral: totalGeral
  };
}

/**
 * Gera documento de Ordem de Compra em formato estruturado
 */
function generatePurchaseOrderDocument(data) {
  const {
    dealId,
    dealTitle,
    quoteId,
    quoteTitle,
    ordemCompra,
    cliente,
    contato,
    fornecedor,
    itens,
    dataGeracao
  } = data;
  
  const totais = calculateTotals(itens);
  
  const ocNumber = ordemCompra || `OC-${dealId}-${Date.now()}`;
  const dataOC = formatDate(dataGeracao || new Date().toISOString());
  
  const document = {
    // Cabeçalho
    cabecalho: {
      numeroOC: ocNumber,
      data: dataOC,
      referenciaNegocio: `Negócio #${dealId} - ${dealTitle || ''}`,
      referenciaProposta: quoteId ? `Proposta #${quoteId} - ${quoteTitle || ''}` : ''
    },
    
    // Cliente
    cliente: cliente || {
      razaoSocial: 'DADOS PENDENTES',
      nomeFantasia: '',
      cnpj: '',
      ie: '',
      endereco: {},
      contato: {}
    },
    
    // Contato
    contato: contato || null,
    
    // Fornecedor
    fornecedor: fornecedor || {
      razaoSocial: 'DADOS PENDENTES',
      nomeFantasia: '',
      cnpj: '',
      endereco: {},
      contato: {}
    },
    
    // Itens
    itens: itens || [],
    
    // Totais
    totais: totais,
    
    // Observações
    observacoes: ''
  };
  
  return document;
}

/**
 * Gera documento de Ordem de Serviço em formato estruturado
 */
function generateServiceOrderDocument(data) {
  const {
    dealId,
    dealTitle,
    quoteId,
    quoteTitle,
    ordemServico,
    cliente,
    contato,
    fornecedor,
    itens,
    dataGeracao
  } = data;
  
  const totais = calculateTotals(itens);
  
  const osNumber = ordemServico || `OS-${dealId}-${Date.now()}`;
  const dataOS = formatDate(dataGeracao || new Date().toISOString());
  
  const document = {
    // Cabeçalho
    cabecalho: {
      numeroOS: osNumber,
      data: dataOS,
      referenciaNegocio: `Negócio #${dealId} - ${dealTitle || ''}`,
      referenciaProposta: quoteId ? `Proposta #${quoteId} - ${quoteTitle || ''}` : ''
    },
    
    // Cliente
    cliente: cliente || {
      razaoSocial: 'DADOS PENDENTES',
      nomeFantasia: '',
      cnpj: '',
      ie: '',
      endereco: {},
      contato: {}
    },
    
    // Contato
    contato: contato || null,
    
    // Fornecedor (Interatell)
    fornecedor: fornecedor || {
      razaoSocial: 'Interatell Tecnologia Ltda',
      nomeFantasia: 'Interatell',
      cnpj: '',
      endereco: {
        cidade: 'Barueri',
        estado: 'SP'
      },
      contato: {}
    },
    
    // Itens (Serviços Interatell)
    itens: itens || [],
    
    // Totais
    totais: totais,
    
    // Observações
    observacoes: 'Serviços prestados pela Interatell'
  };
  
  return document;
}

/**
 * Valida se os dados estão completos para gerar OC
 */
function validateOCData(document) {
  const errors = [];
  
  if (!document.cliente || !document.cliente.razaoSocial) {
    errors.push('Cliente: razão social ausente');
  }
  
  if (!document.fornecedor || !document.fornecedor.razaoSocial) {
    errors.push('Fornecedor: razão social ausente');
  }
  
  if (!document.itens || document.itens.length === 0) {
    errors.push('Itens: nenhum item encontrado');
  }
  
  return {
    isValid: errors.length === 0,
    errors: errors
  };
}

// ============================================================
// SALVAR CLIENTE E FORNECEDOR NA LISTA
// ============================================================

/**
 * Salva ou atualiza cliente e fornecedor na lista para uma proposta
 */
async function saveClientSupplierToList(quoteId, cliente, fornecedor) {
  if (!quoteId) {
    logError('quoteId não fornecido para salvar cliente/fornecedor');
    return false;
  }
  
  try {
    // Usar a lista de produtos (LIST_ID 55) ou criar uma nova lista específica
    // Por enquanto, vamos usar a lista 55 e criar um registro especial
    const listId = OC_AUTOMATION_CONFIG.LIST_ID_PRODUCTOS || 55;
    const F = window.LIST_FIELD_CODES || {};
    const QUOTE_FIELD = F["QUOTE"] || F["QUOTE_ID"];
    
    if (!QUOTE_FIELD) {
      logError('Campo QUOTE não encontrado na lista');
      return false;
    }
    
    // Buscar se já existe registro para este QUOTE_ID
    const existing = await promisifyBX24('lists.element.get', {
      IBLOCK_TYPE_ID: 'lists',
      IBLOCK_ID: listId,
      FILTER: {
        [QUOTE_FIELD]: Number(quoteId)
      },
      order: { ID: 'DESC' }
    });
    
    const elements = Array.isArray(existing) ? existing : (existing?.elements || []);
    
    // Preparar dados do cliente e fornecedor
    const clienteText = cliente ? JSON.stringify({
      id: cliente.id,
      razaoSocial: cliente.razaoSocial,
      nomeFantasia: cliente.nomeFantasia,
      cnpj: cliente.cnpj,
      ie: cliente.ie,
      endereco: cliente.endereco,
      contato: cliente.contato
    }, null, 2) : '';
    
    const fornecedorText = fornecedor ? JSON.stringify({
      razaoSocial: fornecedor.razaoSocial,
      nomeFantasia: fornecedor.nomeFantasia,
      cnpj: fornecedor.cnpj,
      endereco: fornecedor.endereco,
      contato: fornecedor.contato
    }, null, 2) : '';
    
    // Criar ou atualizar registro
    const fields = {
      NAME: `Cliente/Fornecedor - Proposta #${quoteId}`,
      [QUOTE_FIELD]: Number(quoteId)
    };
    
    // Adicionar campos de cliente/fornecedor se existirem na lista
    // Por enquanto, vamos salvar em um campo de texto ou criar um registro especial
    // TODO: Criar campos específicos na lista para CLIENTE e FORNECEDOR
    
    if (elements.length > 0) {
      // Atualizar registro existente
      const elementId = elements[0].ID;
      log(`Atualizando registro de cliente/fornecedor (ID: ${elementId}) para proposta #${quoteId}`);
      
      await promisifyBX24('lists.element.update', {
        IBLOCK_TYPE_ID: 'lists',
        IBLOCK_ID: listId,
        ELEMENT_ID: elementId,
        FIELDS: fields
      });
      
      logSuccess(`Cliente/Fornecedor atualizado na lista para proposta #${quoteId}`);
    } else {
      // Criar novo registro
      log(`Criando novo registro de cliente/fornecedor para proposta #${quoteId}`);
      
      const elementCode = `cliente_fornecedor_quote_${quoteId}_${Date.now()}`;
      
      await promisifyBX24('lists.element.add', {
        IBLOCK_TYPE_ID: 'lists',
        IBLOCK_ID: listId,
        ELEMENT_CODE: elementCode,
        FIELDS: fields
      });
      
      logSuccess(`Cliente/Fornecedor salvo na lista para proposta #${quoteId}`);
    }
    
    // Log dos dados salvos
    log('Dados do cliente:', clienteText);
    log('Dados do fornecedor:', fornecedorText);
    
    return true;
  } catch (error) {
    logError(`Erro ao salvar cliente/fornecedor na lista para proposta #${quoteId}`, error);
    return false;
  }
}

// ============================================================
// SALVAR CAMPOS CUSTOMIZADOS NO NEGÓCIO
// ============================================================

/**
 * Salva campo customizado no negócio
 */
async function updateDealCustomField(dealId, fieldCode, value) {
  if (!dealId || !fieldCode) {
    logError('dealId ou fieldCode não fornecido');
    return false;
  }
  
  try {
    log(`Atualizando campo ${fieldCode} do negócio #${dealId} com valor: ${value}`);
    
    await promisifyBX24('crm.deal.update', {
      id: Number(dealId),
      fields: {
        [fieldCode]: value
      }
    });
    
    logSuccess(`Campo ${fieldCode} atualizado com sucesso`);
    return true;
  } catch (error) {
    logError(`Erro ao atualizar campo ${fieldCode} do negócio #${dealId}`, error);
    return false;
  }
}

/**
 * Converte documento para texto formatado (para salvar em campo de texto)
 */
function documentToText(document, type = 'OC') {
  const lines = [];
  
  if (type === 'OC') {
    lines.push('═══════════════════════════════════════════════════════');
    lines.push('ORDEM DE COMPRA');
    lines.push('═══════════════════════════════════════════════════════');
    lines.push(`Número: ${document.cabecalho.numeroOC}`);
    lines.push(`Data: ${document.cabecalho.data}`);
    lines.push(`Referência Negócio: ${document.cabecalho.referenciaNegocio}`);
    if (document.cabecalho.referenciaProposta) {
      lines.push(`Referência Proposta: ${document.cabecalho.referenciaProposta}`);
    }
  } else {
    lines.push('═══════════════════════════════════════════════════════');
    lines.push('ORDEM DE SERVIÇO');
    lines.push('═══════════════════════════════════════════════════════');
    lines.push(`Número: ${document.cabecalho.numeroOS}`);
    lines.push(`Data: ${document.cabecalho.data}`);
    lines.push(`Referência Negócio: ${document.cabecalho.referenciaNegocio}`);
    if (document.cabecalho.referenciaProposta) {
      lines.push(`Referência Proposta: ${document.cabecalho.referenciaProposta}`);
    }
  }
  
  lines.push('');
  lines.push('CLIENTE:');
  lines.push(`Razão Social: ${document.cliente.razaoSocial || '—'}`);
  if (document.cliente.nomeFantasia) {
    lines.push(`Nome Fantasia: ${document.cliente.nomeFantasia}`);
  }
  if (document.cliente.cnpj) {
    lines.push(`CNPJ: ${document.cliente.cnpj}`);
  }
  if (document.cliente.ie) {
    lines.push(`IE: ${document.cliente.ie}`);
  }
  
  lines.push('');
  lines.push('ITENS:');
  document.itens.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.descricao || '—'}`);
    lines.push(`   Quantidade: ${item.quantidade} ${item.unidade}`);
    lines.push(`   Valor Unitário: ${item.moeda} ${item.valorUnitario.toFixed(2)}`);
    lines.push(`   Total: ${item.moeda} ${item.total.toFixed(2)}`);
  });
  
  lines.push('');
  lines.push('TOTAIS:');
  lines.push(`Subtotal: ${document.totais.subtotal.toFixed(2)}`);
  if (document.totais.descontos > 0) {
    lines.push(`Descontos: ${document.totais.descontos.toFixed(2)}`);
  }
  if (document.totais.impostos > 0) {
    lines.push(`Impostos: ${document.totais.impostos.toFixed(2)}`);
  }
  lines.push(`Total Geral: ${document.totais.totalGeral.toFixed(2)}`);
  
  if (document.observacoes) {
    lines.push('');
    lines.push('OBSERVAÇÕES:');
    lines.push(document.observacoes);
  }
  
  return lines.join('\n');
}

// ============================================================
// PROCESSAR NEGÓCIO E GERAR OC
// ============================================================

/**
 * Processa um negócio e gera OC se aplicável
 */
async function processDealForOC(deal) {
  const dealId = deal.ID;
  const dealTitle = deal.TITLE || '';
  
  log(`\n═══════════════════════════════════════════════════════`);
  log(`Processando negócio #${dealId}: ${dealTitle}`);
  log(`═══════════════════════════════════════════════════════`);
  
  try {
    // 1. Verificar se tem proposta relacionada
    const proposal = await findRelatedProposal(dealId);
    
    if (!proposal) {
      log(`Negócio #${dealId} não tem proposta relacionada - PULADO`);
      return {
        dealId: dealId,
        status: 'skipped',
        reason: 'Sem proposta relacionada'
      };
    }
    
    logSuccess(`Proposta encontrada: ${proposal.type} #${proposal.id}`);
    
    // 2. Buscar número da proposta do campo customizado
    const proposalNumber = await getProposalNumberFromDeal(dealId);
    
    if (proposalNumber) {
      log(`Número da proposta encontrado no campo: ${proposalNumber}`);
      // Encontrar versão correta baseada no número da proposta
      const correctVersion = await findCorrectVersion(dealId, proposalNumber);
      if (correctVersion && correctVersion.id !== proposal.id) {
        log(`Versão correta encontrada: Quote #${correctVersion.id} (versão ${correctVersion.versao || 'N/A'})`);
        // Atualizar proposal com a versão correta
        proposal.id = correctVersion.id;
        proposal.title = correctVersion.title;
        proposal.versao = correctVersion.versao;
      }
    }
    
    // 3. Ler campos do negócio
    const ordemCompra = unwrapBxValue(deal[OC_AUTOMATION_CONFIG.FIELD_ORDEM_COMPRA]);
    const ordemServico = unwrapBxValue(deal[OC_AUTOMATION_CONFIG.FIELD_ORDEM_SERVICO]);
    
    log(`Ordem de Compra: ${ordemCompra || '(não preenchido)'}`);
    log(`Ordem de Serviço: ${ordemServico || '(não preenchido)'}`);
    
    // 4. Extrair dados do cliente
    const cliente = await extractClientData(deal.COMPANY_ID);
    
    // 5. Extrair dados do contato
    const contato = await extractContactData(deal.CONTACT_ID);
    
    // 6. Extrair dados do fornecedor
    const fornecedor = await extractSupplierData(dealId, proposal.id);
    
    // 7. Salvar cliente e fornecedor na lista
    if (cliente && fornecedor) {
      await saveClientSupplierToList(proposal.id, cliente, fornecedor);
    } else {
      log('Cliente ou fornecedor não encontrado, não será salvo na lista');
    }
    
    // 8. Extrair itens da proposta (separados por tipo)
    const { produtos, servicos } = await extractProposalItems(proposal.id);
    
    const result = {
      dealId: dealId,
      status: 'success',
      referenciaProposta: proposal.id,
      cliente: cliente,
      fornecedor: fornecedor,
      produtos: produtos,
      servicos: servicos
    };
    
    // 9. Processar PRODUTOS - Gerar OC
    if (produtos && produtos.length > 0) {
      log(`\n📦 Processando ${produtos.length} produtos para gerar OC...`);
      
      const ocData = {
        dealId: dealId,
        dealTitle: dealTitle,
        quoteId: proposal.id,
        quoteTitle: proposal.title,
        ordemCompra: ordemCompra,
        cliente: cliente,
        contato: contato,
        fornecedor: fornecedor,
        itens: produtos,
        dataGeracao: new Date().toISOString()
      };
      
      const ocDocument = generatePurchaseOrderDocument(ocData);
      const validation = validateOCData(ocDocument);
      
      if (!validation.isValid) {
        logError(`Dados incompletos para gerar OC:`, validation.errors);
        result.ocStatus = 'error';
        result.ocErrors = validation.errors;
      } else {
        // Salvar número da OC no campo customizado
        const ocNumber = ocDocument.cabecalho.numeroOC;
        const saved = await updateDealCustomField(
          dealId,
          OC_AUTOMATION_CONFIG.FIELD_ORDEM_COMPRA,
          ocNumber
        );
        
        if (saved) {
          logSuccess(`OC gerada e salva: ${ocNumber}`);
          result.ocNumber = ocNumber;
          result.ocDocument = ocDocument;
          result.ocTotais = ocDocument.totais;
        } else {
          logError(`OC gerada mas não foi possível salvar no campo`);
          result.ocStatus = 'warning';
          result.ocNumber = ocNumber;
          result.ocDocument = ocDocument;
        }
      }
    } else {
      log('Nenhum produto encontrado - OC não será gerada');
    }
    
    // 10. Processar SERVIÇOS INTERATELL - Gerar OS
    if (servicos && servicos.length > 0) {
      log(`\n🔧 Processando ${servicos.length} serviços Interatell para gerar OS...`);
      
      const osData = {
        dealId: dealId,
        dealTitle: dealTitle,
        quoteId: proposal.id,
        quoteTitle: proposal.title,
        ordemServico: ordemServico,
        cliente: cliente,
        contato: contato,
        fornecedor: fornecedor,
        itens: servicos,
        dataGeracao: new Date().toISOString()
      };
      
      const osDocument = generateServiceOrderDocument(osData);
      const validation = validateOCData(osDocument);
      
      if (!validation.isValid) {
        logError(`Dados incompletos para gerar OS:`, validation.errors);
        result.osStatus = 'error';
        result.osErrors = validation.errors;
      } else {
        // Salvar documento de OS no campo customizado (como texto)
        const osText = documentToText(osDocument, 'OS');
        const osNumber = osDocument.cabecalho.numeroOS;
        
        // Salvar número da OS e documento completo no campo
        const osValue = `${osNumber}\n\n${osText}`;
        const saved = await updateDealCustomField(
          dealId,
          OC_AUTOMATION_CONFIG.FIELD_ORDEM_SERVICO,
          osValue
        );
        
        if (saved) {
          logSuccess(`OS gerada e salva: ${osNumber}`);
          result.osNumber = osNumber;
          result.osDocument = osDocument;
          result.osTotais = osDocument.totais;
        } else {
          logError(`OS gerada mas não foi possível salvar no campo`);
          result.osStatus = 'warning';
          result.osNumber = osNumber;
          result.osDocument = osDocument;
        }
      }
    } else {
      log('Nenhum serviço Interatell encontrado - OS não será gerada');
    }
    
    // Verificar se pelo menos um documento foi gerado
    if (!result.ocNumber && !result.osNumber) {
      result.status = 'warning';
      result.reason = 'Nenhum documento gerado (sem produtos ou serviços)';
    }
    
    logSuccess(`Processamento concluído para negócio #${dealId}`);
    
    return result;
    
  } catch (error) {
    logError(`Erro ao processar negócio #${dealId}`, error);
    return {
      dealId: dealId,
      status: 'error',
      reason: error.message || 'Erro desconhecido',
      error: error
    };
  }
}

// ============================================================
// FUNÇÃO PRINCIPAL
// ============================================================

/**
 * Função principal: processa todos os negócios no stage e gera OCs
 */
async function runOCAutomation() {
  log('\n╔═══════════════════════════════════════════════════════╗');
  log('║  AGENTE DE AUTOMAÇÃO - ORDEM DE COMPRA                ║');
  log('╚═══════════════════════════════════════════════════════╝\n');
  
  const startTime = Date.now();
  
  try {
    // 1. Buscar negócios no stage
    const deals = await fetchDealsInStage();
    
    if (deals.length === 0) {
      log('Nenhum negócio encontrado no stage DT129_13:NEW');
      return {
        total: 0,
        processed: 0,
        success: 0,
        skipped: 0,
        errors: 0,
        results: []
      };
    }
    
    log(`\nTotal de negócios encontrados: ${deals.length}\n`);
    
    // 2. Processar cada negócio
    const results = [];
    let successCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    
    for (const deal of deals) {
      const result = await processDealForOC(deal);
      results.push(result);
      
      if (result.status === 'success') {
        successCount++;
      } else if (result.status === 'skipped') {
        skippedCount++;
      } else {
        errorCount++;
      }
    }
    
    // 3. Resumo final
    const endTime = Date.now();
    const duration = ((endTime - startTime) / 1000).toFixed(2);
    
    log('\n╔═══════════════════════════════════════════════════════╗');
    log('║  RESUMO FINAL                                         ║');
    log('╚═══════════════════════════════════════════════════════╝');
    log(`Total de negócios: ${deals.length}`);
    log(`✅ OCs geradas com sucesso: ${successCount}`);
    log(`⏭️  Negócios pulados: ${skippedCount}`);
    log(`❌ Erros: ${errorCount}`);
    log(`⏱️  Tempo de execução: ${duration}s\n`);
    
    return {
      total: deals.length,
      processed: deals.length,
      success: successCount,
      skipped: skippedCount,
      errors: errorCount,
      results: results,
      duration: duration
    };
    
  } catch (error) {
    logError('Erro fatal na automação', error);
    return {
      total: 0,
      processed: 0,
      success: 0,
      skipped: 0,
      errors: 1,
      results: [],
      error: error.message
    };
  }
}

// ============================================================
// EXPORTAR FUNÇÕES GLOBAIS
// ============================================================

// Expor função principal globalmente
window.runOCAutomation = runOCAutomation;
window.processDealForOC = processDealForOC;

// Expor para uso em console
if (typeof window !== 'undefined') {
  window.OCAutomation = {
    run: runOCAutomation,
    processDeal: processDealForOC,
    config: OC_AUTOMATION_CONFIG
  };
}

log('Agente de Automação de OC carregado. Use window.runOCAutomation() para executar.');
