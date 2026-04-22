'use strict';
const { formatCurrency, formatDate, safeValue } = require('./utils');

/**
 * Mapeamento de campos Bitrix -> template
 * Ajuste aqui conforme os campos do seu portal Bitrix
 */
const BITRIX_FIELDS = {
  deal: {
    proposalNumber: 'ID',
    date: 'DATE_CREATE',
    validity: 'UF_CRM_VALIDADE',
    sellerId: 'ASSIGNED_BY_ID',
  },
  company: {
    name: 'TITLE',
    document: 'UF_CRM_CNPJ',
    contatoEmpresa: 'UF_CRM_1776833761',
  },
  contact: {
    name: 'NAME',
    lastName: 'LAST_NAME',
  },
};

/**
 * Configuração da classificação produto vs serviço.
 * Ajuste conforme seu portal Bitrix. Alguns portais usam tudo como product rows.
 */
const CLASSIFICATION = {
  /** Código ou descrição começa com "srv" = serviço (para teste) */
  serviceStartsWithSrv: true,
  /** TYPE_ID: 1 = produto, 2 = serviço (Bitrix catalog) */
  byTypeId: true,
  /** Lista de IDs de produto que são serviços */
  serviceProductIds: [],
  /** Lista de IDs de seção/categoria que indicam serviço */
  serviceSectionIds: [],
  /** Regex no nome/descrição para identificar serviço */
  serviceNamePattern: null,
  /** Palavras-chave no nome/código que indicam serviço (fallback) */
  serviceKeywords: ['serviço', 'service', 'srv', 'suporte', 'implantação', 'consultoria', 'manutenção'],
  /** Campo "tipo do part number" (UF_CRM_XXX) - desativado para teste */
  partNumberTypeField: null,
  servicePartNumberTypeValues: [],
  /** Campo customizado alternativo (UF_CRM_XXX) que indica tipo */
  customTypeField: null,
  /** Fallback: se não classificar, considerar como produto */
  fallbackToProduct: true,
};

function bitrixFieldScalar(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val).trim();
  if (typeof val === 'object' && !Array.isArray(val)) {
    if (val.FORMATTED_VALUE != null && String(val.FORMATTED_VALUE).trim() !== '') {
      return String(val.FORMATTED_VALUE).trim();
    }
    if (val.VALUE != null) return String(val.VALUE).trim();
    if (val.value != null) return String(val.value).trim();
  }
  if (Array.isArray(val) && val.length > 0) return bitrixFieldScalar(val[0]);
  return '';
}

/**
 * Normaliza uma product row do Bitrix em objeto padronizado
 */
function normalizeProductRow(row) {
  if (!row || typeof row !== 'object') return null;

  const quantity = Number(row.QUANTITY ?? row.quantity ?? 0) || 0;
  const price = Number(row.PRICE ?? row.price ?? 0) || 0;
  const discount = Number(row.DISCOUNT_SUM ?? row.discount ?? 0) || 0;
  const tax = Number(row.TAX_RATE ?? row.tax ?? 0) || 0;
  const total = quantity * price - discount;

  return {
    id: row.ID ?? row.id ?? null,
    productId: row.PRODUCT_ID ?? row.productId ?? null,
    code: safeValue(row.XML_ID ?? row.xmlId ?? row.PRODUCT_ID ?? row.ID ?? '', ''),
    sku: safeValue(row.XML_ID ?? row.xmlId ?? row.SKU ?? row.sku ?? row.PRODUCT_ID ?? row.ID ?? '', ''),
    partNumber: safeValue(
      row.PART_NUMBER ?? row.partNumber ?? row.PARTNUMBER ?? row.CODE ?? row.code ?? '',
      ''
    ),
    description: safeValue(
      row.detailText ??
        row.DETAIL_TEXT ??
        row.DESCRIPTION ??
        row.description ??
        row.PREVIEW_TEXT ??
        row.previewText ??
        row.PRODUCT_NAME ??
        row.productName ??
        row.NAME ??
        row.name ??
        '',
      ''
    ),
    qty: quantity,
    unitPrice: price,
    discount,
    tax,
    total,
    billing: safeValue(row.BILLING ?? row.billing ?? row.FATURAMENTO ?? row.faturamento ?? '', ''),
    deliveryDeadline: safeValue(row.DELIVERY_DEADLINE ?? row.deliveryDeadline ?? row.PRAZO_ENTREGA ?? row.prazoEntrega ?? '', ''),
    raw: row,
  };
}

