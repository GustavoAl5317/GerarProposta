/* ============================================================
   proposalDocxGenerator.js
   Geração de propostas DOCX com tabelas dinâmicas via backend.
   Usa marcadores [[TABELA_PRODUTOS]] e [[TABELA_SERVICOS]].
   ============================================================ */

(function (global) {
  "use strict";

  const SCENARIO_PRODUTOS = "produtos";
  const SCENARIO_SERVICOS = "servicos";
  const SCENARIO_MISTO = "misto";

  /** Formata valor monetário completo (pronto para exibição no Word). Apenas BRL. */
  function formatMoneyValue(value) {
    const num = Number(value) || 0;
    const formatted = num
      .toFixed(2)
      .replace(/\./g, ",")
      .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return "R$ " + formatted;
  }

  /**
   * Formata prazo de entrega: "35 Dias" (backend envia pronto, sem concatenação no Word)
   */
  function formatDeadline(days) {
    if (days === undefined || days === null || days === "") return "";
    const n = Number(days);
    if (isNaN(n) || n < 0) return "";
    return n + " Dias";
  }

  /**
   * Prazo global para {deliveryDeadline} fora de loops — mesmo texto que nas linhas de produto/serviço (createDocumentWithProjectDocx / docs.js).
   */
  function formatPrazoEntregaRowStyle(values) {
    if (!values) return "";
    if (values.ufCrmPrazoDeEntrega == null || values.ufCrmPrazoDeEntrega === "") return "";
    const v = String(values.ufCrmPrazoDeEntrega).trim();
    return /dias?$/i.test(v) ? v : v + " dias";
  }

  /**
   * Texto seguro para exibição
   */
  function safeText(v) {
    return typeof window.normalizeTextValue === "function"
      ? window.normalizeTextValue(v)
      : String(v || "").trim();
  }

  /**
   * Nome do item (produto ou serviço)
   */
  function itemName(r) {
    return (
      safeText(r.NAME) ||
      safeText(r.DESCRIPTION) ||
      safeText(r.PARTNUMBER) ||
      safeText(r.PRODUCT_NAME) ||
      "Sem nome"
    );
  }

  /** Coluna descrição nas tabelas: não usar PARTNUMBER como texto de descrição. */
  function itemDescriptionForDoc(r) {
    if (!r) return "";
    const d = safeText(r.DESCRIPTION);
    if (d) return d;
    return safeText(r.NAME) || safeText(r.PRODUCT_NAME) || "";
  }

  function resolvePartNumberForRow(p) {
    if (!p) return "";
    const cf = global.PRODUCT_CUSTOM_FIELDS || {};
    let pn = safeText(p.PARTNUMBER);
    if (pn) return pn;
    if (cf.PARTNUMBER && p[cf.PARTNUMBER] != null && String(p[cf.PARTNUMBER]).length) {
      const raw = p[cf.PARTNUMBER];
      const u =
        typeof global.unwrapBxValue === "function"
          ? global.unwrapBxValue(raw)
          : raw;
      pn = safeText(u != null ? u : raw);
      if (pn) return pn;
    }
    const codeStr = safeText(p.CODE);
    const idStr = String(p.PRODUCT_ID || p.ID || "").trim();
    if (codeStr && (!idStr || codeStr !== idStr)) return codeStr;
    return safeText(p.XML_ID || p.PRODUCT_XML_ID || p.productXmlId || p.xmlId);
  }

  /**
   * Classifica o cenário da proposta com base em produtos e serviços.
   * Regras:
   * - somente produtos (HW/SW/LC/ST) -> SCENARIO_PRODUTOS
   * - somente serviços (SRV, catálogo, manuais) -> SCENARIO_SERVICOS
   * - produtos + serviços -> SCENARIO_MISTO
   *
   * @param {Object} selectedProducts - { [id]: produto }
   * @param {Object} selectedServices - { [id]: serviço }
   * @param {Array} manualServices - serviços manuais
   * @param {Function} isRealProductItem - (item) => boolean
   * @param {Function} looksLikeServiceItem - (item) => boolean
   * @returns {{ scenario: string, productCount: number, serviceCount: number }}
   */
  function classifyProposalScenario(
    selectedProducts,
    selectedServices,
    manualServices,
    isRealProductItem,
    looksLikeServiceItem
  ) {
    const productCount = Object.values(selectedProducts || {}).filter(
      (p) => p && isRealProductItem(p)
    ).length;
    const serviceCount =
      Object.values(selectedProducts || {}).filter(
        (p) => p && looksLikeServiceItem(p)
      ).length +
      Object.keys(selectedServices || {}).length +
      (Array.isArray(manualServices) ? manualServices.length : 0);

    let scenario = SCENARIO_PRODUTOS;
    if (productCount > 0 && serviceCount > 0) {
      scenario = SCENARIO_MISTO;
    } else if (serviceCount > 0 && productCount === 0) {
      scenario = SCENARIO_SERVICOS;
    }

    return { scenario, productCount, serviceCount };
  }

  /**
   * Monta as linhas da tabela de PRODUTOS (HW, SW, LC, ST).
   * Layout: SKU | PART NUMBER | DESCRIÇÃO | QUANT | UN (R$) | TOTAL (R$) | FATURAMENTO | PRAZO ENT
   *
   * @param {Object} selectedProducts - { [id]: produto }
   * @param {Object} clientOpts - { proposalPrazoEntrega, faturamentoUF, proposalCnpjFaturamento }
   * @param {Function} isRealProductItem
   * @returns {{ rows: Array, totalBRL: number, totalUSD: number }}
   */
  function buildProductRows(
    selectedProducts,
    clientOpts,
    isRealProductItem
  ) {
    const rows = [];
    let totalBRL = 0;

    const prazoEntrega =
      clientOpts?.proposalPrazoEntrega !== undefined &&
      clientOpts?.proposalPrazoEntrega !== null &&
      clientOpts?.proposalPrazoEntrega !== ""
        ? String(clientOpts.proposalPrazoEntrega).trim()
        : "";
    const faturamento =
      clientOpts?.proposalCnpjFaturamento ||
      clientOpts?.faturamentoUF ||
      "";

    Object.keys(selectedProducts || {}).forEach(function (id) {
      const p = selectedProducts[id];
      if (!p || !isRealProductItem(p)) return;

      const qty = Number(p.QUANTITY || 1);
      const unit = Number(p.SALE || p.PRICE || 0);
      const total = unit * qty;

      totalBRL += total;

      rows.push({
        sku: safeText(p.SKU || "") || "",
        partnumber: resolvePartNumberForRow(p) || "",
        description: itemDescriptionForDoc(p) || "",
        quantity: qty,
        unitPriceFormatted: formatMoneyValue(unit) || "",
        totalFormatted: formatMoneyValue(total) || "",
        billing: (faturamento != null ? String(faturamento) : "") || "",
        deadline: formatDeadline(prazoEntrega) || "",
      });
    });

    return { rows, totalBRL, totalUSD: 0 };
  }

  /**
   * Monta as linhas da tabela de SERVIÇOS (SRV, catálogo, manuais).
   * Layout: SKU | PART NUMBER | DESCRIÇÃO | QUANT | UN (R$) | TOTAL (R$) | FATURAMENTO | PRAZO ENT
   *
   * @param {Object} selectedServices - { [id]: serviço }
   * @param {Array} manualServices - serviços manuais
   * @param {Object} clientOpts
   * @returns {{ rows: Array, totalBRL: number, totalUSD: number }}
   */
  function buildServiceRows(
    selectedServices,
    manualServices,
    clientOpts
  ) {
    const rows = [];
    let totalBRL = 0;

    const prazoEntrega =
      clientOpts?.proposalPrazoEntrega !== undefined &&
      clientOpts?.proposalPrazoEntrega !== null &&
      clientOpts?.proposalPrazoEntrega !== ""
        ? String(clientOpts.proposalPrazoEntrega).trim()
        : "";
    const faturamento =
      clientOpts?.proposalCnpjFaturamento ||
      clientOpts?.faturamentoUF ||
      "";

    function addService(s) {
      if (!s) return;
      const qty = Number(s.QUANTITY || 1);
      const unit = Number(s.SALE || s.PRICE || 0);
      const total = unit * qty;

      totalBRL += total;

      rows.push({
        sku: safeText(s.SKU || "") || "",
        partnumber: resolvePartNumberForRow(s) || "",
        description: itemDescriptionForDoc(s) || "",
        quantity: qty,
        unitPriceFormatted: formatMoneyValue(unit) || "",
        totalFormatted: formatMoneyValue(total) || "",
        billing: (faturamento != null ? String(faturamento) : "") || "",
        deadline: formatDeadline(prazoEntrega) || "",
      });
    }

    Object.keys(selectedServices || {}).forEach(function (id) {
      addService(selectedServices[id]);
    });
    (manualServices || []).forEach(function (s) {
      if (s && s.NAME) {
        addService({
          ...s,
          NAME: s.NAME,
          DESCRIPTION: s.NAME,
        });
      }
    });

    return { rows, totalBRL, totalUSD: 0 };
  }

  /**
   * Monta o objeto da tabela de produtos para docxtemplater.
   */
  function buildProductsTable(productRows, totalBRL) {
    const productTotalFormatted =
      totalBRL > 0 ? formatMoneyValue(totalBRL) : "R$ 0,00";
    return {
      rows: productRows,
      productTotalFormatted,
      hasRows: productRows.length > 0,
    };
  }

  /**
   * Monta o objeto da tabela de serviços para docxtemplater.
   */
  function buildServicesTable(serviceRows, totalBRL) {
    const serviceTotalFormatted =
      totalBRL > 0 ? formatMoneyValue(totalBRL) : "R$ 0,00";
    return {
      rows: serviceRows,
      serviceTotalFormatted,
      hasRows: serviceRows.length > 0,
    };
  }

  /**
   * Gera o DOCX a partir do template via backend.
   * O backend substitui os marcadores [[TABELA_PRODUTOS]] e [[TABELA_SERVICOS]]
   * pelas tabelas reais.
   *
   * @param {Object} opts
   * @param {string} opts.scenario - 'produtos' | 'servicos' | 'misto'
   * @param {Object} opts.values - campos simples do template (CompanyTitle, ufCrmFormaPagamento, etc.)
   * @param {Object} opts.productsTable - { rows, totalBRLFormatted, hasRows, ... }
   * @param {Object} opts.servicesTable - { rows, totalBRLFormatted, hasRows, ... }
   * @param {string} opts.backendUrl - URL base do backend (ex: BACKEND_URL)
   * @param {Function} opts.onSuccess - (base64Docx, filename) => void
   * @param {Function} opts.onError - (message) => void
   */
  function generateProposalDocxFromTemplate(opts) {
    const backendUrl = opts.backendUrl || (typeof BACKEND_URL !== "undefined" ? BACKEND_URL : "");
    let url = backendUrl + "/generate?return=pdf";
    const vr = opts.versionRowId != null ? Number(opts.versionRowId) : NaN;
    const vrOk = Number.isFinite(vr) && vr > 0;
    if (vrOk) {
      url += "&versionRowId=" + encodeURIComponent(String(vr));
    }
    const productRows = (opts.productsTable && opts.productsTable.rows) || [];
    const serviceRows = (opts.servicesTable && opts.servicesTable.rows) || [];
    const values = opts.values || {};

    const payload = {
      proposalNumber: values.proposalNumber || values.QUOTE_ID || "PROP-" + new Date().getFullYear() + "-001",
      companyName: values.CompanyTitle || values.companyName || "",
      companyDocument: values.CompanyCNPJ || values.companyDocument || "",
      companyAddress: values.CompanyAddressFull || values.companyAddress || values.deliveryAddress || "",
      business: values.DealTitle || values.business || "",
      companyContact:
        values.contatoEmpresa ||
        values.ContactName ||
        values.companyContact ||
        "",
      contato:
        values.contatoEmpresa ||
        values.ContactName ||
        values.companyContact ||
        "",
      responsible: values.ufCrmResponsavel || values.responsible || "",
      responsibleEmail: values.ufCrmResponsavelEmail || values.responsibleEmail || "",
      // Phone = celular/pessoal; Extension = ramal ou, quando vazio, telefone comercial
      responsiblePhone: values.ufCrmResponsavelPersonalPhone || values.ufCrmResponsavelWorkPhone || values.responsiblePhone || "",
      responsibleExtension: values.ufCrmResponsavelExtension || values.ufCrmResponsavelWorkPhone || values.responsibleExtension || "",
      engineerName: values.ufCrmEngRespNome || values.engineerName || "",
      engineerEmail: values.ufCrmEngRespEmail || values.engineerEmail || "",
      engineerPhone: values.ufCrmEngRespPersonalPhone || values.ufCrmEngRespWorkPhone || values.engineerPhone || "",
      engineerExtension: values.ufCrmEngRespExtension || values.ufCrmEngRespWorkPhone || values.engineerExtension || "",
      supervisorName: values.ufCrmSupervisorNome || values.supervisorName || "",
      supervisorEmail: values.ufCrmSupervisorEmail || values.supervisorEmail || "",
      supervisorPhone: values.ufCrmSupervisorPhone || values.ufCrmSupervisorPersonalPhone || values.supervisorPhone || "",
      supervisorExtension: values.ufCrmSupervisorExtension || values.supervisorExtension || values.ufCrmSupervisorWorkPhone || "",
      versioning: Array.isArray(opts.versioning) ? opts.versioning : [],
      products: productRows,
      services: serviceRows,
      objective:
        values.ufCrmObjetivoProposta ||
        values.proposalObjective ||
        values.objective ||
        "",
      companyIe: values.CompanyIE || values.companyIe || values.ie || values.IE || "",
      paymentMethod: values.ufCrmFormaPagamento || values.paymentMethod || "",
      deliveryAddress: values.deliveryAddress || values.CompanyAddressFull || values.companyAddress || "",
      billingAddress: values.billingAddress || values.CompanyAddressFull || values.CnpjFaturamento || "",
      supplierName:
        values.supplierName ||
        values.proposalSupplierLabel ||
        values.ufCrmFornecedorLista ||
        "",
      deliveryDeadline: formatPrazoEntregaRowStyle(values),
    };

    if (vrOk) {
      payload._versionRowId = vr;
    }

    if (typeof window !== "undefined" && window.DEBUG_PROPOSTA_PARAMS !== false) {
      try {
        console.info("[proposta:docx] payload /generate — IE e fornecedor", {
          companyIe: payload.companyIe,
          companyDocument: payload.companyDocument,
          supplierName: payload.supplierName,
          companyIeFontesNoValues: {
            CompanyIE: values.CompanyIE,
            companyIe: values.companyIe,
            ie: values.ie,
            IE: values.IE,
          },
        });
      } catch (e) {}
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("ngrok-skip-browser-warning", "1");
    xhr.responseType = "blob";

    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        const contentType = (xhr.getResponseHeader("Content-Type") || "").toLowerCase();
        if (contentType.indexOf("application/json") >= 0) {
          const reader = new FileReader();
          reader.onload = function () {
            try {
              const json = JSON.parse(reader.result);
              if (json.base64 && (json.filename || true)) {
                if (typeof opts.onSuccess === "function") {
                  opts.onSuccess(json.base64, json.filename || "proposta.docx");
                }
              } else if (typeof opts.onError === "function") {
                opts.onError(json.error || "Resposta inválida do servidor");
              }
            } catch (e) {
              if (typeof opts.onError === "function") {
                opts.onError("Erro ao processar resposta: " + e.message);
              }
            }
          };
          reader.readAsText(xhr.response);
        } else {
          const blob = xhr.response;
          // Monta o nome localmente com o número da proposta para evitar
          // leitura de Content-Disposition (bloqueada por CORS se não exposta).
          var suggestedName = "proposta-" + (payload.proposalNumber || Date.now()) + ".pdf";
          const reader = new FileReader();
          reader.onload = function () {
            const dataUrl = reader.result;
            const base64 = (dataUrl && dataUrl.indexOf(",") >= 0) ? dataUrl.split(",")[1] : "";
            if (typeof opts.onSuccess === "function" && base64) {
              opts.onSuccess(base64, suggestedName);
            } else if (typeof opts.onError === "function") {
              opts.onError("Não foi possível processar o documento");
            }
          };
          reader.readAsDataURL(blob);
        }
      } else {
        if (xhr.response && xhr.response.size > 0) {
          const reader = new FileReader();
          reader.onload = function () {
            try {
              const err = JSON.parse(reader.result);
              if (typeof opts.onError === "function") {
                opts.onError(err.error || "Erro " + xhr.status);
              }
            } catch (e) {
              if (typeof opts.onError === "function") {
                opts.onError("Erro " + xhr.status + ": " + xhr.statusText);
              }
            }
          };
          reader.readAsText(xhr.response);
        } else if (typeof opts.onError === "function") {
          opts.onError("Erro " + xhr.status + ": " + xhr.statusText);
        }
      }
    };

    xhr.onerror = function () {
      if (typeof opts.onError === "function") {
        opts.onError("Erro de rede ao gerar documento");
      }
    };

    xhr.send(JSON.stringify(payload));
  }

  /**
   * Converte DOCX (base64) para PDF via backend.
   * Requer rota /convert-docx-to-pdf no backend.
   *
   * @param {string} base64Docx
   * @param {string} backendUrl
   * @param {Function} onSuccess - (base64Pdf, filename) => void
   * @param {Function} onError - (message) => void
   */
  function convertProposalDocxToPdf(
    base64Docx,
    backendUrl,
    onSuccess,
    onError
  ) {
    const url = (backendUrl || "") + "/convert-docx-to-pdf";

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("ngrok-skip-browser-warning", "1");

    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText);
          if (json.base64 && json.filename && typeof onSuccess === "function") {
            onSuccess(json.base64, json.filename);
          } else if (typeof onError === "function") {
            onError(json.error || "Resposta inválida");
          }
        } catch (e) {
          if (typeof onError === "function") onError(e.message);
        }
      } else if (typeof onError === "function") {
        try {
          const err = JSON.parse(xhr.responseText);
          onError(err.error || "Erro " + xhr.status);
        } catch (e) {
          onError("Erro " + xhr.status);
        }
      }
    };

    xhr.onerror = function () {
      if (typeof onError === "function") onError("Erro de rede");
    };

    xhr.send(JSON.stringify({ base64: base64Docx }));
  }

  /**
   * Faz download de arquivo a partir de base64
   */
  function downloadBase64File(base64, filename, mimeType) {
    mimeType = mimeType || "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const byteChars = atob(base64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "proposta.docx";
    a.click();
    URL.revokeObjectURL(url);
  }

  // Expor API
  const api = {
    SCENARIO_PRODUTOS,
    SCENARIO_SERVICOS,
    SCENARIO_MISTO,
    classifyProposalScenario,
    buildProductRows,
    buildServiceRows,
    buildProductsTable,
    buildServicesTable,
    generateProposalDocxFromTemplate,
    convertProposalDocxToPdf,
    downloadBase64File,
    formatMoneyValue,
    safeText,
    itemName,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    global.ProposalDocxGenerator = api;
    global.classifyProposalScenario = api.classifyProposalScenario;
    global.buildProductRows = api.buildProductRows;
    global.buildServiceRows = api.buildServiceRows;
    global.buildProductsTable = api.buildProductsTable;
    global.buildServicesTable = api.buildServicesTable;
    global.generateProposalDocxFromTemplate = api.generateProposalDocxFromTemplate;
    global.convertProposalDocxToPdf = api.convertProposalDocxToPdf;
    global.downloadBase64File = api.downloadBase64File;
  }
})(typeof window !== "undefined" ? window : this);