/**
 * Identifica se a linha é um serviço.
 * Ajuste a lógica em CLASSIFICATION conforme seu portal.
 */
function isService(row) {
  if (!row) return false;

  const normalized = normalizeProductRow(row);
  const r = normalized?.raw ?? row;

  // Código ou descrição começa com "srv" = serviço (verifica todos os campos possíveis)
  if (CLASSIFICATION.serviceStartsWithSrv) {
    const checkStartsWithSrv = (val) => {
      if (val == null) return false;
      const s = String(val).toLowerCase().trim();
      return s.startsWith('srv');
    };
    const code = r.XML_ID ?? r.xmlId ?? r.CODE ?? r.code ?? r.PRODUCT_XML_ID ?? '';
    const desc = r.PRODUCT_NAME ?? r.NAME ?? r.productName ?? r.name ?? '';
    if (checkStartsWithSrv(code) || checkStartsWithSrv(desc)) return true;
    // Fallback: percorre todos os valores string do row (Bitrix pode usar outros nomes de campo)
    for (const val of Object.values(r)) {
      if (typeof val === 'string' && checkStartsWithSrv(val)) return true;
    }
  }

  if (CLASSIFICATION.byTypeId) {
    const typeId = r.TYPE_ID ?? r.typeId ?? r.TYPE ?? r.type;
    if (typeId === 2 || typeId === '2') return true;
  }

  if (CLASSIFICATION.serviceProductIds?.length) {
    const productId = r.PRODUCT_ID ?? r.productId;
    if (productId != null && CLASSIFICATION.serviceProductIds.includes(Number(productId))) {
      return true;
    }
  }

  if (CLASSIFICATION.serviceSectionIds?.length) {
    const sectionId = r.SECTION_ID ?? r.sectionId;
    if (sectionId != null && CLASSIFICATION.serviceSectionIds.includes(Number(sectionId))) {
      return true;
    }
  }

  if (CLASSIFICATION.customTypeField) {
    const val = r[CLASSIFICATION.customTypeField];
    if (val != null && String(val).toLowerCase() === 'service') return true;
  }

  const name = (r.PRODUCT_NAME ?? r.NAME ?? r.productName ?? r.name ?? '').toLowerCase();
  if (CLASSIFICATION.serviceNamePattern && CLASSIFICATION.serviceNamePattern.test(name)) {
    return true;
  }
  if (CLASSIFICATION.serviceKeywords?.length) {
    if (CLASSIFICATION.serviceKeywords.some((kw) => name.includes(kw.toLowerCase()))) {
      return true;
    }
  }

  return false;
}

/**
 * Identifica se a linha é um produto (não serviço)
 */
function isProduct(row) {
  return !isService(row);
}

/**
 * Formata item normalizado para o template
 * @param {Object} normalized - Item normalizado
 * @param {number} [index] - Índice (1-based) para contagem no template
 */
function formatItemForTemplate(normalized, index) {
  if (!normalized) return null;
  const idx = index ?? 0;
  return {
    index: String(idx),
    itemNumber: String(idx),
    sku: safeValue(normalized.sku ?? normalized.code),
    partNumber: safeValue(normalized.partNumber),
    code: safeValue(normalized.sku ?? normalized.code),
    description: safeValue(normalized.description),
    qty: normalized.qty,
    unitPrice: formatCurrency(normalized.unitPrice),
    total: formatCurrency(normalized.total),
    billing: safeValue(normalized.billing),
    faturamento: safeValue(normalized.billing),
    deliveryDeadline: safeValue(normalized.deliveryDeadline),
  };
}

/**
 * Transforma dados brutos do Bitrix em JSON para o template
 */
function mapBitrixToTemplate(rawData) {
  const { deal, company, contact, dealProductRows } = rawData;

  const rows = Array.isArray(dealProductRows) ? dealProductRows : [];
  const normalized = rows.map(normalizeProductRow).filter(Boolean);

  const productRows = normalized.filter(isProduct);
  const serviceRows = normalized.filter(isService);

  const productsFormatted = productRows.map((r, i) => formatItemForTemplate(r, i + 1)).filter(Boolean);
  const servicesFormatted = serviceRows.map((r, i) => formatItemForTemplate(r, i + 1)).filter(Boolean);

  const productsTotal = productRows.reduce((sum, r) => sum + (r.total ?? 0), 0);
  const servicesTotal = serviceRows.reduce((sum, r) => sum + (r.total ?? 0), 0);
  const grandTotal = productsTotal + servicesTotal;

  const clientName = company?.[BITRIX_FIELDS.company.name] ?? contact?.[BITRIX_FIELDS.contact.name] ?? '';
  const contactLastName = contact?.[BITRIX_FIELDS.contact.lastName] ?? '';
  const fullClientName = [clientName, contactLastName].filter(Boolean).join(' ') || 'Cliente';

  const proposalNumber = deal?.[BITRIX_FIELDS.deal.proposalNumber] ?? '';
  const dateValue = deal?.[BITRIX_FIELDS.deal.date] ?? new Date();
  const validityValue = deal?.[BITRIX_FIELDS.deal.validity] ?? '15 dias';

  const versioning = Array.isArray(rawData.versioning) ? rawData.versioning.map((v) => {
    const versionDate = formatDate(v.versionDate ?? v.dataVersao);
    const version = safeValue(v.version ?? v.versao);
    const versionChange = safeValue(v.versionChange ?? v.alteracao ?? v.alteracaoVersao);
    const responsible = safeValue(v.responsible ?? v.responsavel ?? v.author ?? v.autor, rawData.responsible ?? rawData.responsavel ?? '');
    return {
      versionDate,
      version,
      versionChange,
      responsible,
      dataVersao: versionDate,
      versao: version,
      alteracao: versionChange,
      autor: responsible,
    };
  }) : [];

  const contactNameFallback = [contact?.[BITRIX_FIELDS.contact.name], contact?.[BITRIX_FIELDS.contact.lastName]]
    .filter(Boolean)
    .join(' ')
    .trim();
  const companyContactResolved = safeValue(
    rawData.companyContact
      ?? rawData.contatoEmpresa
      ?? bitrixFieldScalar(company?.[BITRIX_FIELDS.company.contatoEmpresa])
      ?? contactNameFallback
      ?? contact?.NAME
      ?? '',
    ''
  );

  return {
    proposalNumber: safeValue(
      proposalNumber,
      `PROP-${new Date().getFullYear()}-${String(deal?.ID ?? '').padStart(3, '0')}`
    ),
    companyName: safeValue(fullClientName, 'Cliente'),
    clientName: safeValue(fullClientName, 'Cliente'),
    business: safeValue(rawData.business ?? rawData.negocio ?? company?.UF_CRM_NEGOCIO ?? ''),
    companyContact: companyContactResolved,
    contato: companyContactResolved,
    responsible: safeValue(rawData.responsible ?? rawData.responsavel ?? ''),
    responsibleEmail: safeValue(rawData.responsibleEmail ?? rawData.emailResponsavel ?? ''),
    responsiblePhone: safeValue(rawData.responsiblePhone ?? rawData.telefoneResponsavel ?? ''),
    responsibleExtension: safeValue(rawData.responsibleExtension ?? rawData.ramalResponsavel ?? ''),
    engineerName: safeValue(rawData.engineerName ?? rawData.engenheiroResponsavel ?? ''),
    engineerEmail: safeValue(rawData.engineerEmail ?? rawData.emailEng ?? ''),
    engineerPhone: safeValue(rawData.engineerPhone ?? rawData.telefoneEng ?? ''),
    engineerExtension: safeValue(rawData.engineerExtension ?? rawData.ramalEng ?? ''),
    supervisorName: safeValue(rawData.supervisorName ?? rawData.supervisorResponsavel ?? ''),
    supervisorEmail: safeValue(rawData.supervisorEmail ?? rawData.emailSupervisor ?? ''),
    supervisorPhone: safeValue(rawData.supervisorPhone ?? rawData.telefoneSupervisor ?? ''),
    supervisorExtension: safeValue(rawData.supervisorExtension ?? rawData.ramalSupervisor ?? ''),
    companyDocument: safeValue(rawData.companyDocument ?? rawData.cnpj ?? rawData.companyCnpj ?? rawData.documento ?? company?.[BITRIX_FIELDS.company.document], ''),
    date: formatDate(dateValue),
    sellerName: safeValue(deal?.ASSIGNED_BY_NAME ?? deal?.assignedByName ?? 'Vendedor', 'Vendedor'),
    validity: safeValue(validityValue, '15 dias'),
    versioning,
    versionDate: versioning[0]?.versionDate ?? '',
    version: versioning[0]?.version ?? '',
    versionChange: versioning[0]?.versionChange ?? '',
    dataVersao: versioning[0]?.versionDate ?? '',
    versao: versioning[0]?.version ?? '',
    alteracao: versioning[0]?.versionChange ?? '',
    products: productsFormatted,
    services: servicesFormatted,
    productsTotal: formatCurrency(productsTotal),
    servicesTotal: formatCurrency(servicesTotal),
    grandTotal: formatCurrency(grandTotal),
    objective: safeValue(rawData.objective ?? rawData.objetivo ?? ''),
    companyIe: safeValue(
      rawData.companyIe ?? rawData.CompanyIE ?? rawData.ie ?? rawData.IE ?? ''
    ),
    paymentMethod: safeValue(rawData.paymentMethod ?? rawData.formaPagamento ?? ''),
    companyAddress: safeValue(rawData.companyAddress ?? rawData.enderecoEmpresa ?? rawData.endereco ?? company?.ADDRESS ?? ''),
    deliveryAddress: safeValue(rawData.deliveryAddress ?? rawData.enderecoEntrega ?? ''),
    billingAddress: safeValue(rawData.billingAddress ?? rawData.enderecoFaturamento ?? ''),
    supplierName: safeValue(
      rawData.supplierName ?? rawData.fornecedorDistribuidor ?? rawData.distributor ?? ''
    ),
    deliveryDeadline: safeValue(rawData.deliveryDeadline ?? rawData.prazoEntrega, ''),
  };
}

/**
 * Identifica se item do payload é serviço.
 * Critério: SKU/código começa com "srv" OU type/tipoProduto indica serviço.
 * Se tipoProduto/tipo for "produto"/"product", retorna false (é produto).
 */
function isPayloadItemService(item) {
  if (!item) return false;
  const tipo = String(
    item.type ?? item.tipo ?? item.tipoProduto ?? item.productType ?? item.TYPE_ID ?? item.typeId ?? ''
  ).toLowerCase().trim();
  if (tipo === 'produto' || tipo === 'product' || tipo === '1') return false;
  if (tipo === 'serviço' || tipo === 'servico' || tipo === 'service' || tipo === '2') return true;
  const sku = String(
    item.sku ?? item.code ?? item.xmlId ?? item.XML_ID ?? item.Sku ?? item.Code ?? ''
  ).toLowerCase().trim();
  if (sku.startsWith('srv')) return true;
  const desc = String(item.description ?? item.DESCRIPTION ?? item.name ?? item.NAME ?? '').toLowerCase();
  if (desc.startsWith('srv')) return true;
  return false;
}

/**
 * Normaliza payload externo para o formato do template.
 * Produtos = apenas itens que NÃO são serviço.
 * Serviços = apenas itens que SÃO serviço (sku começa com srv).
 */
function mapPayloadToTemplate(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Payload inválido');
  }

  let productsRaw = Array.isArray(payload.products) ? payload.products : [];
  let servicesRaw = Array.isArray(payload.services) ? payload.services : [];

  if (productsRaw.length === 0 && servicesRaw.length === 0 && Array.isArray(payload.items)) {
    productsRaw = payload.items;
  }

  // Itens em payload.services são sempre serviços (o caller já classificou)
  // Itens em payload.products que passam no critério de serviço também vão para services
  const products = productsRaw.filter((item) => !isPayloadItemService(item));
  const services = [
    ...servicesRaw,
    ...productsRaw.filter(isPayloadItemService),
  ];

  const formatItem = (item, index) => {
    const qty = Number(item.qty ?? 1) || 1;
    const unitPrice = Number(item.unitPrice ?? 0) || 0;
    const total = item.total != null ? Number(item.total) : qty * unitPrice;
    const sku = safeValue(item.sku ?? item.code, '');
    const idx = String(index ?? 0);
    return {
      index: idx,
      itemNumber: idx,
      sku,
      partNumber: safeValue(item.partNumber, ''),
      code: sku,
      description: safeValue(item.description, ''),
      qty,
      unitPrice: formatCurrency(unitPrice),
      total: formatCurrency(total),
      billing: safeValue(item.billing ?? item.faturamento, ''),
      faturamento: safeValue(item.billing ?? item.faturamento, ''),
      deliveryDeadline: safeValue(item.deliveryDeadline ?? item.prazoEntrega, ''),
      fornecedor: safeValue(
        item.fornecedor ?? item.FORNECEDOR ?? item.supplier ?? item.fornecedorLabel ?? ''
      ),
      ncm: safeValue(item.ncm ?? item.NCM, ''),
      origin: safeValue(item.origin ?? item.ORIGIN ?? item.origem ?? '', ''),
    };
  };

  const productsFormatted = products.map((item, i) => formatItem(item, i + 1)).filter((p) => p.code || p.description);
  const servicesFormatted = services.map((item, i) => formatItem(item, i + 1)).filter((s) => s.code || s.description);

  const deliveryDeadlineFromFirstRow =
    (productsFormatted[0] && String(productsFormatted[0].deliveryDeadline || '').trim()) ||
    (servicesFormatted[0] && String(servicesFormatted[0].deliveryDeadline || '').trim()) ||
    '';

  const productsTotal = products.reduce((sum, item) => {
    const qty = Number(item.qty ?? 1) || 1;
    const price = Number(item.unitPrice ?? 0) || 0;
    const total = item.total != null ? Number(item.total) : qty * price;
    return sum + total;
  }, 0);
  const servicesTotal = services.reduce((sum, item) => {
    const qty = Number(item.qty ?? 1) || 1;
    const price = Number(item.unitPrice ?? 0) || 0;
    const total = item.total != null ? Number(item.total) : qty * price;
    return sum + total;
  }, 0);

  const companyName = safeValue(payload.companyName ?? payload.clientName, 'Cliente');
  const sup = payload.supervisor && typeof payload.supervisor === 'object' ? payload.supervisor : {};
  const supervisorNameVal = safeValue(
    payload.supervisorName ?? payload.supervisorResponsavel ?? payload.supervisor ?? payload.nomeSupervisor ?? sup.name ?? sup.nome,
    ''
  );
  const supervisorEmailVal = safeValue(
    payload.supervisorEmail ?? payload.emailSupervisor ?? payload.emailSupervisorResponsavel ?? sup.email,
    ''
  );
  const supervisorPhoneVal = safeValue(
    payload.supervisorPhone ?? payload.telefoneSupervisor ?? payload.telefoneSupervisorResponsavel ?? sup.phone ?? sup.telefone,
    ''
  );
  const supervisorExtensionVal = safeValue(
    payload.supervisorExtension ?? payload.ramalSupervisor ?? payload.ramalSupervisorResponsavel ?? sup.extension ?? sup.ramal,
    ''
  );
  const versioning = Array.isArray(payload.versioning) ? payload.versioning.map((v) => {
    const versionDate = formatDate(v.versionDate ?? v.dataVersao ?? v.data);
    const version = safeValue(v.version ?? v.versao);
    const versionChange = safeValue(v.versionChange ?? v.alteracao ?? v.alteracaoVersao);
    const responsible = safeValue(v.responsible ?? v.responsavel ?? v.author ?? v.autor, payload.responsible ?? payload.responsavel ?? '');
    return {
      versionDate,
      version,
      versionChange,
      responsible,
      dataVersao: versionDate,
      versao: version,
      alteracao: versionChange,
      autor: responsible,
    };
  }) : [];

  const companyContactVal = safeValue(
    payload.companyContact ?? payload.contatoEmpresa ?? payload.contato,
    ''
  );

  const rootDeliveryDeadlineFromPayload = String(
    safeValue(payload.deliveryDeadline ?? payload.delivery_deadline)
  ).trim();
  const rootDeliveryDeadline = rootDeliveryDeadlineFromPayload || deliveryDeadlineFromFirstRow;

  return {
    proposalNumber: safeValue(payload.proposalNumber, `PROP-${new Date().getFullYear()}-001`),
    companyName,
    clientName: companyName,
    business: safeValue(payload.business ?? payload.negocio, ''),
    companyContact: companyContactVal,
    contato: companyContactVal,
    companyAddress: safeValue(payload.companyAddress ?? payload.enderecoEmpresa ?? payload.endereco, ''),
    responsible: safeValue(payload.responsible ?? payload.responsavel, ''),
    responsibleEmail: safeValue(payload.responsibleEmail ?? payload.emailResponsavel, ''),
    responsiblePhone: safeValue(payload.responsiblePhone ?? payload.telefoneResponsavel, ''),
    responsibleExtension: safeValue(payload.responsibleExtension ?? payload.ramalResponsavel, ''),
    engineerName: safeValue(payload.engineerName ?? payload.engenheiroResponsavel, ''),
    engineerEmail: safeValue(payload.engineerEmail ?? payload.emailEng, ''),
    engineerPhone: safeValue(payload.engineerPhone ?? payload.telefoneEng, ''),
    engineerExtension: safeValue(payload.engineerExtension ?? payload.ramalEng, ''),
    supervisorName: supervisorNameVal,
    supervisor: supervisorNameVal,
    supervisorEmail: supervisorEmailVal,
    supervisorPhone: supervisorPhoneVal,
    supervisorExtension: supervisorExtensionVal,
    companyDocument: safeValue(payload.companyDocument ?? payload.cnpj ?? payload.companyCnpj ?? payload.documento ?? '', ''),
    date: formatDate(payload.date ?? new Date()),
    sellerName: safeValue(payload.sellerName, 'Vendedor'),
    validity: safeValue(payload.validity, '15 dias'),
    versioning,
    versionDate: versioning[0]?.versionDate ?? '',
    version: versioning[0]?.version ?? '',
    versionChange: versioning[0]?.versionChange ?? '',
    dataVersao: versioning[0]?.versionDate ?? '',
    versao: versioning[0]?.version ?? '',
    alteracao: versioning[0]?.versionChange ?? '',
    products: productsFormatted,
    services: servicesFormatted,
    productsTotal: formatCurrency(productsTotal),
    servicesTotal: formatCurrency(servicesTotal),
    grandTotal: formatCurrency(productsTotal + servicesTotal),
    objective: safeValue(
      payload.objective ?? payload.objetivo ?? payload.ufCrmObjetivoProposta ?? payload.proposalObjective ?? ''
    ),
    companyIe: safeValue(
      payload.companyIe ?? payload.CompanyIE ?? payload.ie ?? payload.IE ?? ''
    ),
    paymentMethod: safeValue(payload.paymentMethod ?? payload.formaPagamento, ''),
    companyAddress: safeValue(payload.companyAddress ?? payload.enderecoEmpresa ?? payload.endereco, ''),
    deliveryAddress: safeValue(payload.deliveryAddress ?? payload.enderecoEntrega, ''),
    billingAddress: safeValue(payload.billingAddress ?? payload.enderecoFaturamento, ''),
    supplierName: safeValue(
      payload.supplierName ??
        payload.fornecedorDistribuidor ??
        payload.distributor ??
        payload.proposalSupplierLabel ??
        ''
    ),
    deliveryDeadline: rootDeliveryDeadline,
  };
}

/**
 * Dados mockados para teste sem Bitrix
 */
function getMockTemplateData(dealId = 123) {
  return {
    proposalNumber: `PROP-2026-${String(dealId).padStart(3, '0')}`,
    companyName: 'Empresa XPTO',
    clientName: 'Empresa XPTO',
    business: 'Tecnologia',
    companyContact: 'João Silva',
    contato: 'João Silva',
    responsible: 'Maria Santos',
    responsibleEmail: 'maria@empresa.com',
    responsiblePhone: '(11) 99999-9999',
    responsibleExtension: '123',
    engineerName: 'Carlos Engenheiro',
    engineerEmail: 'carlos@empresa.com',
    engineerPhone: '(11) 98888-8888',
    engineerExtension: '456',
    supervisorName: 'Ana Supervisor',
    supervisorEmail: 'ana@empresa.com',
    supervisorPhone: '(11) 97777-7777',
    supervisorExtension: '789',
    companyDocument: '12.345.678/0001-99',
    date: '2026-03-18',
    sellerName: 'Gustavo',
    validity: '15 dias',
    versioning: [
      { versionDate: '2026-03-18', version: '1.0', versionChange: 'Versão inicial' },
    ],
    products: [
      { index: 1, sku: 'HW-001', partNumber: 'PN-001', description: 'Firewall Fortinet 100F', qty: 2, unitPrice: 10000, billing: 'À vista', deliveryDeadline: '30 dias' },
      { index: 2, sku: 'SW-001', partNumber: 'PN-002', description: 'Switch Cisco', qty: 1, unitPrice: 5000, deliveryDeadline: '15 dias' },
    ],
    services: [
      { index: 1, sku: 'SRV-001', partNumber: 'PN-SRV-001', description: 'Implantação', qty: 1, unitPrice: 5000, billing: '30 dias', deliveryDeadline: '15 dias' },
    ],
    objective: 'Modernização da infraestrutura de TI',
    companyIe: '123.456.789.012',
    paymentMethod: 'Boleto em 3 parcelas',
    companyAddress: 'Av. Paulista, 1000 - São Paulo/SP',
    deliveryAddress: 'Rua Exemplo, 123 - São Paulo/SP',
    billingAddress: 'Rua Faturamento, 456 - São Paulo/SP',
    deliveryDeadline: '30 dias',
  };
}

module.exports = { mapBitrixToTemplate, mapPayloadToTemplate, getMockTemplateData, normalizeProductRow, isService, isProduct, CLASSIFICATION };
