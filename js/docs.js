/* ============================================================
   docs.js (arquivo único - versão limpa)
   ============================================================ */

/* ------------------------------
   Config
------------------------------ */
const DEBUG = false; // true para ver logs extras

function dlog() {
  /* logs desativados */
}

/* ------------------------------
   Helpers
------------------------------ */
function esc(s) {
  const v = String(s ?? '');
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function bx24Promise(method, params) {
  return new Promise((resolve, reject) => {
    BX24.callMethod(method, params, (res) => {
      if (res.error()) reject(res.error());
      else resolve(res.data());
    });
  });
}

function extractUserId(raw) {
  if (!raw) return null;

  if (typeof raw === "number") return raw > 0 ? raw : null;

  if (typeof raw === "string") {
    const n = Number(raw);
    return !isNaN(n) && n > 0 ? n : null;
  }

  if (Array.isArray(raw)) return extractUserId(raw[0]);

  if (typeof raw === "object") {
    if ("ID" in raw) return extractUserId(raw.ID);
    if ("VALUE" in raw) return extractUserId(raw.VALUE);
    if ("value" in raw) return extractUserId(raw.value);
  }

  return null;
}

function looksLikeServiceItem(item) {
  if (!item) return false;

  const itemType = String(item?.ITEM_TYPE || '').trim().toUpperCase();
  const partnumberType = String(item?.PARTNUMBER_TYPE || '').trim().toUpperCase();
  const groupText = String(item?.GROUP || '').trim().toUpperCase();
  const nameText = String(item?.NAME || item?.DESCRIPTION || '').trim().toUpperCase();
  const partText = String(item?.PARTNUMBER || '').trim().toUpperCase();
  const skuText = String(item?.SKU || '').trim().toUpperCase();

  return (
    itemType === 'SRV' ||
    partnumberType === 'SRV' ||
    groupText.includes('SERVI') ||
    nameText.includes('SERVIÇO') ||
    nameText.includes('SERVICO') ||
    nameText.includes('IMPLANTAÇÃO') ||
    nameText.includes('IMPLANTACAO') ||
    partText.startsWith('SRV') ||
    skuText.startsWith('SRV')
  );
}

function isRealProductItem(item) {
  return !!item && !looksLikeServiceItem(item);
}

function getProposalListAuthorDisplayName() {
  const u = window.CURRENT_USER || (typeof CURRENT_USER !== "undefined" ? CURRENT_USER : null);
  if (!u) return "";
  const parts = [u.NAME, u.LAST_NAME].filter(Boolean);
  if (parts.length) return parts.join(" ").trim();
  if (u.FULL_NAME) return String(u.FULL_NAME).trim();
  return "";
}

/** Data para campo tipo Date da lista (formatVersionListFieldsForSave completa hora se preciso). */
function formatBitrixListDateYmd(d) {
  const x = d instanceof Date ? d : new Date(d);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const day = String(x.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

/* ------------------------------
   Diagnóstico listas 55 / 59 (Bitrix lists.element.add)
   Console: JSON.stringify(window._listSaveDiag, null, 2)
   ou: window.dumpListSaveDiag()
   Verbose: window.DEBUG_LIST_SAVE = true
------------------------------ */
function bxErrorToPlain(bxErr) {
  if (!bxErr) return null;
  const ex = bxErr.ex || bxErr;
  return {
    error: ex.error != null ? ex.error : bxErr.error,
    error_description: ex.error_description != null ? ex.error_description : bxErr.error_description,
  };
}

function cloneForPayloadLog(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch (e) {
    return { _cloneError: String(e) };
  }
}

function proposalPayloadEnsureShell(dealId, quoteId) {
  if (window._lastProposalPayloads) return;
  window._lastProposalPayloads = {
    runAt: new Date().toISOString(),
    dealId: dealId != null ? Number(dealId) : null,
    quoteId: quoteId != null ? Number(quoteId) : null,
    list55: { iblockId: null, lines: [] },
    list59: { iblockId: null, versionRows: [] },
  };
}

function listSaveDiagInitRun(dealId, quoteId) {
  window._listSaveDiag = {
    runAt: new Date().toISOString(),
    dealId: dealId != null ? Number(dealId) : null,
    quoteId: quoteId != null ? Number(quoteId) : null,
    list55: { phase: "pending", errors: [] },
    list59: { phase: "pending", errors: [] },
    trace: [],
  };
  window._lastProposalPayloads = {
    runAt: window._listSaveDiag.runAt,
    dealId: window._listSaveDiag.dealId,
    quoteId: window._listSaveDiag.quoteId,
    list55: { iblockId: null, lines: [] },
    list59: { iblockId: null, versionRows: [] },
  };
  window._versionListAttachElementId = null;
}

function listSaveDiagTrace(msg, detail) {
  if (!window._listSaveDiag) return;
  window._listSaveDiag.trace.push({
    t: new Date().toISOString(),
    msg: msg,
    detail: detail,
  });
  if (window._listSaveDiag.trace.length > 80) window._listSaveDiag.trace.shift();
}

function listSaveDiagMerge55(patch) {
  if (!window._listSaveDiag) listSaveDiagInitRun(null, null);
  Object.assign(window._listSaveDiag.list55, patch);
  window._listSaveDiag.updatedAt = new Date().toISOString();
}

function listSaveDiagMerge59(patch) {
  if (!window._listSaveDiag) listSaveDiagInitRun(null, null);
  Object.assign(window._listSaveDiag.list59, patch);
  window._listSaveDiag.updatedAt = new Date().toISOString();
}

function listSaveDiagPush55Error(entry) {
  if (!window._listSaveDiag) listSaveDiagInitRun(null, null);
  if (!window._listSaveDiag.list55.errors) window._listSaveDiag.list55.errors = [];
  window._listSaveDiag.list55.errors.push(
    Object.assign({ t: new Date().toISOString() }, entry)
  );
}

function listSaveDiagPush59Error(entry) {
  if (!window._listSaveDiag) listSaveDiagInitRun(null, null);
  if (!window._listSaveDiag.list59.errors) window._listSaveDiag.list59.errors = [];
  window._listSaveDiag.list59.errors.push(
    Object.assign({ t: new Date().toISOString() }, entry)
  );
}

window.listSaveDiagInitRun = listSaveDiagInitRun;
window.dumpListSaveDiag = function () {
  try {
    const s = JSON.stringify(window._listSaveDiag, null, 2);
    return s;
  } catch (e) {
    return null;
  }
};

/** Payloads enviados ao Bitrix nesta geração (lista 55 cada linha, lista 59 cada add). */
window.dumpProposalPayloads = function () {
  try {
    const s = JSON.stringify(window._lastProposalPayloads, null, 2);
    return s;
  } catch (e) {
    return null;
  }
};

/**
 * Anexa o arquivo do Disk no campo proposta_file da lista 59 (mesma linha da versão).
 * Usa VERSION_LIST_FIELD_CODES / tipos da API (incl. S:DISKFILE).
 */
window.attachFileToVersionList = function attachFileToVersionList(elementId, driveFileId, elementNameOpt) {
  var eid = Number(elementId);
  if (!eid || eid <= 0 || driveFileId == null || String(driveFileId).trim() === "") {
    return;
  }
  if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
    if (typeof window.versionApiPatchVersionDisk === "function") {
      window.versionApiPatchVersionDisk(eid, String(driveFileId).trim()).catch(function () {});
    }
    return;
  }
  var VERSION_LIST_ID_TO_USE =
    window.VERSION_LIST_ID || (typeof VERSION_LIST_ID !== "undefined" ? VERSION_LIST_ID : null) || 59;
  var VF =
    typeof window.getMergedVersionListFieldCodes === "function"
      ? window.getMergedVersionListFieldCodes()
      : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {});
  var VT = window.VERSION_LIST_FIELD_TYPES || {};
  var LM = window.VERSION_LIST_FIELD_META || {};

  var FILE_FIELD =
    VF.proposta_file ||
    VF.PROPOSTA_FILE ||
    VF.DOCUMENTO ||
    VF.ARQUIVO;
  if (!FILE_FIELD) {
    FILE_FIELD = Object.keys(VT).find(function (k) {
      var t = String(VT[k] || "").toUpperCase();
      return (
        t === "F" ||
        t === "DISK_FILE" ||
        (t.indexOf("DISK") !== -1 && t.indexOf("FILE") !== -1) ||
        t.indexOf("FILE") !== -1
      );
    });
  }
  if (!FILE_FIELD) {
    return;
  }

  var diskStr = String(driveFileId).trim();
  var meta = LM[FILE_FIELD];
  var filePayload = meta && meta.multiple ? [diskStr] : diskStr;

  function runUpdate(nameStr) {
    var fieldsUp = { NAME: nameStr, [FILE_FIELD]: filePayload };
    if (window._lastProposalPayloads && window._lastProposalPayloads.list59) {
      window._lastProposalPayloads.list59.versionRows.push({
        method: "lists.element.update",
        elementId: eid,
        iblockId: VERSION_LIST_ID_TO_USE,
        fields: cloneForPayloadLog(fieldsUp),
      });
    }
    BX24.callMethod(
      "lists.element.update",
      {
        IBLOCK_TYPE_ID: "lists",
        IBLOCK_ID: VERSION_LIST_ID_TO_USE,
        ELEMENT_ID: eid,
        FIELDS: fieldsUp,
      },
      function (res) {
        if (res.error()) {
        } else {
        }
      }
    );
  }

  if (elementNameOpt != null && String(elementNameOpt).trim() !== "") {
    runUpdate(String(elementNameOpt).trim());
    return;
  }
  BX24.callMethod(
    "lists.element.get",
    {
      IBLOCK_TYPE_ID: "lists",
      IBLOCK_ID: VERSION_LIST_ID_TO_USE,
      ELEMENT_ID: eid,
    },
    function (getRes) {
      var elementName = "Versão #" + eid;
      if (!getRes.error()) {
        var rawData = getRes.data();
        var el = Array.isArray(rawData)
          ? rawData[0] || {}
          : rawData && typeof rawData === "object"
            ? Object.values(rawData)[0] || rawData
            : {};
        if (el.NAME != null && String(el.NAME).trim() !== "") elementName = String(el.NAME);
      } else {
      }
      runUpdate(elementName);
    }
  );
};

/**
 * Após upload no Disk, replica o arquivo nas linhas da lista de produtos (LIST_ID) com o mesmo QUOTE_ID.
 */
window.attachProposalFileToProductList = function attachProposalFileToProductList(quoteId, driveFileId, dealIdHint) {
  if (!quoteId || driveFileId == null || String(driveFileId).trim() === "") return;
  const listId = typeof LIST_ID !== "undefined" ? LIST_ID : window.LIST_ID;
  if (!listId) return;
  const F   = window.LIST_FIELD_CODES  || {};
  const VT  = window.LIST_FIELD_TYPES  || {};
  const LM  = window.LIST_FIELD_META   || {};

  // ── Campo de arquivo ──────────────────────────────────────────────────────
  // Prioridade 1: chave lógica já mapeada
  let FILE_FIELD = F["PROPOSTA_FILE"] || F["proposta_file"];

  // Prioridade 2: campo de arquivo cujo nome contenha PROPOSTA ou ARQUIVO
  if (!FILE_FIELD) {
    const normN = function(s) {
      return String(s || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    };
    FILE_FIELD = Object.keys(VT).find(function (propId) {
      const t = String(VT[propId] || "").toUpperCase();
      if (t !== "F" && t !== "DISK_FILE" && t.indexOf("FILE") === -1) return false;
      let hit = false;
      Object.keys(F).forEach(function (lk) {
        if (F[lk] !== propId) return;
        const n = normN(lk);
        if (n.indexOf("PROPOSTA") >= 0 || n.indexOf("ARQUIVO") >= 0 || n.indexOf("DOCUMENTO") >= 0) hit = true;
      });
      return hit;
    });
  }

  // Prioridade 3: qualquer campo de tipo arquivo/disco na lista (sem exigir nome)
  if (!FILE_FIELD) {
    FILE_FIELD = Object.keys(VT).find(function (propId) {
      const t = String(VT[propId] || "").toUpperCase();
      return t === "F" || t === "DISK_FILE" || t === "S:DISK_FILE" || t.indexOf("FILE") !== -1;
    });
    if (FILE_FIELD) {
    }
  }

  if (!FILE_FIELD) {
    // Diagnóstico: mostrar todos os campos disponíveis para o usuário configurar
    const fieldSummary = Object.keys(VT).map(function(k) { return k + "=" + VT[k]; });
    listSaveDiagMerge55({
      fileAttachSkipped: true,
      fileAttachReason: "no_file_field_in_list",
      list55FieldTypes: VT,
      list55FieldCodesKeys: Object.keys(F).slice(0, 50),
    });
    return;
  }

  // ── Campo de filtro (quote / deal) ────────────────────────────────────────
  const QUOTE_FILTER_FIELD =
    F["QUOTE"] || F["QUOTE_ID"] || F["QUOTE_ID_VALUE"] ||
    F["PROPOSTA_ID"] || F["PROPOSTA"] || F["ORCAMENTO"];

  // Fallback: filtrar por negócio/deal e depois filtrar linhas localmente por quoteId
  const DEAL_FILTER_FIELD =
    F["DEAL_ID"] || F["NEGOCIO_ID"] || F["NEGOCIO"] || F["DEAL"];
  const dId = dealIdHint || window._lastListSaveDealId || null;

  if (!QUOTE_FILTER_FIELD && !DEAL_FILTER_FIELD) {
    listSaveDiagMerge55({
      fileAttachSkipped: true,
      fileAttachReason: "no_filter_field",
      list55FieldCodesKeys: Object.keys(F).slice(0, 50),
    });
    return;
  }

  // Monta filtro + estratégia de correspondência
  var filterField, filterVal, useClientSideQuoteFilter = false;
  if (QUOTE_FILTER_FIELD) {
    filterField = QUOTE_FILTER_FIELD;
    filterVal   = Number(quoteId);
    if (typeof window.versionListFilterValueForField === "function") {
      try { filterVal = window.versionListFilterValueForField(QUOTE_FILTER_FIELD, quoteId, "quote", LM); }
      catch (e) { filterVal = Number(quoteId); }
    }
  } else {
    // Filtro por deal + filtro local depois
    filterField = DEAL_FILTER_FIELD;
    filterVal   = Number(dId);
    useClientSideQuoteFilter = true;
    if (typeof window.versionListFilterValueForField === "function") {
      try { filterVal = window.versionListFilterValueForField(DEAL_FILTER_FIELD, dId, "deal", LM); }
      catch (e) { filterVal = Number(dId); }
    }
    if (!filterVal) {
      return;
    }
  }

  const filter = {};
  filter[filterField] = filterVal;
  BX24.callMethod(
    "lists.element.get",
    {
      IBLOCK_TYPE_ID: "lists",
      IBLOCK_ID: listId,
      FILTER: filter,
    },
    function (res) {
      if (res.error()) {
        return;
      }
      const data = res.data();
      let elements = parseListsElementGetData(data);

      // Filtro local por quoteId quando não há QUOTE_FILTER_FIELD
      if (useClientSideQuoteFilter && elements.length > 0) {
        const qNum = Number(quoteId);
        elements = elements.filter(function(el) {
          // Varre todos os campos numéricos procurando o quoteId
          return Object.keys(el).some(function(k) {
            const v = el[k];
            const vn = Number(Array.isArray(v) ? v[0] : (v && typeof v === "object" ? v.VALUE || v.value : v));
            return vn === qNum;
          });
        });
        if (!elements.length) {
          return;
        }
      }

      if (!elements.length) {
        dlog("[Lista produtos] Nenhum item da lista com proposta", quoteId, "para anexar arquivo");
        return;
      }

      function attachOne(idx) {
        if (idx >= elements.length) return;
        const el = elements[idx];
        const eid = el.ID || el.id;
        if (!eid) {
          attachOne(idx + 1);
          return;
        }
        const elementName =
          el.NAME != null && String(el.NAME).trim() !== "" ? String(el.NAME) : "Item #" + eid;
        var filePayload = String(driveFileId);
        var fm = LM[FILE_FIELD];
        if (fm && fm.multiple) filePayload = [filePayload];
        BX24.callMethod(
          "lists.element.update",
          {
            IBLOCK_TYPE_ID: "lists",
            IBLOCK_ID: listId,
            ELEMENT_ID: eid,
            FIELDS: {
              NAME: elementName,
              [FILE_FIELD]: filePayload,
            },
          },
          function (upRes) {
            if (upRes.error()) {
            } else {
              dlog("[Lista produtos] DOCX anexado OK — elemento", eid);
            }
            attachOne(idx + 1);
          }
        );
      }
      attachOne(0);
    }
  );
};

/* ============================================================
   LISTA: salvarItensNaLista
   ============================================================ */
function salvarItensNaLista(dealId, quoteId) {
  // Garantir que LIST_ID está definido
  const LIST_ID_TO_USE = typeof LIST_ID !== 'undefined' ? LIST_ID : (window.LIST_ID || 55);

  if (!window._listSaveDiag) {
    listSaveDiagInitRun(dealId, quoteId);
  } else {
    window._listSaveDiag.dealId = dealId != null ? Number(dealId) : window._listSaveDiag.dealId;
    window._listSaveDiag.quoteId = quoteId != null ? Number(quoteId) : window._listSaveDiag.quoteId;
  }
  listSaveDiagTrace("list55:salvarItensNaLista_start", { dealId: dealId, quoteId: quoteId, iblockId: LIST_ID_TO_USE });
  
  const appState = window.AppState || {};
  const clientOpts = window.CLIENT_OPTIONS || CLIENT_OPTIONS || {};
  const selectedProducts =
    appState.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || SELECTED_PRODUCTS || {};
  const selectedServices =
    appState.SELECTED_SERVICES_CATALOG ||
    window.SELECTED_SERVICES_CATALOG ||
    SELECTED_SERVICES_CATALOG ||
    {};
  const manualServices =
    appState.MANUAL_SERVICES || window.MANUAL_SERVICES || MANUAL_SERVICES || [];

    const totalItems =
    Object.values(selectedProducts).filter(p => isRealProductItem(p)).length +
    Object.keys(selectedServices).length +
    manualServices.length;

  const productRealCount = Object.values(selectedProducts).filter(p => isRealProductItem(p)).length;
  const serviceFromProducts = Object.values(selectedProducts).filter(p => looksLikeServiceItem(p)).length;
  const catalogServiceCount = Object.keys(selectedServices).length;
  const manualCount = manualServices.length;

  if (!totalItems) {
    listSaveDiagMerge55({
      phase: "skipped",
      reason: "zero_items_after_filter",
      iblockId: LIST_ID_TO_USE,
      productRealCount: productRealCount,
      serviceFromProducts: serviceFromProducts,
      catalogServiceCount: catalogServiceCount,
      manualCount: manualCount,
      hint: "Nenhuma linha chama lists.element.add — revise itens selecionados / AppState.",
    });
    listSaveDiagTrace("list55:skipped_no_items", window._listSaveDiag.list55);
    return;
  }

  const F = window.LIST_FIELD_CODES || LIST_FIELD_CODES || {};

  const NEGOCIO = F["NEGOCIO"];
  const PRODUTO = F["PRODUTO"];
  const VALOR_CUSTO = F["VALOR_CUSTO"];
  const VALOR_VENDA = F["VALOR_VENDA"];
  const QTD = F["QTD"];
  const MARGEM = F["MARGEM"];
  const QUOTE_FIELD = F["QUOTE"] || F["QUOTE_ID"] || F["QUOTE_ID_VALUE"];
  const NEGOCIO_ID = F["NEGOCIO_ID"];
  const NOME_PRODUTO = F["NOME_PRODUTO"];
  const MOEDA = F["MOEDA"];
  const GRUPO = F["GRUPO"];
  const UF_FAT = F["UF_FATURAMENTO"];
  const ISENTO = F["ISENTO_ICMS"];
  const TIPO = F["TIPO_ITEM"];

  // Fornecedor
  const fornecedorData = window.FORNECEDOR_DATA || null;
  const FORNECEDOR_CNPJ = F["FORNECEDOR_CNPJ"];
  const FORNECEDOR_RAZAO = F["FORNECEDOR_RAZAO_SOCIAL"];
  const FORNECEDOR_FANTASIA = F["FORNECEDOR_NOME_FANTASIA"];
  const FORNECEDOR_IE = F["FORNECEDOR_IE"];
  const FORNECEDOR_ENDERECO = F["FORNECEDOR_ENDERECO"];
  const FORNECEDOR_CIDADE = F["FORNECEDOR_CIDADE"];
  const FORNECEDOR_UF = F["FORNECEDOR_UF"];
  const FORNECEDOR_CEP = F["FORNECEDOR_CEP"];
  const FORNECEDOR_TELEFONE = F["FORNECEDOR_TELEFONE"];
  const FORNECEDOR_EMAIL = F["FORNECEDOR_EMAIL"];

  if (typeof window.propostaFlowLog === "function") {
    var _fd2 = window.FORNECEDOR_DATA;
    window.propostaFlowLog("lista55:inicio", {
      dealId: dealId,
      quoteId: quoteId,
      totalItems: totalItems,
      FORNECEDOR_DATA: _fd2
        ? {
            keys: Object.keys(_fd2),
            display: _fd2.display,
            enumIds: _fd2.enumIds,
            temCnpjIe: !!(_fd2.cnpj || _fd2.ie),
          }
        : null,
      codigosLista_fornecedor: {
        FORNECEDOR_IE: FORNECEDOR_IE || null,
        FORNECEDOR_CNPJ: FORNECEDOR_CNPJ || null,
      },
    });
  }
  if (window.DEBUG_FORNECEDOR_LOGS !== false) {
    try {
      var _fd = window.FORNECEDOR_DATA;
      console.info('[FORNECEDOR:lista55] início salvarItensNaLista — snapshot', {
        dealId: dealId,
        quoteId: quoteId,
        FORNECEDOR_DATA: _fd
          ? {
              keys: Object.keys(_fd),
              raw: _fd.raw,
              enumIds: _fd.enumIds,
              displays: _fd.displays,
              display: _fd.display,
              cnpj: _fd.cnpj,
              ie: _fd.ie,
              razao_social: _fd.razao_social,
            }
          : null,
        codigosCamposLista: {
          FORNECEDOR_IE: FORNECEDOR_IE || null,
          FORNECEDOR_CNPJ: FORNECEDOR_CNPJ || null,
          FORNECEDOR_RAZAO: FORNECEDOR_RAZAO || null,
        },
      });
    } catch (e) {}
  }

  let savedCount = 0;
  let errorCount = 0;

  listSaveDiagMerge55({
    phase: "sending",
    iblockId: LIST_ID_TO_USE,
    totalItems: totalItems,
    productRealCount: productRealCount,
    catalogServiceCount: catalogServiceCount,
    manualCount: manualCount,
    listFieldCodesKeys: Object.keys(F).slice(0, 40),
    listFieldMetaKeysCount: Object.keys(window.LIST_FIELD_META || {}).length,
    quoteFieldCode: QUOTE_FIELD || null,
    negocioFieldCode: NEGOCIO || null,
    negocioIdFieldCode: NEGOCIO_ID || null,
  });
  proposalPayloadEnsureShell(dealId, quoteId);
  if (window._lastProposalPayloads) window._lastProposalPayloads.list55.iblockId = LIST_ID_TO_USE;

  function finalizeIfDone() {
    if (savedCount + errorCount === totalItems) {
      listSaveDiagMerge55({
        phase: "finished",
        savedCount: savedCount,
        errorCount: errorCount,
        totalItems: totalItems,
        ok: errorCount === 0,
        finishedAt: new Date().toISOString(),
      });
      if (errorCount > 0) {
      } else {
      }
      listSaveDiagTrace("list55:finished", {
        savedCount: savedCount,
        errorCount: errorCount,
      });
    }
  }

  var _fornecedorFieldsValueLogDone = false;
  function buildFornecedorFields(fields) {
    if (!fornecedorData) return;

    if (FORNECEDOR_CNPJ) fields[FORNECEDOR_CNPJ] = fornecedorData.cnpj || "";
    if (FORNECEDOR_RAZAO) fields[FORNECEDOR_RAZAO] = fornecedorData.razao_social || "";
    if (FORNECEDOR_FANTASIA) fields[FORNECEDOR_FANTASIA] = fornecedorData.nome_fantasia || "";
    if (FORNECEDOR_IE) fields[FORNECEDOR_IE] = fornecedorData.ie || "";

    if (window.DEBUG_FORNECEDOR_LOGS !== false && !_fornecedorFieldsValueLogDone) {
      _fornecedorFieldsValueLogDone = true;
      try {
        console.info('[FORNECEDOR:lista55] valores efetivos na 1ª linha (após merge)', {
          [FORNECEDOR_IE || 'FORNECEDOR_IE']: FORNECEDOR_IE ? fields[FORNECEDOR_IE] : '(sem código de campo)',
          [FORNECEDOR_CNPJ || 'FORNECEDOR_CNPJ']: FORNECEDOR_CNPJ ? fields[FORNECEDOR_CNPJ] : '(sem código)',
          [FORNECEDOR_RAZAO || 'FORNECEDOR_RAZAO']: FORNECEDOR_RAZAO ? fields[FORNECEDOR_RAZAO] : '(sem código)',
        });
      } catch (e) {}
    }

    const enderecoParts = [];
    if (fornecedorData.logradouro) enderecoParts.push(fornecedorData.logradouro);
    if (fornecedorData.numero) enderecoParts.push("nº " + fornecedorData.numero);
    if (fornecedorData.complemento) enderecoParts.push(fornecedorData.complemento);
    if (fornecedorData.bairro) enderecoParts.push(fornecedorData.bairro);
    const enderecoCompleto = enderecoParts.join(", ");

    if (FORNECEDOR_ENDERECO) fields[FORNECEDOR_ENDERECO] = enderecoCompleto;
    if (FORNECEDOR_CIDADE) fields[FORNECEDOR_CIDADE] = fornecedorData.municipio || "";
    if (FORNECEDOR_UF) fields[FORNECEDOR_UF] = fornecedorData.uf || "";
    if (FORNECEDOR_CEP) fields[FORNECEDOR_CEP] = fornecedorData.cep || "";
    if (FORNECEDOR_TELEFONE)
      fields[FORNECEDOR_TELEFONE] =
        fornecedorData.telefone1 || fornecedorData.telefone2 || "";
    if (FORNECEDOR_EMAIL) fields[FORNECEDOR_EMAIL] = fornecedorData.email || "";
  }

  function toDesc(val) {
    return (typeof window.toPlainText === 'function' ? window.toPlainText(val) : String(val || '').trim()) || '';
  }

  function addLine(p) {
    const custo = Number(p?.COST) || 0;
    const venda = Number(p?.SALE || p?.PRICE) || 0;
    const qtd = Number(p?.QUANTITY) || 1;
    const margem = Number(p?.MARGEM || p?.MARGIN) || 0;
    const moeda = p?.CURRENCY_ID || "BRL";
    const grupo = toDesc(p?.GROUP) || "";

    const descricao = toDesc(p?.NAME || p?.DESCRIPTION || p?.PARTNUMBER || '');
    const fields = { NAME: `Negócio #${dealId} - ${descricao || '(sem descrição)'}` };

    if (NEGOCIO) fields[NEGOCIO] = Number(dealId);

    if (NEGOCIO_ID) fields[NEGOCIO_ID] = String(dealId);

    if (QUOTE_FIELD) fields[QUOTE_FIELD] = Number(quoteId) || 0;
    if (PRODUTO && p?.ID) fields[PRODUTO] = Number(p.ID) || 0;

    if (VALOR_CUSTO) fields[VALOR_CUSTO] = custo;
    if (VALOR_VENDA) fields[VALOR_VENDA] = venda;
    if (QTD) fields[QTD] = qtd;
    if (MARGEM) fields[MARGEM] = margem;

    if (NOME_PRODUTO) fields[NOME_PRODUTO] = descricao;

    if (MOEDA) fields[MOEDA] = moeda;
    if (GRUPO) fields[GRUPO] = grupo;

    if (UF_FAT) fields[UF_FAT] = clientOpts.faturamentoUF || "SP";
    if (ISENTO) fields[ISENTO] = clientOpts.isentoICMS ? "Y" : "N";

    // TIPO: PRODUTO para HW/SW/LC/ST, SERVIÇO para SRV
    if (TIPO) {
      fields[TIPO] = isRealProductItem(p) ? 'PRODUTO' : 'SERVIÇO';
    }

    // Campos semânticos extras na lista (DEAL_ID / QUOTE_ID distintos de NEGÓCIO/QUOTE)
    if (F.DEAL_ID && fields[F.DEAL_ID] === undefined) fields[F.DEAL_ID] = Number(dealId);
    if (F.QUOTE_ID && F.QUOTE && F.QUOTE_ID !== F.QUOTE && fields[F.QUOTE_ID] === undefined) {
      fields[F.QUOTE_ID] = Number(quoteId) || 0;
    }

    const VERSAO_PROP = F.VERSAO;
    if (VERSAO_PROP) {
      const vOpt = window.CLIENT_OPTIONS && window.CLIENT_OPTIONS.proposalListVersao;
      const vNum = Number(vOpt);
      fields[VERSAO_PROP] = vNum > 0 ? vNum : 1;
    }

    const AUTOR_PROP = F.AUTOR_NOME || F.AUTOR;
    if (AUTOR_PROP) {
      const autorNome = getProposalListAuthorDisplayName();
      if (autorNome) fields[AUTOR_PROP] = autorNome;
    }

    const DATA_PROP = F.DATA;
    if (DATA_PROP) fields[DATA_PROP] = formatBitrixListDateYmd(new Date());

    // Incluir dados completos da proposta em cada linha de produto
    const PAGAMENTO = F["PAGAMENTO"] || F["FORMA_PAGAMENTO"];
    const OBJETIVO = F["OBJETIVO"] || F["OBJETIVO_PROPOSTA"];
    const PRAZO_ENTREGA = F["PRAZO_ENTREGA"] || F["PRAZO_DE_ENTREGA"];
    const CNPJ_FATURAMENTO = F["CNPJ_FATURAMENTO"];
    const CNPJ_ENTREGA = F["CNPJ_ENTREGA"];
    
    if (clientOpts.proposalPagamento && PAGAMENTO) {
      fields[PAGAMENTO] = String(clientOpts.proposalPagamento).trim();
    }
    
    if (clientOpts.proposalObjective && OBJETIVO) {
      fields[OBJETIVO] = String(clientOpts.proposalObjective).trim();
    }
    
    // Validar prazo antes de salvar - BLOQUEAR valor 500
    if (clientOpts.proposalPrazoEntrega !== undefined && clientOpts.proposalPrazoEntrega !== null && clientOpts.proposalPrazoEntrega !== '') {
      const prazo = Number(clientOpts.proposalPrazoEntrega);
      if (!isNaN(prazo) && prazo > 0 && prazo < 1000 && prazo !== 500) {
        if (PRAZO_ENTREGA) {
          fields[PRAZO_ENTREGA] = prazo;
        }
      }
    }
    
    // CNPJ Faturamento e Entrega: usar CNPJ do cliente (não há mais campos no formulário)
    const companyCnpjForList = (function () {
      const company = window.COMPANY_DATA;
      if (!company) return '';
      const CF = window.COMPANY_CUSTOM_FIELDS || {};
      if (CF.CNPJ && company[CF.CNPJ]) {
        const cnpj = company[CF.CNPJ];
        return String(typeof cnpj === 'string' ? cnpj : (cnpj?.VALUE || cnpj?.value || '')).trim();
      }
      return '';
    })();
    if (companyCnpjForList) {
      const camposProibidosCheck = ['PREVIEW_TEXT', 'SORT', 'ACTIVE_FROM', 'ACTIVE_TO', 'DETAIL_TEXT', 'DETAIL_PICTURE', 'PREVIEW_PICTURE'];
      if (CNPJ_FATURAMENTO && !camposProibidosCheck.includes(CNPJ_FATURAMENTO)) {
        fields[CNPJ_FATURAMENTO] = companyCnpjForList;
      }
      if (CNPJ_ENTREGA) fields[CNPJ_ENTREGA] = companyCnpjForList;
    }

    buildFornecedorFields(fields);

    // Limpar campos proibidos e garantir tipos corretos
    const camposProibidos = ['PREVIEW_TEXT', 'SORT', 'ACTIVE_FROM', 'ACTIVE_TO', 'DETAIL_TEXT', 'DETAIL_PICTURE', 'PREVIEW_PICTURE'];
    const cleanFields = {};
    
    // Garantir que NAME seja sempre string
    cleanFields.NAME = String(fields.NAME || `Negócio #${dealId} - ${descricao || '(sem descrição)'}`);
    
    // Obrigatórios só se existirem em LIST_FIELD_CODES (PROPERTY_* reais — chaves literais Bitrix ignora)
    const camposObrigatoriosProps = [NEGOCIO_ID, NOME_PRODUTO, CNPJ_FATURAMENTO].filter(Boolean);
    
    // Copiar apenas campos válidos (não proibidos)
    Object.keys(fields).forEach(key => {
      // Verificar se é um campo proibido
      if (camposProibidos.includes(key)) return;
      
      // NAME já foi definido acima
      if (key === 'NAME') {
        return;
      }
      
      const value = fields[key];
      
      const isCampoObrigatorio = camposObrigatoriosProps.indexOf(key) !== -1;
      
      // Para campos obrigatórios, salvar mesmo se vazio (mas não null/undefined)
      if (isCampoObrigatorio) {
        if (value !== undefined && value !== null) {
          cleanFields[key] = value;
        }
      } else {
        // Para outros campos, manter apenas valores válidos (não vazios)
        if (value !== undefined && value !== null && value !== '') {
          cleanFields[key] = value;
        }
      }
    });

    const uniqueCode = `deal_${dealId}_produto_${p?.ID || "manual"}_${Date.now()}_${Math.floor(
      Math.random() * 9999
    )}`;

    const LM = window.LIST_FIELD_META || {};
    const roleBy = {};
    [F.DEAL_ID, F.NEGOCIO_ID, F.NEGOCIO].forEach((pid) => {
      if (pid) roleBy[pid] = "deal";
    });
    [F.QUOTE_ID, F.QUOTE].forEach((pid) => {
      if (pid) roleBy[pid] = "quote";
    });
    let fieldsForApi = cleanFields;
    if (typeof window.formatVersionListFieldsForSave === "function" && LM && Object.keys(LM).length) {
      fieldsForApi = window.formatVersionListFieldsForSave(cleanFields, roleBy, LM);
    }

    const addParams = {
      IBLOCK_TYPE_ID: "lists",
      IBLOCK_ID: LIST_ID_TO_USE, // Lista 55 - Lista de produtos/itens da proposta
      ELEMENT_CODE: uniqueCode,
      FIELDS: fieldsForApi,
    };

    proposalPayloadEnsureShell(dealId, quoteId);
    if (window._lastProposalPayloads) {
      window._lastProposalPayloads.list55.lines.push({
        index: window._lastProposalPayloads.list55.lines.length + 1,
        elementCode: uniqueCode,
        item: {
          id: p && p.ID,
          partnumber: p && p.PARTNUMBER,
          tipo: isRealProductItem(p) ? "produto" : "servico",
          nameSnippet: descricao.slice(0, 160),
        },
        fields: cloneForPayloadLog(fieldsForApi),
      });
    }

    BX24.callMethod("lists.element.add", addParams, (res) => {
      if (res.error()) {
        errorCount++;
        const plain = bxErrorToPlain(res.error());
        listSaveDiagPush55Error({
          kind: "lists.element.add",
          apiError: plain,
          itemId: p && p.ID,
          nameSnippet: String(p && (p.NAME || p.DESCRIPTION || p.PARTNUMBER) || "").slice(0, 100),
          iblockId: LIST_ID_TO_USE,
        });
        if (typeof logBx24Error === "function") {
          logBx24Error("Salvar item na lista", res, {
            params: addParams,
            fields,
            item: p,
            dealId,
            quoteId,
          });
        }
        finalizeIfDone();
        return;
      }

      savedCount++;
      finalizeIfDone();
    });
  }

  Object.keys(selectedProducts).forEach((id) => {
    const p = selectedProducts[id];
    if (!p) return;
  
    if (!isRealProductItem(p)) return;
  
    addLine(p);
  });
  Object.keys(selectedServices).forEach((id) => addLine(selectedServices[id]));
  manualServices.forEach((s) => addLine(s));
}

/* ============================================================
   SALVAR DADOS COMPLETOS DA PROPOSTA NA LISTA
   ============================================================ */
/**
 * Salva todos os dados da proposta em um registro único na lista
 * Isso permite que as versões carreguem todos os dados do sistema
 */
function salvarDadosCompletosPropostaNaLista(dealId, quoteId) {
  const clientOpts = window.CLIENT_OPTIONS || CLIENT_OPTIONS || {};
  const appState = window.AppState || {};
  const F = window.LIST_FIELD_CODES || LIST_FIELD_CODES || {};
  
  // Campos básicos
  const QUOTE_FIELD = F["QUOTE"] || F["QUOTE_ID"];
  const NEGOCIO = F["NEGOCIO"];
  const NEGOCIO_ID = F["NEGOCIO_ID"];
  
  // Campos de produtos (para salvar na mesma linha - OPÇÃO 2)
  const PRODUTO = F["PRODUTO"];
  const VALOR_CUSTO = F["VALOR_CUSTO"];
  const VALOR_VENDA = F["VALOR_VENDA"];
  const QTD = F["QTD"];
  const MARGEM = F["MARGEM"];
  const NOME_PRODUTO = F["NOME_PRODUTO"];
  const MOEDA = F["MOEDA"];
  const GRUPO = F["GRUPO"];
  
  // Campos de dados da proposta (precisam ser criados na lista)
  const PAGAMENTO = F["PAGAMENTO"] || F["FORMA_PAGAMENTO"];
  const OBJETIVO = F["OBJETIVO"] || F["OBJETIVO_PROPOSTA"];
  const PRAZO_ENTREGA = F["PRAZO_ENTREGA"] || F["PRAZO_DE_ENTREGA"];
  const CNPJ_FATURAMENTO = F["CNPJ_FATURAMENTO"];
  const CNPJ_ENTREGA = F["CNPJ_ENTREGA"];
  const UF_FATURAMENTO = F["UF_FATURAMENTO"] || F["UF_FAT"];
  const ISENTO_ICMS = F["ISENTO_ICMS"] || F["ISENTO"];
  
  // Obter produtos selecionados (OPÇÃO 2: salvar tudo em uma linha)
  const selectedProducts = appState.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || SELECTED_PRODUCTS || {};
  const selectedServices = appState.SELECTED_SERVICES_CATALOG || window.SELECTED_SERVICES_CATALOG || SELECTED_SERVICES_CATALOG || {};
  const manualServices = appState.MANUAL_SERVICES || window.MANUAL_SERVICES || MANUAL_SERVICES || [];
  
  // Pegar o primeiro produto para incluir na mesma linha
  const realProducts = Object.values(selectedProducts).filter(p => isRealProductItem(p));
  const firstProduct = realProducts.length > 0 ? realProducts[0] : null;
  
  // Verificar se já existe um registro para esta proposta
  // Se existir, atualizar; se não, criar novo
  const uniqueCode = `proposta_completa_${quoteId}`;
  
  // NAME deve ser uma string, não um número
  const fields = {
    NAME: String(`Dados completos da proposta #${quoteId} - Negócio #${dealId}`)
  };
  
  // Campos obrigatórios - validar antes de adicionar
  if (NEGOCIO) {
    const negocioValue = Number(dealId);
    if (!isNaN(negocioValue)) {
      fields[NEGOCIO] = negocioValue;
    } else {
    }
  }
  
  if (NEGOCIO_ID) {
    fields[NEGOCIO_ID] = String(dealId).trim();
  }
  
  if (QUOTE_FIELD) {
    const quoteValue = Number(quoteId);
    if (!isNaN(quoteValue)) {
      fields[QUOTE_FIELD] = quoteValue;
    } else {
    }
  }
  
  // OPÇÃO 2: Incluir dados do primeiro produto na mesma linha
  if (firstProduct) {
    const custo = Number(firstProduct?.COST) || 0;
    const venda = Number(firstProduct?.SALE || firstProduct?.PRICE) || 0;
    const qtd = Number(firstProduct?.QUANTITY) || 1;
    const margem = Number(firstProduct?.MARGEM || firstProduct?.MARGIN) || 0;
    const moeda = firstProduct?.CURRENCY_ID || "BRL";
    const grupo = (typeof window.toPlainText === 'function' ? window.toPlainText(firstProduct?.GROUP || '') : String(firstProduct?.GROUP || '')).trim() || "";
    
    if (PRODUTO && firstProduct?.ID) {
      fields[PRODUTO] = Number(firstProduct.ID) || 0;
    }
    
    if (VALOR_CUSTO) fields[VALOR_CUSTO] = custo;
    if (VALOR_VENDA) fields[VALOR_VENDA] = venda;
    if (QTD) fields[QTD] = qtd;
    if (MARGEM) fields[MARGEM] = margem;
    if (NOME_PRODUTO) fields[NOME_PRODUTO] = (typeof window.toPlainText === 'function' ? window.toPlainText(firstProduct?.NAME || '') : String(firstProduct?.NAME || '')).trim() || '';
    if (MOEDA) fields[MOEDA] = moeda;
    if (GRUPO) fields[GRUPO] = grupo;
    
  } else {
  }
  
  // Dados da proposta - APENAS salvar se o campo estiver mapeado (existe na lista)
  // Não tentar salvar com nome direto para evitar erros 400
  
  if (clientOpts.proposalPagamento && PAGAMENTO) {
    fields[PAGAMENTO] = String(clientOpts.proposalPagamento).trim();
  } else if (clientOpts.proposalPagamento && !PAGAMENTO) {
  }
  
  if (clientOpts.proposalObjective && OBJETIVO) {
    fields[OBJETIVO] = String(clientOpts.proposalObjective).trim();
  } else if (clientOpts.proposalObjective && !OBJETIVO) {
  }
  
  // Validar prazo antes de salvar - garantir que não seja 500 (valor antigo/errado)
  if (clientOpts.proposalPrazoEntrega !== undefined && clientOpts.proposalPrazoEntrega !== null && clientOpts.proposalPrazoEntrega !== '') {
    const prazo = Number(clientOpts.proposalPrazoEntrega);
    // Ignorar valores suspeitos (como 500 que pode ser um valor padrão antigo)
    if (!isNaN(prazo) && prazo > 0 && prazo < 1000) { // Prazo razoável: entre 1 e 999 dias
      if (PRAZO_ENTREGA) {
        fields[PRAZO_ENTREGA] = prazo;
      } else {
      }
    } else {
    }
  } else {
  }
  
  // CNPJ Faturamento e Entrega: usar CNPJ do cliente (não há mais campos no formulário)
  const companyCnpjFull = (function () {
    const company = window.COMPANY_DATA;
    if (!company) return '';
    const CF = window.COMPANY_CUSTOM_FIELDS || {};
    if (CF.CNPJ && company[CF.CNPJ]) {
      const cnpj = company[CF.CNPJ];
      return String(typeof cnpj === 'string' ? cnpj : (cnpj?.VALUE || cnpj?.value || '')).trim();
    }
    return '';
  })();
  if (companyCnpjFull) {
    if (CNPJ_FATURAMENTO) fields[CNPJ_FATURAMENTO] = companyCnpjFull;
    if (CNPJ_ENTREGA) fields[CNPJ_ENTREGA] = companyCnpjFull;
  }
  
  // UF_FATURAMENTO e ISENTO_ICMS - apenas salvar se o campo existir
  if (clientOpts.faturamentoUF && UF_FATURAMENTO) {
    fields[UF_FATURAMENTO] = String(clientOpts.faturamentoUF).trim();
  }
  
  if (ISENTO_ICMS !== undefined && ISENTO_ICMS) {
    fields[ISENTO_ICMS] = clientOpts.isentoICMS ? "Y" : "N";
  }
  
  // Primeiro, verificar se já existe um registro de dados completos (sem PRODUTO)
  const PRODUTO_FIELD_SEARCH = F["PRODUTO"];
  
  // Construir filtro para buscar apenas registros de dados completos
  const filter = {
    [QUOTE_FIELD]: Number(quoteId)
  };
  
  // Se tiver campo PRODUTO, filtrar apenas registros SEM produto (dados completos)
  if (PRODUTO_FIELD_SEARCH) {
    // Buscar registros onde PRODUTO está vazio, null, 0 ou não existe
    // Nota: Bitrix pode não suportar filtro direto por "vazio", então vamos buscar todos e filtrar depois
  }
  
  BX24.callMethod(
    "lists.element.get",
    {
      IBLOCK_TYPE_ID: "lists",
      IBLOCK_ID: LIST_ID,
      FILTER: filter,
      order: { ID: "DESC" },
    },
    function (checkRes) {
      if (checkRes.error()) {
        // Continuar e criar novo
        createProposalDataRecord(dealId, quoteId, fields, uniqueCode);
        return;
      }
      
      const data = checkRes.data();
      const elements = Array.isArray(data) ? data : data?.elements || [];
      
      
      // Procurar registro que NÃO tenha PRODUTO (é o registro de dados completos)
      // IMPORTANTE: Filtrar registros que têm PRODUTO preenchido (são produtos)
      let existingRecord = null;
      
      if (PRODUTO_FIELD_SEARCH) {
        // Buscar registro onde PRODUTO está vazio/null/0/undefined
        existingRecord = elements.find(el => {
          const produtoValue = el[PRODUTO_FIELD_SEARCH];
          const hasProduto = produtoValue !== undefined && produtoValue !== null && produtoValue !== '' && produtoValue !== 0;
          return !hasProduto; // Retornar apenas registros SEM produto
        });
        
      } else {
        // Se não tiver campo PRODUTO, usar o primeiro registro encontrado
        // Mas verificar pelo NAME para garantir que é o registro de dados completos
        existingRecord = elements.find(el => {
          const name = el.NAME || '';
          return name.includes('Dados completos da proposta');
        });
        
        if (!existingRecord && elements.length > 0) {
          existingRecord = elements[0];
        }
      }
      
      if (existingRecord && existingRecord.ID) {
        // Atualizar registro existente
        updateProposalDataRecord(existingRecord.ID, fields);
      } else {
        // Criar novo registro
        createProposalDataRecord(dealId, quoteId, fields, uniqueCode);
      }
    }
  );
}

/**
 * Cria um novo registro de dados completos da proposta
 */
function createProposalDataRecord(dealId, quoteId, fields, uniqueCode) {
  const F = window.LIST_FIELD_CODES || LIST_FIELD_CODES || {};
  
  // Limpar campos undefined, null ou vazios para evitar erros
  // Também remover campos que não devem ser salvos (PREVIEW_TEXT, SORT, ACTIVE_FROM, etc)
  const cleanFields = {};
  const camposProibidos = ['PREVIEW_TEXT', 'SORT', 'ACTIVE_FROM', 'ACTIVE_TO', 'DETAIL_TEXT', 'DETAIL_PICTURE', 'PREVIEW_PICTURE'];
  
  // Garantir que NAME seja sempre uma string válida
  cleanFields.NAME = String(`Dados completos da proposta #${quoteId} - Negócio #${dealId}`);
  
  // IMPORTANTE: Garantir que NEGOCIO seja número (dealId), não o NAME
  const NEGOCIO_FIELD = F["NEGOCIO"];
  if (NEGOCIO_FIELD) {
    cleanFields[NEGOCIO_FIELD] = Number(dealId);
  }
  
  Object.keys(fields).forEach(key => {
    // Ignorar campos proibidos
    if (camposProibidos.includes(key)) {
      return;
    }
    
    // NAME já foi definido acima, não sobrescrever
    if (key === 'NAME') {
      return;
    }
    
    // NEGOCIO já foi definido acima como número (dealId), não sobrescrever com texto
    if (key === NEGOCIO_FIELD || key === 'NEGOCIO') {
      return;
    }
    
    const value = fields[key];
    
    // Manter apenas valores válidos
    if (value !== undefined && value !== null && value !== '') {
      cleanFields[key] = value;
    }
  });
  
  const addParams = {
    IBLOCK_TYPE_ID: "lists",
    IBLOCK_ID: LIST_ID,
    ELEMENT_CODE: uniqueCode,
    FIELDS: cleanFields,
  };
  
  
  BX24.callMethod("lists.element.add", addParams, (res) => {
    if (res.error()) {
      const errorData = res.error();
      
      // Tentar extrair informações do erro sem fazer JSON.stringify (pode ter referência circular)
      try {
        if (errorData?.ex) {
        }
      } catch (e) {
      }
      if (typeof logBx24Error === "function") {
        logBx24Error("Salvar dados completos da proposta", res, {
          params: addParams,
          fields,
          dealId,
          quoteId,
        });
      }
      return;
    }
    
    const newId = res.data();
  });
}

/**
 * Atualiza um registro existente de dados completos da proposta
 */
function updateProposalDataRecord(elementId, fields) {
  const F = window.LIST_FIELD_CODES || LIST_FIELD_CODES || {};
  const PRODUTO_FIELD = F["PRODUTO"];
  
  // Limpar campos - remover campos de produtos e campos proibidos
  const cleanFields = {};
  const camposProibidos = ['PREVIEW_TEXT', 'SORT', 'ACTIVE_FROM', 'ACTIVE_TO', 'DETAIL_TEXT', 'DETAIL_PICTURE', 'PREVIEW_PICTURE'];
  const camposDeProduto = ['PRODUTO', 'VALOR_CUSTO', 'VALOR_VENDA', 'QTD', 'MARGEM', 'NOME_PRODUTO', 'MOEDA', 'GRUPO', 'TIPO_ITEM'];
  
  Object.keys(fields).forEach(key => {
    // Ignorar campos proibidos
    if (camposProibidos.includes(key)) {
      return;
    }
    
    // IMPORTANTE: Ignorar campos de produtos - este registro é apenas para dados completos
    if (camposDeProduto.includes(key) || key === PRODUTO_FIELD) {
      return;
    }
    
    const value = fields[key];
    
    // Manter apenas valores válidos
    if (value !== undefined && value !== null && value !== '') {
      cleanFields[key] = value;
    }
  });
  
  const updateParams = {
    IBLOCK_TYPE_ID: "lists",
    IBLOCK_ID: LIST_ID,
    ELEMENT_ID: elementId,
    FIELDS: cleanFields,
  };
  
  
  BX24.callMethod("lists.element.update", updateParams, (res) => {
    if (res.error()) {
      if (typeof logBx24Error === "function") {
        logBx24Error("Atualizar dados completos da proposta", res, {
          params: updateParams,
          fields,
          elementId,
        });
      }
      return;
    }
    
  });
}

/* ============================================================
   QUOTE: generateQuote
   ============================================================ */
let _generateQuoteRunning = false;

function uxToastProposal(msg, type) {
  if (typeof window.showToast === "function") window.showToast(msg, type || "info");
  else alert(msg);
}

function setGenerateProposalButtonBusy(busy, opts) {
  opts = opts || {};
  var btn = document.getElementById("btn-generate");
  var hint = document.getElementById("proposal-download-hint");
  if (btn) {
    btn.disabled = !!busy;
    btn.setAttribute("aria-busy", busy ? "true" : "false");
    btn.classList.toggle("btn-generate--idle", !busy);
    btn.classList.toggle("btn-generate--loading", !!busy);
    if (busy) {
      btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>Gerando proposta…';
    } else {
      btn.innerHTML = "🚀 Gerar proposta";
    }
  }
  if (hint) {
    if (busy && opts.quoteId != null && typeof window.suggestProposalFilename === "function") {
      var deal = window.SELECTED_DEAL || (typeof SELECTED_DEAL !== "undefined" ? SELECTED_DEAL : null);
      hint.style.display = "block";
      hint.textContent =
        "Arquivo sugerido: " + window.suggestProposalFilename(deal && deal.ID, opts.quoteId);
    } else if (!busy && !opts.keepHint) {
      hint.style.display = "none";
      hint.textContent = "";
    }
  }
}

var _proposalGenProgressHideTimer = null;

function proposalGenProgressClearTimer() {
  if (_proposalGenProgressHideTimer) {
    clearTimeout(_proposalGenProgressHideTimer);
    _proposalGenProgressHideTimer = null;
  }
}

function ensureQuoteResultEl() {
  var el = document.getElementById("quote-result");
  if (!el) {
    el = document.createElement("div");
    el.id = "quote-result";
    el.className = "quote-result";
    var btnGenerate = document.getElementById("btn-generate");
    if (btnGenerate && btnGenerate.parentNode) {
      btnGenerate.parentNode.insertBefore(el, btnGenerate.nextSibling);
    }
  } else if (!el.classList.contains("quote-result")) {
    el.classList.add("quote-result");
  }
  return el;
}

function setQuoteResultMessage(text, variant) {
  var el = ensureQuoteResultEl();
  el.removeAttribute("style");
  el.textContent = text || "";
  el.classList.remove(
    "quote-result--info",
    "quote-result--error",
    "quote-result--success",
    "quote-success",
    "is-visible"
  );
  if (variant === "error") {
    el.classList.add("quote-result--error", "is-visible");
  } else if (variant === "success") {
    el.classList.add("quote-result--success", "is-visible");
  } else {
    el.classList.add("quote-result--info", "is-visible");
  }
}

function setQuoteResultHTML(html, variant) {
  var el = ensureQuoteResultEl();
  el.removeAttribute("style");
  el.innerHTML = html || "";
  el.classList.remove(
    "quote-result--info",
    "quote-result--error",
    "quote-result--success",
    "quote-success",
    "is-visible"
  );
  if (variant === "error") {
    el.classList.add("quote-result--error", "is-visible");
  } else if (variant === "success") {
    el.classList.add("quote-result--success", "quote-success", "is-visible");
  } else {
    el.classList.add("quote-result--info", "is-visible");
  }
}

function proposalGenProgressShow() {
  proposalGenProgressClearTimer();
  var root = document.getElementById("proposal-gen-progress");
  if (!root) return;
  root.classList.remove("proposal-gen-progress--hidden");
  root.classList.remove("proposal-gen-progress--error");
  root.setAttribute("aria-busy", "true");
}

function proposalGenProgressHide() {
  proposalGenProgressClearTimer();
  var root = document.getElementById("proposal-gen-progress");
  if (!root) return;
  root.classList.add("proposal-gen-progress--hidden");
  root.setAttribute("aria-busy", "false");
  root.classList.remove("proposal-gen-progress--error");
  var fill = document.getElementById("proposal-gen-progress-fill");
  if (fill) fill.style.width = "0%";
  var label = document.getElementById("proposal-gen-progress-label");
  if (label) label.textContent = "";
  root.querySelectorAll(".proposal-gen-progress__steps li").forEach(function (li) {
    li.classList.remove("is-active", "is-done");
  });
}

function proposalGenProgressSetSteps(activeIndex, percent, message) {
  var root = document.getElementById("proposal-gen-progress");
  if (!root) return;
  root.classList.remove("proposal-gen-progress--error");
  var label = document.getElementById("proposal-gen-progress-label");
  var fill = document.getElementById("proposal-gen-progress-fill");
  if (label && message != null && message !== "") label.textContent = message;
  if (fill && percent != null) fill.style.width = Math.min(100, Math.max(0, percent)) + "%";
  var items = root.querySelectorAll(".proposal-gen-progress__steps li");
  for (var i = 0; i < items.length; i++) {
    items[i].classList.remove("is-active", "is-done");
    if (i < activeIndex) items[i].classList.add("is-done");
    else if (i === activeIndex) items[i].classList.add("is-active");
  }
}

function proposalGenProgressComplete(message) {
  proposalGenProgressSetSteps(3, 100, message || "Concluído.");
  var root = document.getElementById("proposal-gen-progress");
  if (root) {
    root.querySelectorAll(".proposal-gen-progress__steps li").forEach(function (li) {
      li.classList.remove("is-active");
      li.classList.add("is-done");
    });
  }
  proposalGenProgressClearTimer();
  _proposalGenProgressHideTimer = setTimeout(function () {
    proposalGenProgressHide();
  }, 4500);
}

function proposalGenProgressFail(message, percent) {
  proposalGenProgressShow();
  var root = document.getElementById("proposal-gen-progress");
  if (root) root.classList.add("proposal-gen-progress--error");
  var label = document.getElementById("proposal-gen-progress-label");
  var fill = document.getElementById("proposal-gen-progress-fill");
  if (label) label.textContent = message || "Falha na geração.";
  if (fill) fill.style.width = (percent != null ? Math.min(100, Math.max(0, percent)) : 100) + "%";
  if (root) {
    root.querySelectorAll(".proposal-gen-progress__steps li").forEach(function (li) {
      li.classList.remove("is-active", "is-done");
    });
  }
  proposalGenProgressClearTimer();
  _proposalGenProgressHideTimer = setTimeout(function () {
    proposalGenProgressHide();
  }, 9000);
}

/**
 * Antes de gerar proposta / PDF: lê campos das etapas (incl. objetivo só-leitura em div),
 * atualiza CLIENT_OPTIONS a partir da empresa e alinha AppState → window (produtos/serviços).
 */
function flushWizardFieldsToClientOptions() {
  try {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== "object") {
      window.CLIENT_OPTIONS = {};
    }
    var CO = window.CLIENT_OPTIONS;

    var pag = document.getElementById("proposal-pagamento");
    if (pag && typeof pag.value === "string") {
      var pv = String(pag.value || "").trim();
      if (pv) CO.proposalPagamento = pv;
    }
    var pr = document.getElementById("proposal-prazo-entrega");
    if (pr && typeof pr.value !== "undefined") {
      var rawPz = String(pr.value || "").trim();
      if (rawPz !== "") {
        var nPz = Number(rawPz.replace(",", "."));
        if (!isNaN(nPz) && nPz > 0) CO.proposalPrazoEntrega = nPz;
      }
    }
    var objEl = document.getElementById("proposal-objective");
    if (objEl) {
      var objTxt = "";
      if (typeof objEl.value === "string") objTxt = String(objEl.value || "").trim();
      else objTxt = String(objEl.textContent || "").replace(/\u2014/g, "-").trim();
      if (objTxt && objTxt !== "—" && objTxt !== "-") CO.proposalObjective = objTxt;
    }
    var alt0 = document.getElementById("proposal-alteracao-step0");
    var alt = document.getElementById("proposal-alteracao");
    var av = "";
    if (alt0 && typeof alt0.value === "string") av = String(alt0.value);
    else if (alt && typeof alt.value === "string") av = String(alt.value);
    CO.proposalAlteracao = av;
    var cfat = document.getElementById("proposal-cnpj-faturamento");
    if (cfat && typeof cfat.value === "string") {
      var cv = String(cfat.value || "").trim();
      if (cv) CO.proposalCnpjFaturamento = cv;
    }
    var cent = document.getElementById("proposal-cnpj-entrega");
    if (cent && typeof cent.value === "string") {
      var cv2 = String(cent.value || "").trim();
      if (cv2) CO.proposalCnpjEntrega = cv2;
    }

    if (window.COMPANY_DATA && typeof window.prefillClientOptionsFromCompany === "function") {
      window.prefillClientOptionsFromCompany(window.COMPANY_DATA);
    }

    var S = window.AppState || {};
    if (S.SELECTED_PRODUCTS && typeof S.SELECTED_PRODUCTS === "object") {
      if (!window.SELECTED_PRODUCTS) window.SELECTED_PRODUCTS = {};
      Object.keys(S.SELECTED_PRODUCTS).forEach(function (k) {
        window.SELECTED_PRODUCTS[k] = S.SELECTED_PRODUCTS[k];
      });
    }
    if (S.SELECTED_SERVICES_CATALOG && typeof S.SELECTED_SERVICES_CATALOG === "object") {
      if (!window.SELECTED_SERVICES_CATALOG) window.SELECTED_SERVICES_CATALOG = {};
      Object.keys(S.SELECTED_SERVICES_CATALOG).forEach(function (k) {
        window.SELECTED_SERVICES_CATALOG[k] = S.SELECTED_SERVICES_CATALOG[k];
      });
    }
    if (Array.isArray(S.MANUAL_SERVICES) && S.MANUAL_SERVICES.length) {
      window.MANUAL_SERVICES = S.MANUAL_SERVICES.slice();
    }
  } catch (e) {
    console.warn("[flushWizardFieldsToClientOptions]", e);
  }
}
window.flushWizardFieldsToClientOptions = flushWizardFieldsToClientOptions;

function generateQuote() {
  if (_generateQuoteRunning) {
    return;
  }
  _generateQuoteRunning = true;
  setTimeout(function () {
    _generateQuoteRunning = false;
  }, 60000);

  try {
    const deal = window.SELECTED_DEAL || SELECTED_DEAL;
    if (!deal || !deal.ID) {
      _generateQuoteRunning = false;
      setGenerateProposalButtonBusy(false);
      uxToastProposal("Selecione um negócio primeiro.", "error");
      return;
    }

    flushWizardFieldsToClientOptions();
    const clientOpts = window.CLIENT_OPTIONS || CLIENT_OPTIONS || {};
    const pagamento = (clientOpts.proposalPagamento || "").trim();
    if (!pagamento) {
      _generateQuoteRunning = false;
      setGenerateProposalButtonBusy(false);
      uxToastProposal(
        'Preencha a forma de pagamento na etapa Prazos antes de gerar a proposta.',
        "error"
      );
      if (typeof setStep4FieldError === "function") {
        setStep4FieldError("pagamento", "Informe a forma de pagamento.");
      }
      const pagamentoInput = document.getElementById("proposal-pagamento");
      if (pagamentoInput && pagamentoInput.focus) pagamentoInput.focus();
      return;
    }

    const prazoRaw = clientOpts.proposalPrazoEntrega;
    const prazoNum = Number(prazoRaw);
    const prazoOk =
      prazoRaw !== undefined &&
      prazoRaw !== null &&
      prazoRaw !== "" &&
      !isNaN(prazoNum) &&
      prazoNum > 0;
    if (!prazoOk) {
      _generateQuoteRunning = false;
      setGenerateProposalButtonBusy(false);
      uxToastProposal(
        "Informe o prazo de entrega em dias (maior que zero) na etapa Prazos.",
        "error"
      );
      if (typeof setStep4FieldError === "function") {
        setStep4FieldError("prazo", "Informe o prazo de entrega em dias (número maior que zero).");
      }
      const prazoInput = document.getElementById("proposal-prazo-entrega");
      if (prazoInput && prazoInput.focus) prazoInput.focus();
      return;
    }

    const appState = window.AppState || {};
    const selectedProducts =
      appState.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || SELECTED_PRODUCTS || {};
    const selectedServices =
      appState.SELECTED_SERVICES_CATALOG ||
      window.SELECTED_SERVICES_CATALOG ||
      SELECTED_SERVICES_CATALOG ||
      {};
    const manualServices =
      appState.MANUAL_SERVICES || window.MANUAL_SERVICES || MANUAL_SERVICES || [];

    const rows = [];
    let hasServices = false;

    // PRODUCT_ROWS recebe APENAS produtos (HW/SW/LC/ST), nunca serviços (SRV).
    // Serviços vão para o documento via values.Services (array customizado).
    if (clientOpts.hasProducts !== false && Object.keys(selectedProducts).length > 0) {
      Object.keys(selectedProducts).forEach((id) => {
        const p = selectedProducts[id];
        if (!p || !p.ID) return;
    
        if (!isRealProductItem(p)) {
          return;
        }

        const priceVal = Number(p.SALE || p.PRICE) || 0;
        const qtyVal = Number(p.QUANTITY) || 1;
        const curVal = p.CURRENCY_ID || "BRL";
        const catPid =
          p.PRODUCT_ID != null && p.PRODUCT_ID !== "" ? Number(p.PRODUCT_ID) : NaN;

        if (!isNaN(catPid) && catPid > 0) {
          rows.push({
            PRODUCT_ID: catPid,
            PRICE: priceVal,
            QUANTITY: qtyVal,
            CURRENCY_ID: curVal,
          });
        } else {
          rows.push({
            PRODUCT_NAME: String(p.NAME || p.DESCRIPTION || "").trim() || "Item",
            PRICE: priceVal,
            QUANTITY: qtyVal,
            CURRENCY_ID: curVal,
          });
        }
      });
    }

    // Apenas verificar se há serviços (NÃO adicioná-los ao PRODUCT_ROWS)
    const serviceLikeInsideProducts = Object.values(selectedProducts).some(p => looksLikeServiceItem(p));

if (
  clientOpts.hasServices !== false &&
  (
    Object.keys(selectedServices).length > 0 ||
    manualServices.length > 0 ||
    serviceLikeInsideProducts
  )
) {
  hasServices = true;
}
    if (!rows.length && !hasServices) {
      _generateQuoteRunning = false;
      setGenerateProposalButtonBusy(false);
      uxToastProposal("Adicione ao menos um produto ou serviço.", "error");
      return;
    }

    setGenerateProposalButtonBusy(true);
    proposalGenProgressShow();
    proposalGenProgressSetSteps(0, 12, "Criando proposta no CRM...");

    let comments =
      "Opções do cliente:\n" +
      "• Faturamento: " +
      (clientOpts.faturamentoUF === "SP"
        ? "São Paulo (SP)"
        : "Outro estado: " + clientOpts.faturamentoUF) +
      "\n" +
      "• Isento de ICMS: " +
      (clientOpts.isentoICMS ? "Sim" : "Não") +
      "\n\n" +
      "Itens desta proposta:\n";

      Object.keys(selectedProducts).forEach((id) => {
        const p = selectedProducts[id];
        if (!p) return;
      
        if (!isRealProductItem(p)) {
          comments += `• SERVIÇO (detectado em produtos) — ${p.NAME} | Venda: ${p.SALE} | Moeda: ${p.CURRENCY_ID} | Qtd: ${p.QUANTITY}\n`;
          return;
        }
      
        comments += `• PRODUTO — ${p.NAME} | Venda: ${p.SALE} | Moeda: ${p.CURRENCY_ID} | Qtd: ${p.QUANTITY}\n`;
      });
    Object.keys(selectedServices).forEach((id) => {
      const s = selectedServices[id];
      comments += `• SERVIÇO (catálogo) — ${s.NAME} | Venda: ${s.SALE} | Moeda: ${s.CURRENCY_ID} | Qtd: ${s.QUANTITY}\n`;
    });
    manualServices.forEach((s) => {
      comments += `• SERVIÇO (manual) — ${s.NAME} | Venda: ${s.SALE} | Moeda: ${s.CURRENCY_ID} | Qtd: ${s.QUANTITY}\n`;
    });

    const quoteFields = {
      TITLE: "Proposta para negócio #" + deal.ID + " - " + (deal.TITLE || ""),
      DEAL_ID: deal.ID,
      CURRENCY_ID: deal.CURRENCY_ID || "BRL",
      PRODUCT_ROWS: rows,
      COMMENTS: comments,
    };

    if (deal.CONTACT_ID) quoteFields.CONTACT_ID = deal.CONTACT_ID;
    if (deal.COMPANY_ID) quoteFields.COMPANY_ID = deal.COMPANY_ID;

    ensureQuoteResultEl();
    setQuoteResultMessage("Gerando proposta...", "info");

    BX24.callMethod("crm.quote.add", { fields: quoteFields }, (res) => {
      if (res.error()) {
        const errorMsg = "Erro ao gerar proposta: " + res.error();
        proposalGenProgressFail(errorMsg, 28);
        setQuoteResultMessage(errorMsg, "error");
        _generateQuoteRunning = false;
        setGenerateProposalButtonBusy(false);
        uxToastProposal(errorMsg, "error");
        return;
      }

      const quoteId = res.data();
      setGenerateProposalButtonBusy(true, { quoteId: quoteId });
      proposalGenProgressSetSteps(1, 38, "Proposta criada. Atualizando título e lista de versões...");
      setQuoteResultMessage(
        "Proposta criada (ID " + quoteId + "). Sincronizando com a lista 59...",
        "info"
      );

      // Atualizar título para incluir ID
      const updatedTitle = "Proposta comercial " + quoteId;
      BX24.callMethod(
        "crm.quote.update",
        { id: quoteId, fields: { TITLE: updatedTitle } },
        () => {
          // Os produtos já foram salvos na proposta (PRODUCT_ROWS no crm.quote.add).
          // NÃO alteramos os produtos do negócio - eles permanecem como estão.
          continueAfterProductRows(deal.ID, quoteId, comments);
        }
      );
    });
  } catch (error) {
    _generateQuoteRunning = false;
    setGenerateProposalButtonBusy(false);
    proposalGenProgressHide();
    uxToastProposal("Erro ao gerar proposta: " + error.message, "error");
    setQuoteResultMessage("Erro: " + error.message, "error");
  }
}

// Flag para evitar duplicação de salvamento
let isSavingToDatabase = false;

/**
 * Grava na lista 59 assim que existir quoteId — não depende da fila (engenharia / responsável / supervisor).
 * Define window._versionListRowPinnedForDoc para buscarControleProposta reutilizar o mesmo ELEMENT_ID e não duplicar linha.
 */
function persistVersionListRowEarly(dealId, quoteId) {
  return new Promise(function (resolve, reject) {
    if (!dealId || quoteId == null || quoteId === "") {
      listSaveDiagMerge59({
        phase: "early_skipped",
        reason: "missing_deal_or_quote",
        dealId: dealId,
        quoteId: quoteId,
      });
      resolve(null);
      return;
    }
    var qNum = Number(quoteId);
    var dNum = Number(dealId);
    if (isNaN(qNum) || qNum <= 0 || isNaN(dNum) || dNum <= 0) {
      listSaveDiagMerge59({
        phase: "early_skipped",
        reason: "invalid_numeric_deal_or_quote",
        dealId: dealId,
        quoteId: quoteId,
        dNum: dNum,
        qNum: qNum,
      });
      resolve(null);
      return;
    }
    listSaveDiagTrace("list59:persistVersionListRowEarly_start", { dealId: dNum, quoteId: qNum });
    listSaveDiagMerge59({ phase: "early_in_progress", dealId: dNum, quoteId: qNum });
    getAllVersionsFromList(dNum, null)
      .then(function (elements) {
        var nextVersion = calculateNextVersion(elements);
        var clientOpts = window.CLIENT_OPTIONS || CLIENT_OPTIONS || {};
        var now = new Date();
        var day = String(now.getDate()).padStart(2, "0");
        var month = String(now.getMonth() + 1).padStart(2, "0");
        var year = now.getFullYear();
        var dataFormatada = day + "/" + month + "/" + year;
        var alteracaoTexto =
          (clientOpts.proposalAlteracao || "").trim() || "Proposta gerada em " + dataFormatada;
        var cu = window.CURRENT_USER || (typeof CURRENT_USER !== "undefined" ? CURRENT_USER : null);
        var autorP =
          cu && cu.ID
            ? getUserName(cu.ID).then(function (n) {
                return n && typeof n === "string" ? n : "";
              })
            : Promise.resolve("");
        return autorP.then(function (autorNome) {
          return saveNewVersion(dNum, qNum, nextVersion, alteracaoTexto, autorNome).then(function (elementId) {
            return {
              elementId: elementId,
              nextVersion: nextVersion,
              dataFormatada: dataFormatada,
              alteracaoTexto: alteracaoTexto,
              autorNome: autorNome || "",
            };
          });
        });
      })
      .then(function (meta) {
        var eid = meta && meta.elementId != null ? Number(meta.elementId) : NaN;
        if (meta && !isNaN(eid) && eid > 0) {
          window._versionListRowPinnedForDoc = {
            dealId: dNum,
            quoteId: qNum,
            elementId: eid,
            ts: Date.now(),
            nextVersion: meta.nextVersion,
            dataFormatada: meta.dataFormatada,
            alteracaoTexto: meta.alteracaoTexto,
            autorNome: meta.autorNome,
          };
          window._versionListAttachElementId = eid;
          listSaveDiagMerge59({
            phase: "early_saved",
            elementId: eid,
            nextVersion: meta.nextVersion,
            iblockId: window.VERSION_LIST_ID || (typeof VERSION_LIST_ID !== "undefined" ? VERSION_LIST_ID : 59),
          });
        } else {
          listSaveDiagMerge59({
            phase: "early_no_element_id",
            meta: meta,
          });
        }
        resolve(meta && !isNaN(eid) ? eid : null);
      })
      .catch(function (err) {
        listSaveDiagPush59Error({ phase: "persistVersionListRowEarly", message: err && err.message ? err.message : String(err) });
        listSaveDiagMerge59({ phase: "early_failed", lastError: err && err.message ? err.message : String(err) });
        reject(err);
      });
  });
}

window.persistVersionListRowEarly = persistVersionListRowEarly;

function continueAfterProductRows(dealId, quoteId, comments) {
  // Proteção contra duplicação: se já está salvando, não executar novamente
  if (isSavingToDatabase) {
    listSaveDiagTrace("continueAfterProductRows:blocked_isSavingToDatabase", { dealId: dealId, quoteId: quoteId });
    return;
  }
  
  try {
    isSavingToDatabase = true;
    window._lastListSaveDealId = dealId != null ? Number(dealId) : null;
    listSaveDiagInitRun(dealId, quoteId);
    listSaveDiagTrace("continueAfterProductRows:start", { dealId: dealId, quoteId: quoteId });
    flushWizardFieldsToClientOptions();
    var _vCollectSuffix =
      typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()
        ? "da base de versões"
        : "da lista 59";
    proposalGenProgressSetSteps(1, 48, "Coletando dados do formulário e " + _vCollectSuffix + "...");

    // IMPORTANTE: Capturar valores dos campos do formulário antes de salvar
    // Isso garante que valores digitados pelo usuário sejam salvos
    const prazoField = document.getElementById('proposal-prazo-entrega');
    if (prazoField) {
      const isInputLike = typeof prazoField.value !== 'undefined';
      const rawPrazo = isInputLike
        ? String(prazoField.value || '').trim()
        : String(prazoField.textContent || '').trim();

      if (rawPrazo && rawPrazo !== '' && rawPrazo !== '—' && rawPrazo !== '-') {
        // Aceita formatos como "30", "30 dias", "30,0"
        const normalized = rawPrazo.replace(',', '.');
        const match = normalized.match(/-?\d+(?:\.\d+)?/);
        const prazoValue = match ? Number(match[0]) : NaN;

        if (!isNaN(prazoValue) && prazoValue > 0 && prazoValue < 1000) {
          window.CLIENT_OPTIONS.proposalPrazoEntrega = prazoValue;
        } else {
          // Não limpar automaticamente para evitar perder prazo já carregado de versão/deal.
        }
      } else if (isInputLike) {
        // Só limpa quando o campo é input e veio realmente vazio (edição intencional).
        window.CLIENT_OPTIONS.proposalPrazoEntrega = undefined;
      } else {
      }
    } else {
    }
    
    const pagamentoField = document.getElementById('proposal-pagamento');
    if (pagamentoField && pagamentoField.value) {
      window.CLIENT_OPTIONS.proposalPagamento = String(pagamentoField.value).trim();
    }
    
    const objetivoField = document.getElementById('proposal-objective');
    if (objetivoField) {
      if (typeof objetivoField.value === 'string' && objetivoField.value.trim()) {
        window.CLIENT_OPTIONS.proposalObjective = String(objetivoField.value).trim();
      } else {
        var _ot = String(objetivoField.textContent || '').replace(/\u2014/g, '-').trim();
        if (_ot && _ot !== '—' && _ot !== '-') {
          window.CLIENT_OPTIONS.proposalObjective = _ot;
        }
      }
    }
    
    const cnpjFaturamentoField = document.getElementById('proposal-cnpj-faturamento');
    if (cnpjFaturamentoField) {
      const cnpjValue = String(cnpjFaturamentoField.value || '').trim();
      if (cnpjValue && cnpjValue !== '') {
        window.CLIENT_OPTIONS.proposalCnpjFaturamento = cnpjValue;
      } else {
        window.CLIENT_OPTIONS.proposalCnpjFaturamento = undefined;
      }
    } else {
    }
    
    const cnpjEntregaField = document.getElementById('proposal-cnpj-entrega');
    if (cnpjEntregaField && cnpjEntregaField.value) {
      window.CLIENT_OPTIONS.proposalCnpjEntrega = String(cnpjEntregaField.value).trim();
    }
    
    // Escolher cenário conforme combinação de produtos/serviços.
    const appState = window.AppState || {};
    const selectedProducts =
      appState.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || SELECTED_PRODUCTS || {};
    const selectedServices =
      appState.SELECTED_SERVICES_CATALOG ||
      window.SELECTED_SERVICES_CATALOG ||
      SELECTED_SERVICES_CATALOG ||
      {};
    const manualServices =
      appState.MANUAL_SERVICES || window.MANUAL_SERVICES || MANUAL_SERVICES || [];

    const productCount = Object.values(selectedProducts).filter(p => isRealProductItem(p)).length;
    const serviceCount =
      Object.values(selectedProducts).filter(p => looksLikeServiceItem(p)).length +
      Object.keys(selectedServices).length +
      manualServices.length;

    let scenario = "produtos";
    if (productCount > 0 && serviceCount > 0) {
      scenario = "misto";
    } else if (serviceCount > 0 && productCount === 0) {
      scenario = "servicos";
    }

    function finishAndGenerateDoc() {
      proposalGenProgressSetSteps(1, 62, "Salvando itens na lista de produtos...");
      setQuoteResultMessage("Salvando itens na lista...", "info");
      salvarItensNaLista(dealId, quoteId);
      proposalGenProgressSetSteps(2, 72, "Montando e gerando documento DOCX...");
      setQuoteResultMessage("Gerando documento...", "info");
      createDocumentAccordingToTemplate(scenario, dealId, quoteId, comments);
      setTimeout(function () {
        isSavingToDatabase = false;
      }, 60000);
    }

    var _vRegSuffix =
      typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()
        ? "no banco de dados"
        : "na lista 59";
    proposalGenProgressSetSteps(1, 55, "Registrando versão " + _vRegSuffix + "...");
    setQuoteResultMessage("Registrando versão " + _vRegSuffix + "...", "info");
    persistVersionListRowEarly(dealId, quoteId)
      .then(function () {
        finishAndGenerateDoc();
      })
      .catch(function () {
        listSaveDiagTrace("list59:early_persist_catch_continuing_doc", {
          note: "Documento/lista 55 seguem; veja list59.errors em _listSaveDiag",
        });
        window._versionListRowPinnedForDoc = null;
        finishAndGenerateDoc();
      });
  } catch (err) {
    isSavingToDatabase = false; // Resetar flag em caso de erro
    _generateQuoteRunning = false;
    if (typeof setGenerateProposalButtonBusy === "function") setGenerateProposalButtonBusy(false);
    if (typeof uxToastProposal === "function") {
      uxToastProposal("Erro ao continuar: " + err.message, "error");
    }
    proposalGenProgressFail("Erro ao continuar: " + err.message, 50);
    setQuoteResultMessage("Erro ao continuar: " + err.message, "error");
  }
}

/* ============================================================
   DOC: Geração de documento via backend (docxtemplater)
   ============================================================ */
function createDocumentAccordingToTemplate(scenario, dealId, quoteId, comments) {
  proposalGenProgressSetSteps(2, 76, "Gerando documento (tabelas dinâmicas)...");
  setQuoteResultMessage("Gerando documento (tabelas dinâmicas)...", "info");
  generateDocumentForEntity(
    null,
    ENTITY_TYPE_ID_DEAL,
    dealId,
    quoteId,
    comments,
    dealId,
    { scenario }
  );
}

/* ============================================================
   Engenharia (SPA 178 / cat 5)
   ============================================================ */
function buscarDadosEngenharia(dealId) {
  return new Promise((resolve) => {
    try {
      const etapasValidas = [
        "DT178_5:NEW",
        "DT178_5:UC_KS47WB",
        "DT178_5:CLIENT",
        "DT178_5:UC_YQUEN1",
        "DT178_5:SUCCESS",
        "DT178_5:FAIL",
      ];

      BX24.callMethod(
        "crm.item.list",
        {
          entityTypeId: 178,
          filter: { parentId2: Number(dealId) },
          order: { id: "DESC" },
          select: ["id", "stageId", "assignedById", "title", "parentId2"],
        },
        (res) => {
          if (res.error()) return resolve(null);

          const data = res.data();
          const items = data?.items || [];
          
          if (!items.length) {
            return resolve(null);
          }

          const card = items[0];
          
          if (!etapasValidas.includes(card.stageId)) {
            return resolve(null);
          }

          const assignedById = card.assignedById;
          if (!assignedById) {
            return resolve({
              stageId: card.stageId,
              responsavelId: null,
              responsavelNome: null,
              responsavelEmail: null,
              responsavelPersonalPhone: null,
              responsavelWorkPhone: null,
            });
          }

          const ramalField = window.USER_RAMAL_FIELD || "UF_PHONE_INNER";
          BX24.callMethod("user.get", {
            ID: assignedById,
            select: ["ID", "NAME", "LAST_NAME", "EMAIL", "WORK_PHONE", "PERSONAL_MOBILE", "PERSONAL_PHONE", ramalField]
          }, (userRes) => {
            if (userRes.error()) {
              return resolve({
                stageId: card.stageId,
                responsavelId: assignedById,
                responsavelNome: null,
                responsavelEmail: null,
                responsavelPersonalPhone: null,
                responsavelWorkPhone: null,
                responsavelExtension: null,
              });
            }
            
            const u = (!userRes.error() && userRes.data()?.[0]) ? userRes.data()[0] : null;
            const personalPhone = u ? (u.PERSONAL_MOBILE || u.PERSONAL_PHONE || "").toString().trim() : null;
            const workPhone = u ? (u.WORK_PHONE || "").toString().trim() : null;
            const phoneForDocument = [personalPhone, workPhone].filter(Boolean).join(" | ") || null;
            const ramal = u && (u[ramalField] != null && u[ramalField] !== "") ? String(u[ramalField]).trim() : null;

            const resultado = {
              stageId: card.stageId,
              responsavelId: assignedById,
              responsavelNome: u ? [u.NAME, u.LAST_NAME].filter(Boolean).join(" ") : null,
              responsavelEmail: u ? u.EMAIL || "" : null,
              responsavelPersonalPhone: personalPhone || null,
              responsavelWorkPhone: workPhone || null,
              responsavelPhone: phoneForDocument || null,
              responsavelExtension: ramal,
            };
            
            
            resolve(resultado);
          });
        }
      );
    } catch (e) {
      resolve(null);
    }
  });
}

/* ============================================================
   CONTROLE DE PROPOSTA: Versões
   ============================================================ */

// Cache de usuários para evitar múltiplas chamadas user.get
const userCache = {};

function getUserName(userId) {
  return new Promise((resolve) => {
    if (!userId) {
      resolve("");
      return;
    }

    // Verifica cache
    if (userCache[userId]) {
      resolve(userCache[userId]);
      return;
    }

    // Busca usuário
    BX24.callMethod("user.get", { ID: userId }, (res) => {
      if (res.error()) {
        dlog("[Controle Proposta] Erro ao buscar usuário:", userId, res.error());
        resolve("");
        return;
      }

      const u = (!res.error() && res.data()?.[0]) ? res.data()[0] : null;
      const nome = u ? [u.NAME, u.LAST_NAME].filter(Boolean).join(" ") : "";
      
      // Salva no cache
      if (nome) userCache[userId] = nome;
      
      resolve(nome);
    });
  });
}

/**
 * Normaliza o retorno de lists.element.get (array, {elements}, {result}, mapa por ID).
 */
function parseListsElementGetData(data) {
  if (data == null) return [];
  if (Array.isArray(data)) {
    return data.filter(function (row) {
      return row && typeof row === "object";
    });
  }
  if (typeof data !== "object") return [];
  if (Array.isArray(data.elements)) return parseListsElementGetData(data.elements);
  if (Array.isArray(data.result)) return parseListsElementGetData(data.result);
  var vals = Object.values(data);
  if (!vals.length) return [];
  var first = vals[0];
  if (first && typeof first === "object" && (first.ID != null || first.id != null || first.NAME !== undefined || first.IBLOCK_ID != null))
    return vals.filter(function (row) { return row && typeof row === "object"; });
  return [];
}

/**
 * Verifica se a linha da lista de versão pertence ao negócio (Bitrix devolve PROPERTY_* como VALUE, ID, objeto aninhado, "8401.0000", etc.).
 * Fallback: NAME gerado pelo app — "Versão N - Negócio #8401".
 */
function elementVersionListRowMatchesDeal(el, propertyId, dealId) {
  var want = Number(dealId);
  if (!el || isNaN(want)) return false;

  function normScalar(x) {
    if (x == null || x === "") return false;
    var s = String(x).replace(/^(D|L|C|Q)_/i, "").replace(/\s/g, "").trim();
    s = s.replace(/\.0+$/, "");
    if (s === String(want)) return true;
    var n = parseInt(s, 10);
    return !isNaN(n) && n === want;
  }

  function walk(x) {
    if (x == null) return false;
    if (Array.isArray(x)) return x.some(walk);
    if (typeof x === "object") {
      if (x.VALUE !== undefined) return walk(x.VALUE);
      if (x.value !== undefined) return walk(x.value);
      if (x.ID !== undefined && walk(x.ID)) return true;
      if (x.TEXT !== undefined && normScalar(x.TEXT)) return true;
      var k;
      for (k in x) {
        if (Object.prototype.hasOwnProperty.call(x, k) && walk(x[k])) return true;
      }
      return false;
    }
    return normScalar(x);
  }

  if (propertyId && walk(el[propertyId])) return true;

  var keys = Object.keys(el);
  var i;
  for (i = 0; i < keys.length; i++) {
    if (/^PROPERTY_\d+$/i.test(keys[i]) && walk(el[keys[i]])) return true;
  }

  var name = el.NAME != null ? String(el.NAME) : "";
  if (
    name &&
    (new RegExp("#\\s*" + want + "(?:\\D|$)").test(name) ||
      new RegExp("Negócio\\s*#\\s*" + want + "(?:\\D|$)", "i").test(name))
  )
    return true;

  return false;
}

/**
 * Busca todas as versões da proposta na lista
 * @param {number} dealId - ID do negócio
 * @param {number} quoteId - ID da proposta (opcional)
 * @returns {Promise<Array>} Array de elementos da lista
 */
function getAllVersionsFromList(dealId, quoteId) {
  return new Promise(function (resolve) {
    if (!dealId) {
      dlog("[Controle Proposta] dealId não fornecido");
      resolve([]);
      return;
    }

    if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
      if (typeof window.versionApiFetchDealVersions === "function") {
        window
          .versionApiFetchDealVersions(dealId)
          .then(function (rows) {
            resolve(Array.isArray(rows) ? rows : []);
          })
          .catch(function () {
            resolve([]);
          });
      } else {
        resolve([]);
      }
      return;
    }

    var F = typeof window.pickVersionListFieldCodesMap === 'function'
      ? window.pickVersionListFieldCodesMap()
      : (typeof window.getMergedVersionListFieldCodes === 'function'
        ? window.getMergedVersionListFieldCodes()
        : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {}));

    function resolveF(primaryKeys, predicate) {
      for (var pi = 0; pi < primaryKeys.length; pi++) {
        var v = F[primaryKeys[pi]];
        if (v && typeof v === 'string' && v !== primaryKeys[pi]) return v;
      }
      for (var pj = 0; pj < primaryKeys.length; pj++) {
        var v2 = F[primaryKeys[pj]];
        if (v2 && typeof v2 === 'string') return v2;
      }
      if (predicate) {
        var keysF = Object.keys(F);
        for (var fk = 0; fk < keysF.length; fk++) {
          var kk = keysF[fk];
          if (predicate(kk) && typeof F[kk] === 'string' && F[kk] !== kk) return F[kk];
        }
      }
      return null;
    }

    var DEAL_ID_FIELD = resolveF(
      ["DEAL_ID", "NEGOCIO_ID", "NEGOCIO", "DEAL"],
      function(k) { var u = k.toUpperCase(); return u === 'DEAL_ID' || u === 'NEGOCIO_ID' || u === 'NEGOCIO'; }
    );

    dlog("[Controle Proposta] Campos disponíveis:", Object.keys(F));
    dlog("[Controle Proposta] DEAL_ID_FIELD:", DEAL_ID_FIELD);
    dlog("[Controle Proposta] Deal ID:", dealId);

    if (!DEAL_ID_FIELD) {
      resolve([]);
      return;
    }

    var versionListId = window.VERSION_LIST_ID || VERSION_LIST_ID || 59;
    var META = window.VERSION_LIST_FIELD_META || {};
    var dealMeta = META[DEAL_ID_FIELD] || {};

    var primaryVal = typeof window.versionListFilterValueForField === "function"
      ? window.versionListFilterValueForField(DEAL_ID_FIELD, dealId, "deal")
      : Number(dealId);

    var numVal = Number(dealId);
    var strCrm = "D_" + String(dealId);
    var altVal = (String(primaryVal) === String(numVal)) ? strCrm : numVal;

    var candidates = [];
    function addCand(v) {
      if (v === undefined || v === null) return;
      var key = typeof v === "object" ? JSON.stringify(v) : String(v);
      for (var c = 0; c < candidates.length; c++) {
        var ck = typeof candidates[c] === "object" ? JSON.stringify(candidates[c]) : String(candidates[c]);
        if (ck === key) return;
      }
      candidates.push(v);
    }

    addCand(primaryVal);
    addCand(altVal);
    addCand(String(numVal));
    addCand(strCrm);
    if (dealMeta.multiple) {
      addCand([strCrm]);
      addCand([numVal]);
      addCand([String(numVal)]);
    }
    if (Array.isArray(primaryVal) && primaryVal.length) {
      addCand(primaryVal[0]);
    }


    function doFetch(filterValue, cb) {
      var filter = {};
      filter[DEAL_ID_FIELD] = filterValue;
      BX24.callMethod("lists.element.get", {
        IBLOCK_TYPE_ID: "lists",
        IBLOCK_ID: versionListId,
        FILTER: filter,
      }, function (res) {
        if (res.error()) {
          cb([], res.error());
          return;
        }
        cb(parseListsElementGetData(res.data()), null);
      });
    }

    function tryCandidate(index) {
      if (index >= candidates.length) {
        BX24.callMethod("lists.element.get", {
          IBLOCK_TYPE_ID: "lists",
          IBLOCK_ID: versionListId,
        }, function (res) {
          if (res.error()) {
            resolve([]);
            return;
          }
          var all = parseListsElementGetData(res.data());
          var filtered = all.filter(function (el) {
            return elementVersionListRowMatchesDeal(el, DEAL_ID_FIELD, dealId);
          });
          resolve(filtered);
        });
        return;
      }
      doFetch(candidates[index], function (elements) {
        if (elements.length > 0) {
          resolve(elements);
          return;
        }
        tryCandidate(index + 1);
      });
    }

    tryCandidate(0);
  });
}

/**
 * Função auxiliar para extrair valor de objeto Bitrix
 * Movida para fora de buildProposalControlRows para ser reutilizável por calculateNextVersion
 */
function extractValue(value) {
  if (value === undefined || value === null) return "";
  
  // Se for objeto
  if (typeof value === "object") {
    // Campo HTML da lista (S:HTML): { TYPE: 'HTML', TEXT: '...' }
    if (value.TEXT !== undefined && String(value.TYPE || "").toUpperCase() === "HTML") {
      return String(value.TEXT).trim();
    }
    // Tenta várias propriedades comuns do Bitrix
    if (value.VALUE !== undefined) {
      const val = value.VALUE;
      // Se VALUE também for objeto, tenta extrair dele
      if (typeof val === "object" && val !== null) {
        if (val.TEXT !== undefined && String(val.TYPE || "").toUpperCase() === "HTML") {
          return String(val.TEXT).trim();
        }
        if (val.NAME || val.name) {
          const nome = val.NAME || val.name || "";
          const sobrenome = val.LAST_NAME || val.lastName || val.last_name || "";
          return (nome + " " + sobrenome).trim();
        }
        return extractValue(val);
      }
      return String(val).trim();
    }
    if (value.value !== undefined) {
      const val = value.value;
      if (typeof val === "object" && val !== null) {
        if (val.TEXT !== undefined && String(val.TYPE || "").toUpperCase() === "HTML") {
          return String(val.TEXT).trim();
        }
        if (val.NAME || val.name) {
          const nome = val.NAME || val.name || "";
          const sobrenome = val.LAST_NAME || val.lastName || val.last_name || "";
          return (nome + " " + sobrenome).trim();
        }
        return extractValue(val);
      }
      return String(val).trim();
    }
    if (value.TEXT !== undefined) return String(value.TEXT).trim();
    if (value.text !== undefined) return String(value.text).trim();
    
    // Se for objeto de usuário do Bitrix (tem NAME e/ou LAST_NAME)
    if (value.NAME || value.name) {
      const nome = value.NAME || value.name || "";
      const sobrenome = value.LAST_NAME || value.lastName || value.last_name || "";
      const fullName = (nome + " " + sobrenome).trim();
      if (fullName) return fullName;
    }
    if (value.FULL_NAME || value.fullName || value.full_name) {
      return String(value.FULL_NAME || value.fullName || value.full_name).trim();
    }
    
    // Se for array, pega o primeiro elemento
    if (Array.isArray(value) && value.length > 0) {
      return extractValue(value[0]);
    }
    
    // Se tiver apenas uma propriedade, usa ela
    const keys = Object.keys(value);
    if (keys.length === 1) {
      return extractValue(value[keys[0]]);
    }
    
    // Último recurso: converte o objeto para string (mas não [object Object])
    return "";
  }
  
  // Se for string ou número, retorna direto
  return String(value).trim();
}

/**
 * Monta as linhas da tabela de controle de proposta
 * @param {Array} elements - Elementos da lista
 * @returns {Promise<Array>} Array de objetos { DATA, VERSAO, AUTOR, ALTERACAO, _quoteIdStr, _fileRaw }
 */
async function buildProposalControlRows(elements) {
  if (!Array.isArray(elements) || elements.length === 0) {
    dlog("[Controle Proposta] Nenhum elemento para processar");
    return [];
  }

  const F = typeof window.pickVersionListFieldCodesMap === 'function'
    ? window.pickVersionListFieldCodesMap()
    : (typeof window.getMergedVersionListFieldCodes === 'function'
      ? window.getMergedVersionListFieldCodes()
      : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {}));

  // Remove acentos e coloca em maiúsculas para comparação insensível a diacríticos
  const normK = k => k.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Resolve nome lógico → PROPERTY_XXX (retorna o VALOR do mapa, nunca a key)
  function resolveF(primaryKeys, predicate) {
    for (const pk of primaryKeys) {
      const v = F[pk];
      if (v && typeof v === 'string' && v !== pk) return v;
    }
    for (const pk of primaryKeys) {
      const v = F[pk];
      if (v && typeof v === 'string') return v;
    }
    if (predicate) {
      for (const k of Object.keys(F)) {
        if (predicate(k) && typeof F[k] === 'string' && F[k] !== k) return F[k];
      }
    }
    return null;
  }

  const VERSAO_FIELD = resolveF(["VERSAO"], function(k) { const n = normK(k); return n.includes('VERSAO') || n.includes('VERSION'); });
  const ALTERACAO_FIELD = resolveF(["ALTERACAO"], function(k) { const n = normK(k); return n.includes('ALTERACAO') || n.includes('ALTERATION') || n.includes('DESCRICAO'); });
  const DATA_FIELD = resolveF(["DATA"], function(k) { const n = normK(k); return n === 'DATA' || n === 'DATE'; });
  const AUTOR_NOME_FIELD = resolveF(["AUTOR_NOME", "AUTOR"], function(k) { const n = normK(k); return n.includes('AUTOR') || n.includes('AUTHOR'); });
  const DEAL_ID_FIELD_Q = resolveF(["DEAL_ID", "NEGOCIO_ID", "NEGOCIO", "DEAL"], function(k) { const u = k.toUpperCase(); return u === "DEAL_ID" || u === "NEGOCIO_ID" || u === "NEGOCIO"; });
  const QUOTE_ID_FIELD_Q = resolveF(["QUOTE", "QUOTE_ID", "PROPOSTA", "PROPOSTA_ID", "QUOTE_ID_VALUE"], function(k) { const u = k.toUpperCase(); return (u.includes("QUOTE") || u === "PROPOSTA" || u === "PROPOSTA_ID") && F[k] !== DEAL_ID_FIELD_Q; });

  const VT_TYPES = window.VERSION_LIST_FIELD_TYPES || {};
  let VERSION_FILE_PROPERTY_ID = Object.keys(VT_TYPES).find(function (k) {
    const t = String(VT_TYPES[k] || "").toUpperCase();
    return t === "F" || t === "DISK_FILE" || t.indexOf("FILE") !== -1;
  });
  if (!VERSION_FILE_PROPERTY_ID) {
    const normKat = function (k) {
      return String(k || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    };
    VERSION_FILE_PROPERTY_ID =
      F.PROPOSTA_FILE ||
      F.proposta_file ||
      F.DOCUMENTO ||
      F.ARQUIVO ||
      F.FILE ||
      F.DOCX ||
      Object.keys(F).find(function (k) {
        const n = normKat(String(k));
        return (
          (n === "PROPOSTA_FILE" ||
            n.indexOf("DOCUMENTO") !== -1 ||
            n.indexOf("ARQUIVO") !== -1 ||
            n === "FILE" ||
            n.indexOf("DOCX") !== -1) &&
          typeof F[k] === "string"
        );
      }) ||
      null;
  }

  function extractBxNumForQuote(raw) {
    if (raw === undefined || raw === null || raw === false) return "";
    if (typeof raw === "number") return raw > 0 ? String(raw) : "";
    if (typeof raw === "string") {
      const t = raw.trim();
      return t !== "" && t !== "0" && !isNaN(Number(t)) ? t : "";
    }
    if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i++) {
        const v = extractBxNumForQuote(raw[i]);
        if (v) return v;
      }
      return "";
    }
    if (typeof raw === "object") {
      for (const kk of ["VALUE", "value", "TEXT", "text", "ID", "id"]) {
        if (raw[kk] !== undefined && raw[kk] !== null) {
          const v = extractBxNumForQuote(raw[kk]);
          if (v) return v;
        }
      }
      for (const kk of Object.keys(raw)) {
        const v = extractBxNumForQuote(raw[kk]);
        if (v) return v;
      }
    }
    return "";
  }

  function extractQuoteIdFromElem(elem) {
    if (!elem || typeof elem !== "object") return "";
    if (QUOTE_ID_FIELD_Q) {
      const v = extractBxNumForQuote(elem[QUOTE_ID_FIELD_Q]);
      if (v) return v;
    }
    const altFields = ["QUOTE_ID", "QUOTE", "QUOTE_ID_VALUE", "PROPOSTA_ID", "PROPOSTA", "PROPERTY_295"];
    for (let i = 0; i < altFields.length; i++) {
      const fn = altFields[i];
      if (elem[fn] !== undefined && elem[fn] !== null) {
        const v = extractBxNumForQuote(elem[fn]);
        if (v) return v;
      }
    }
    for (const key of Object.keys(elem)) {
      const u = key.toUpperCase();
      if (u.includes("QUOTE") || u.includes("PROPOSTA")) {
        const v = extractBxNumForQuote(elem[key]);
        if (v) return v;
      }
    }
    const VF = F.VERSAO;
    const DF = DEAL_ID_FIELD_Q;
    for (const key of Object.keys(elem)) {
      if (!key.startsWith("PROPERTY_") || key === VF || key === DF) continue;
      const v = extractBxNumForQuote(elem[key]);
      const n = Number(v);
      if (v && !isNaN(n) && n > 0 && n < 2000000) return v;
    }
    return "";
  }

  // Log do primeiro elemento para debug
  if (elements.length > 0) {
    
    // Verificar se os campos estão vindo com prefixos
    const allKeys = Object.keys(elements[0]);
    const versaoKeys = allKeys.filter(k => k.toUpperCase().includes('VERSAO') || k.toUpperCase().includes('VERSION'));
    const alteracaoKeys = allKeys.filter(k => k.toUpperCase().includes('ALTERACAO') || k.toUpperCase().includes('ALTERATION'));
    const dataKeys = allKeys.filter(k => k.toUpperCase().includes('DATA') || k.toUpperCase().includes('DATE'));
    const autorKeys = allKeys.filter(k => k.toUpperCase().includes('AUTOR') || k.toUpperCase().includes('AUTHOR'));
    
  }

  const rows = [];

  // Processa cada elemento
  for (const elem of elements) {
    try {
      // VERSAO
      let versao = "";
      if (VERSAO_FIELD) {
        const versaoValue = elem[VERSAO_FIELD];
        versao = extractValue(versaoValue);
        if (versao) {
        }
      }
      
      // Se não encontrou pelo campo mapeado, tenta buscar diretamente
      if (!versao) {
        // Primeiro tenta pelos nomes exatos
        const possibleVersaoFields = ['VERSAO', 'VERSION', 'VER', 'NUMERO_VERSAO'];
        for (const fieldName of possibleVersaoFields) {
          if (elem[fieldName] !== undefined) {
            versao = extractValue(elem[fieldName]);
            if (versao) {
              break;
            }
          }
        }
        
        // Se ainda não encontrou, busca por chaves que contenham "VERSAO" ou "VERSION"
        if (!versao) {
          const allKeys = Object.keys(elem);
          for (const key of allKeys) {
            const upperKey = key.toUpperCase();
            if ((upperKey.includes('VERSAO') || upperKey.includes('VERSION')) && elem[key] !== undefined) {
              versao = extractValue(elem[key]);
              if (versao) {
                break;
              }
            }
          }
        }
      }
      
      // ALTERACAO
      let alteracao = "";
      if (ALTERACAO_FIELD) {
        const alteracaoValue = elem[ALTERACAO_FIELD];
        alteracao = extractValue(alteracaoValue);
      }
      
      // Se não encontrou pelo campo mapeado, tenta buscar diretamente
      if (!alteracao) {
        // Primeiro tenta pelos nomes exatos
        const possibleAlteracaoFields = ['ALTERACAO', 'ALTERATION', 'DESCRICAO', 'DESCRIÇÃO', 'MUDANCA', 'MUDANÇA'];
        for (const fieldName of possibleAlteracaoFields) {
          if (elem[fieldName] !== undefined) {
            alteracao = extractValue(elem[fieldName]);
            if (alteracao) {
              break;
            }
          }
        }
        
        // Se ainda não encontrou, busca por chaves que contenham "ALTERACAO" ou "ALTERATION"
        if (!alteracao) {
          const allKeys = Object.keys(elem);
          for (const key of allKeys) {
            const upperKey = key.toUpperCase();
            if ((upperKey.includes('ALTERACAO') || upperKey.includes('ALTERATION') || upperKey.includes('DESCRICAO')) && elem[key] !== undefined) {
              alteracao = extractValue(elem[key]);
              if (alteracao) {
                break;
              }
            }
          }
        }
      }

      // DATA: prioridade: campo DATA, senão DATE_CREATE
      let dataStr = "";
      let dataRaw = null;
      
      // Primeiro tenta pelo campo mapeado DATA_FIELD
      if (DATA_FIELD) {
        const dataValue = elem[DATA_FIELD];
        
        // Se for objeto, tenta extrair de várias formas
        if (typeof dataValue === "object" && dataValue !== null) {
          // Tenta VALUE primeiro
          if (dataValue.VALUE !== undefined) {
            dataRaw = dataValue.VALUE;
          } else if (dataValue.value !== undefined) {
            dataRaw = dataValue.value;
          } else if (dataValue.TEXT !== undefined) {
            dataRaw = dataValue.TEXT;
          } else if (dataValue.text !== undefined) {
            dataRaw = dataValue.text;
          } else {
            // Se tiver apenas uma propriedade, usa ela
            const keys = Object.keys(dataValue);
            if (keys.length === 1) {
              dataRaw = dataValue[keys[0]];
            }
          }
        } else {
          dataRaw = dataValue;
        }
        
        if (dataRaw !== null && dataRaw !== undefined) {
          dataStr = String(dataRaw).trim();
          if (dataStr) {
          }
        }
      }
      
      // Se não encontrou, tenta DATE_CREATE
      if (!dataStr && elem.DATE_CREATE) {
        dataRaw = elem.DATE_CREATE;
        dataStr = String(dataRaw).trim();
      }
      
      // Se ainda não encontrou, tenta outros campos de data
      if (!dataStr) {
        const possibleDataFields = ['DATA', 'DATE', 'DATA_CRIACAO', 'DATA_CRIAÇÃO', 'CREATED_DATE'];
        for (const fieldName of possibleDataFields) {
          if (elem[fieldName] !== undefined) {
            const fieldValue = elem[fieldName];
            if (typeof fieldValue === "object" && fieldValue !== null) {
              dataRaw = fieldValue.VALUE || fieldValue.value || fieldValue.TEXT || fieldValue.text;
            } else {
              dataRaw = fieldValue;
            }
            if (dataRaw !== null && dataRaw !== undefined) {
              dataStr = String(dataRaw).trim();
              if (dataStr) {
                break;
              }
            }
          }
        }
        
        // Se ainda não encontrou, busca por chaves que contenham "DATA" ou "DATE"
        if (!dataStr) {
          const allKeys = Object.keys(elem);
          for (const key of allKeys) {
            const upperKey = key.toUpperCase();
            if ((upperKey.includes('DATA') || upperKey.includes('DATE')) && elem[key] !== undefined && !upperKey.includes('CREATED_BY')) {
              const fieldValue = elem[key];
              if (typeof fieldValue === "object" && fieldValue !== null) {
                dataRaw = fieldValue.VALUE || fieldValue.value || fieldValue.TEXT || fieldValue.text;
              } else {
                dataRaw = fieldValue;
              }
              if (dataRaw !== null && dataRaw !== undefined) {
                dataStr = String(dataRaw).trim();
                if (dataStr) {
                  break;
                }
              }
            }
          }
        }
      }
      
      // Formata data para dd/mm/aaaa
      let dataFormatada = "";
      if (dataStr) {
        try {
          // Tenta vários formatos de data
          let date = null;
          
          // Formato YYYY-MM-DD ou YYYY-MM-DD HH:MM:SS
          if (/^\d{4}-\d{2}-\d{2}/.test(dataStr)) {
            date = new Date(dataStr);
          }
          // Formato DD/MM/YYYY
          else if (/^\d{2}\/\d{2}\/\d{4}/.test(dataStr)) {
            const parts = dataStr.split('/');
            date = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
          }
          // Timestamp (número)
          else if (/^\d+$/.test(dataStr)) {
            date = new Date(parseInt(dataStr) * 1000); // Assume segundos, não milissegundos
            if (isNaN(date.getTime())) {
              date = new Date(parseInt(dataStr)); // Tenta como milissegundos
            }
          }
          // Tenta new Date() padrão
          else {
            date = new Date(dataStr);
          }
          
          if (date && !isNaN(date.getTime())) {
            const day = String(date.getDate()).padStart(2, "0");
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const year = date.getFullYear();
            dataFormatada = `${day}/${month}/${year}`;
          } else {
          }
        } catch (e) {
        }
      }

      // AUTOR: prioridade: campo AUTOR_NOME, senão CREATED_BY -> user.get
      let autor = "";
      if (AUTOR_NOME_FIELD) {
        const autorValue = elem[AUTOR_NOME_FIELD];
        autor = extractValue(autorValue);
        
        // Se ainda é objeto, tenta extrair nome de objeto de usuário do Bitrix
        if (!autor && typeof autorValue === "object" && autorValue !== null) {
          // Objeto de usuário do Bitrix geralmente tem NAME e LAST_NAME
          if (autorValue.NAME || autorValue.name) {
            const nome = autorValue.NAME || autorValue.name || "";
            const sobrenome = autorValue.LAST_NAME || autorValue.lastName || autorValue.last_name || "";
            autor = (nome + " " + sobrenome).trim();
          }
          // Ou pode ter FULL_NAME
          if (!autor && (autorValue.FULL_NAME || autorValue.fullName || autorValue.full_name)) {
            autor = String(autorValue.FULL_NAME || autorValue.fullName || autorValue.full_name).trim();
          }
        }
      }
      
      // Se não encontrou pelo campo mapeado, tenta buscar diretamente
      if (!autor) {
        const possibleAutorFields = ['AUTOR_NOME', 'AUTOR', 'AUTHOR', 'CRIADO_POR', 'CREATED_BY_NAME'];
        for (const fieldName of possibleAutorFields) {
          if (elem[fieldName] !== undefined) {
            const autorValue = elem[fieldName];
            autor = extractValue(autorValue);
            
            // Se ainda é objeto, tenta extrair nome de objeto de usuário
            if (!autor && typeof autorValue === "object" && autorValue !== null) {
              if (autorValue.NAME || autorValue.name) {
                const nome = autorValue.NAME || autorValue.name || "";
                const sobrenome = autorValue.LAST_NAME || autorValue.lastName || autorValue.last_name || "";
                autor = (nome + " " + sobrenome).trim();
              }
              if (!autor && (autorValue.FULL_NAME || autorValue.fullName || autorValue.full_name)) {
                autor = String(autorValue.FULL_NAME || autorValue.fullName || autorValue.full_name).trim();
              }
            }
            
            if (autor) {
              break;
            }
          }
        }
      }
      
      // Se ainda não encontrou, tenta pelo CREATED_BY_ID
      if (!autor) {
        const createdById = extractUserId(elem.CREATED_BY_ID || elem.CREATED_BY);
        if (createdById) {
          const userName = await getUserName(createdById);
          // Garantir que getUserName retorna string, não objeto
          if (userName && typeof userName === "object") {
            const nome = userName.NAME || userName.name || "";
            const sobrenome = userName.LAST_NAME || userName.lastName || userName.last_name || "";
            autor = (nome + " " + sobrenome).trim();
          } else {
            autor = String(userName || "").trim();
          }
        }
      }
      
      // Garantir que autor não seja [object Object]
      if (autor && typeof autor === "object") {
        const nome = autor.NAME || autor.name || "";
        const sobrenome = autor.LAST_NAME || autor.lastName || autor.last_name || "";
        autor = (nome + " " + sobrenome).trim() || String(autor).replace(/\[object Object\]/g, "");
      }

      // Garantir que todos os valores sejam strings (não objetos)
      const rowData = {
        DATA: String(dataFormatada || "").trim(),
        VERSAO: String(versao || "").trim(),
        AUTOR: String(autor || "").trim(),
        ALTERACAO: String(alteracao || "").trim(),
        _quoteIdStr: extractQuoteIdFromElem(elem),
        _fileRaw: VERSION_FILE_PROPERTY_ID
          ? elem[VERSION_FILE_PROPERTY_ID]
          : elem.__diskFileId != null && String(elem.__diskFileId).trim() !== ""
            ? elem.__diskFileId
            : undefined,
      };

      rows.push(rowData);
    } catch (error) {
    }
  }

  // Ordena por data (para atribuir versões sequenciais na ordem cronológica)
  const parseRowDate = s => {
    if (!s) return 0;
    const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return new Date(m[3], m[2] - 1, m[1]).getTime();
    const t = Date.parse(s);
    return isNaN(t) ? 0 : t;
  };
  rows.sort((a, b) => (parseRowDate(a.DATA) - parseRowDate(b.DATA)) || 0);

  // Atribui números de versão sequenciais às linhas que não têm VERSAO armazenado.
  // Isso ocorre com versões antigas salvas antes da correção do campo VERSAO.
  const usedVersoes = new Set(rows.map(r => parseInt(r.VERSAO, 10)).filter(n => n > 0));
  let seqCounter = 1;
  rows.forEach(r => {
    if (!r.VERSAO || r.VERSAO === '' || r.VERSAO === '0') {
      while (usedVersoes.has(seqCounter)) seqCounter++;
      r.VERSAO = String(seqCounter);
      usedVersoes.add(seqCounter);
      seqCounter++;
    }
  });

  // Re-ordena por VERSAO final (ascendente: 1, 2, 3...)
  rows.sort((a, b) => (Number(a.VERSAO) || 0) - (Number(b.VERSAO) || 0));

  dlog("[Controle Proposta] Linhas montadas:", rows.length);
  return rows;
}

// Expor funções globalmente para uso em outros arquivos
window.getAllVersionsFromList = getAllVersionsFromList;
window.buildProposalControlRows = buildProposalControlRows;
window.generateQuote = generateQuote;
window.parseListsElementGetData = parseListsElementGetData;
window.elementVersionListRowMatchesDeal = elementVersionListRowMatchesDeal;

/**
 * Calcula a próxima versão baseado nas versões existentes
 * @param {Array} elements - Elementos da lista
 * @returns {number} Próximo número de versão
 */
function calculateNextVersion(elements) {
  // Se não tem nada salvo ainda → começa na versão 1
  if (!Array.isArray(elements) || elements.length === 0) return 1;

  const F = typeof window.pickVersionListFieldCodesMap === 'function'
    ? window.pickVersionListFieldCodesMap()
    : (typeof window.getMergedVersionListFieldCodes === 'function'
      ? window.getMergedVersionListFieldCodes()
      : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {}));
  const normKcv = k => k.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Resolve nome lógico → valor real no mapa (PROPERTY_XXX ou outro)
  let VERSAO_FIELD = null;
  {
    for (const pk of ["VERSAO"]) {
      const v = F[pk];
      if (v && typeof v === 'string' && v !== pk) { VERSAO_FIELD = v; break; }
      if (v && typeof v === 'string') { VERSAO_FIELD = v; break; }
    }
    if (!VERSAO_FIELD) {
      for (const k of Object.keys(F)) {
        const n = normKcv(k);
        if ((n.includes('VERSAO') || n.includes('VERSION')) && typeof F[k] === 'string' && F[k] !== k) { VERSAO_FIELD = F[k]; break; }
      }
    }
  }

  const used = new Set();

  for (const elem of elements) {
    let vStr = "";

    // 1) tenta pelo campo mapeado
    if (VERSAO_FIELD && elem[VERSAO_FIELD] !== undefined) {
      vStr = extractValue(elem[VERSAO_FIELD]);
    }

    // 2) fallback: tenta por nomes comuns
    if (!vStr) {
      const possible = ["VERSAO", "VERSION", "VER", "NUMERO_VERSAO"];
      for (const k of possible) {
        if (elem[k] !== undefined) {
          vStr = extractValue(elem[k]);
          if (vStr) break;
        }
      }
    }

    // 3) fallback final: procura qualquer chave que contenha "VERSAO"/"VERSION"
    if (!vStr) {
      for (const key of Object.keys(elem)) {
        const n = normKcv(key);
        if (n.includes("VERSAO") || n.includes("VERSION")) {
          vStr = extractValue(elem[key]);
          if (vStr) break;
        }
      }
    }

    const vNum = parseInt(String(vStr || "").trim(), 10);
    if (Number.isFinite(vNum) && vNum > 0) used.add(vNum);
  }

  // Nenhuma versão armazenada → usa count de elementos como base
  if (used.size === 0) return elements.length + 1;

  // Retorna o menor inteiro positivo que NÃO existe ainda
  let next = 1;
  while (used.has(next)) next++;

  return next;
}

/**
 * Salva uma nova versão na lista
 * @param {number} dealId - ID do negócio
 * @param {number} quoteId - ID da proposta (opcional)
 * @param {number} versao - Número da versão
 * @param {string} alteracao - Descrição da alteração
 * @param {string} autorNome - Nome do autor (opcional, será buscado se não fornecido)
 * @param {string|number} [diskFileId] - ID no Disk Bitrix para proposta_file (opcional; na geral o DOCX anexa depois no update)
 * @returns {Promise<number>} ID do elemento criado
 */
function saveNewVersion(dealId, quoteId, versao, alteracao, autorNome, diskFileId) {
  return new Promise((resolve, reject) => {
    if (!dealId || !versao) {
      listSaveDiagPush59Error({
        phase: "saveNewVersion_aborted",
        reason: "missing_deal_or_versao",
        dealId: dealId,
        versao: versao,
      });
      reject(new Error("dealId e versao são obrigatórios"));
      return;
    }

    listSaveDiagTrace("list59:saveNewVersion_enter", { dealId: dealId, quoteId: quoteId, versao: versao });

    if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
      proposalPayloadEnsureShell(dealId, quoteId);
      listSaveDiagTrace("db:saveNewVersion_enter", { dealId: dealId, quoteId: quoteId, versao: versao });
      const nowDb = new Date();
      let autorDb = (autorNome || "").trim();
      if (!autorDb) {
        const uDb = window.CURRENT_USER || (typeof CURRENT_USER !== "undefined" ? CURRENT_USER : null);
        if (uDb) autorDb = [uDb.NAME, uDb.LAST_NAME, uDb.SECOND_NAME].filter(Boolean).join(" ").trim();
      }
      const alteracaoDb =
        String(alteracao || "").trim() ||
        "Proposta gerada em " +
          String(nowDb.getDate()).padStart(2, "0") +
          "/" +
          String(nowDb.getMonth() + 1).padStart(2, "0") +
          "/" +
          nowDb.getFullYear();
      if (typeof window.versionApiSaveVersion !== "function") {
        reject(new Error("versionApiSaveVersion não disponível (carregue versionApi.js)"));
        return;
      }
      window
        .versionApiSaveVersion({
          dealId: dealId,
          quoteId: quoteId,
          versao: versao,
          alteracao: alteracaoDb,
          autorNome: autorDb,
          diskFileId: diskFileId,
        })
        .then(function (row) {
          const id = row && row.id != null ? Number(row.id) : null;
          listSaveDiagMerge59({ phase: "saved", lastElementId: id, storage: "database" });
          if (window._lastProposalPayloads && window._lastProposalPayloads.list59) {
            window._lastProposalPayloads.list59.versionRows.push({ method: "db.insert", row: row });
          }
          resolve(id);
        })
        .catch(function (e) {
          listSaveDiagPush59Error({
            phase: "saveNewVersion_db",
            message: e && e.message ? e.message : String(e),
          });
          listSaveDiagMerge59({
            phase: "save_failed",
            lastApiError: String(e && e.message ? e.message : e),
          });
          reject(e);
        });
      return;
    }

    const trySave = (isRetry) => {
      proposalPayloadEnsureShell(dealId, quoteId);
      const F = typeof window.pickVersionListFieldCodesMap === 'function'
        ? window.pickVersionListFieldCodesMap()
        : (typeof window.getMergedVersionListFieldCodes === 'function'
          ? window.getMergedVersionListFieldCodes()
          : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {}));

      // Se mapa vazio, recarrega 1x
      if (Object.keys(F).length === 0 && !isRetry && typeof loadVersionListFields === 'function') {
        listSaveDiagMerge59({
          saveNewVersionMapEmpty: true,
          reloadingFields: true,
        });
        loadVersionListFields(function () { trySave(true); });
        return;
      }

      // Resolve nome lógico → PROPERTY_XXX (retorna o VALOR do mapa, nunca a chave)
      const normK = k => k.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      function resolveField(primaryKeys, predicate) {
        for (const pk of primaryKeys) {
          const v = F[pk];
          if (v && typeof v === 'string' && v !== pk) return v;
        }
        for (const pk of primaryKeys) {
          const v = F[pk];
          if (v && typeof v === 'string') return v;
        }
        if (predicate) {
          for (const k of Object.keys(F)) {
            if (predicate(k) && typeof F[k] === 'string' && F[k] !== k) return F[k];
          }
        }
        return null;
      }

      const DEAL_ID_F    = resolveField(["DEAL_ID","NEGOCIO_ID","NEGOCIO","DEAL"], k => { const u = k.toUpperCase(); return u === 'DEAL_ID' || u === 'NEGOCIO_ID' || u === 'NEGOCIO'; });
      const QUOTE_ID_F   = resolveField(["QUOTE","QUOTE_ID","PROPOSTA","PROPOSTA_ID","QUOTE_ID_VALUE"], k => { const u = k.toUpperCase(); return (u.includes('QUOTE') || u === 'PROPOSTA') && F[k] !== DEAL_ID_F; });
      const VERSAO_F     = resolveField(["VERSAO"], k => { const n = normK(k); return n.includes('VERSAO') || n.includes('VERSION'); });
      const ALTERACAO_F  = resolveField(["ALTERACAO"], k => { const n = normK(k); return n.includes('ALTERACAO') || n.includes('ALTERATION') || n.includes('DESCRICAO'); });
      const AUTOR_F      = resolveField(["AUTOR_NOME","AUTOR"], k => { const n = normK(k); return n.includes('AUTOR') || n.includes('AUTHOR'); });
      const DATA_F       = resolveField(["DATA"], k => { const n = normK(k); return n === 'DATA' || n === 'DATE'; });
      const NOME_F       = F.NOME || F.nome || resolveField(["NOME","nome","TITULO","TITULO_VERSAO"], k => { const n = normK(k); return n === 'NOME' || n === 'TITULO' || n.includes('TITULO_VERSAO'); });
      const PROPOSTA_FILE_F = F.PROPOSTA_FILE || F.proposta_file;

      // Se campos críticos faltam e não tentou recarregar
      if ((!DEAL_ID_F || !VERSAO_F) && !isRetry && typeof loadVersionListFields === 'function') {
        listSaveDiagMerge59({
          saveNewVersionIncompleteFields: true,
          DEAL_ID_F: DEAL_ID_F,
          VERSAO_F: VERSAO_F,
          mapKeyCount: Object.keys(F).length,
        });
        loadVersionListFields(function () { trySave(true); });
        return;
      }

      if ((!DEAL_ID_F || !VERSAO_F) && isRetry) {
        listSaveDiagPush59Error({
          phase: "saveNewVersion_missing_critical_fields_after_retry",
          DEAL_ID_F: DEAL_ID_F,
          VERSAO_F: VERSAO_F,
          mapKeyCount: Object.keys(F).length,
          hint: "Configure window.VERSION_LIST_FIELD_CODES_FALLBACK ou permissão lists.field.get na lista 59.",
        });
      }


      // Montar FIELDS — NOME, DEAL_ID, QUOTE_ID, VERSAO, ALTERACAO, AUTOR_NOME, DATA, proposta_file (se diskFileId)
      const now = new Date();
      const dataStr = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0') + ' 00:00:00';

      let autorFinal = (autorNome || "").trim();
      if (!autorFinal) {
        const u = window.CURRENT_USER || (typeof CURRENT_USER !== "undefined" ? CURRENT_USER : null);
        if (u) autorFinal = [u.NAME, u.LAST_NAME, u.SECOND_NAME].filter(Boolean).join(" ").trim();
      }

      const versionListId = window.VERSION_LIST_ID || VERSION_LIST_ID || 59;
      const elementName = 'Versão ' + versao + ' - Negócio #' + dealId;
      const uniqueCode = 'v_' + dealId + '_' + versao + '_' + Date.now();

      const fields = { NAME: elementName };
      if (NOME_F) fields[NOME_F] = elementName;
      if (DEAL_ID_F)   fields[DEAL_ID_F]   = Number(dealId);
      const qNumForList = quoteId != null && quoteId !== "" ? Number(quoteId) : NaN;
      if (QUOTE_ID_F && !isNaN(qNumForList) && qNumForList > 0) fields[QUOTE_ID_F] = qNumForList;
      if (VERSAO_F)    fields[VERSAO_F]    = Number(versao);
      if (ALTERACAO_F) fields[ALTERACAO_F] = String(alteracao || '').trim() || ('Proposta gerada em ' + String(now.getDate()).padStart(2,'0') + '/' + String(now.getMonth()+1).padStart(2,'0') + '/' + now.getFullYear());
      if (AUTOR_F && autorFinal) fields[AUTOR_F] = autorFinal;
      if (DATA_F)      fields[DATA_F]      = dataStr;
      if (PROPOSTA_FILE_F && diskFileId != null && String(diskFileId).trim() !== "") {
        var diskStr = String(diskFileId).trim();
        var metaPf = (window.VERSION_LIST_FIELD_META || {})[PROPOSTA_FILE_F];
        fields[PROPOSTA_FILE_F] = metaPf && metaPf.multiple ? [diskStr] : diskStr;
      }

      // Formatar para API (prefixos CRM, datas, campos múltiplos)
      const roleBy = {};
      if (DEAL_ID_F)  roleBy[DEAL_ID_F]  = "deal";
      if (QUOTE_ID_F) roleBy[QUOTE_ID_F] = "quote";

      const fieldsForApi = typeof window.formatVersionListFieldsForSave === "function"
        ? window.formatVersionListFieldsForSave(fields, roleBy, window.VERSION_LIST_FIELD_META)
        : Object.assign({}, fields);

      if (window._lastProposalPayloads) {
        window._lastProposalPayloads.list59.iblockId = versionListId;
        window._lastProposalPayloads.list59.versionRows.push({
          method: "lists.element.add",
          elementCode: uniqueCode,
          fields: cloneForPayloadLog(fieldsForApi),
        });
      }
            console.log("[ListaVersão] Envio da versão:", JSON.stringify({ iblockId: versionListId, elementCode: uniqueCode, fields: fieldsForApi }));

      BX24.callMethod("lists.element.add", {
        IBLOCK_TYPE_ID: "lists",
        IBLOCK_ID: versionListId,
        ELEMENT_CODE: uniqueCode,
        FIELDS: fieldsForApi
      }, function(res) {
        if (res.error()) {
          const plain = bxErrorToPlain(res.error());
          listSaveDiagPush59Error({
            phase: "saveNewVersion_lists.element.add",
            iblockId: versionListId,
            apiError: plain,
          });
          listSaveDiagMerge59({ phase: "save_failed", lastApiError: plain });
          reject(new Error("Erro ao salvar versão: " + (res.error()?.ex?.error_description || res.error()?.ex?.error || res.error())));
          return;
        }
        let elementId = res.data();
        if (elementId != null && typeof elementId === "object") {
          elementId = elementId.ID || elementId.id || elementId.ELEMENT_ID || null;
        }
        listSaveDiagMerge59({
          phase: "saved",
          lastElementId: elementId,
          lastVersionListId: versionListId,
        });
        resolve(elementId);
      });
    };

    if (typeof loadVersionListFields === "function") {
      loadVersionListFields(function () {
        trySave(false);
      });
    } else {
      trySave(false);
    }
  });
}

/* ============================================================
   generateDocumentForEntity (limpo)
   ============================================================ */
function generateDocumentForEntity(
  templateId,
  entityTypeId,
  entityId,
  quoteId,
  comments,
  dealIdForUpload,
  opts
) {
  opts = opts || {};
  flushWizardFieldsToClientOptions();
  const scenario = opts.scenario || "produtos";
  const clientOpts = window.CLIENT_OPTIONS || CLIENT_OPTIONS || {};
  const deal = window.SELECTED_DEAL || SELECTED_DEAL;

  if (typeof window.propostaFlowLog === "function") {
    window.propostaFlowLog("gerarDoc:inicio", {
      templateId: templateId,
      entityTypeId: entityTypeId,
      entityId: entityId,
      quoteId: quoteId,
      dealIdForUpload: dealIdForUpload,
      scenario: scenario,
      dealCarregadoId: deal && deal.ID,
    });
  }

  // CNPJs de faturamento (Barueri x Espírito Santo)
  const CNPJ_BARUERI = '03.969.530/0001-30';
  const CNPJ_ES = '03.969.530/0002-11';

  const values = {
    QUOTE_ID: quoteId,
    QUOTE_COMMENTS: comments,
    DealTitle: deal?.TITLE || "",
  };

  function scalarBitrixField(val) {
    if (val === undefined || val === null || val === "") return "";
    if (typeof val === "object" && !Array.isArray(val)) {
      var fv = val.FORMATTED_VALUE ?? val.formattedValue;
      if (fv !== undefined && fv !== null && String(fv).trim() !== "") return String(fv).trim();
      var ov = val.VALUE ?? val.value ?? val.TEXT ?? val.text ?? val.ID ?? val.id;
      if (ov !== undefined && ov !== null && ov !== "") return String(ov).trim();
      return "";
    }
    if (Array.isArray(val)) {
      if (!val.length) return "";
      return scalarBitrixField(val[0]);
    }
    return String(val).trim();
  }

  if (clientOpts.proposalPagamento) values.ufCrmFormaPagamento = clientOpts.proposalPagamento.trim();

  var objectiveDoc = (clientOpts.proposalObjective != null ? String(clientOpts.proposalObjective) : "").trim();
  if (!objectiveDoc && deal && deal.UF_CRM_1772730777 !== undefined && deal.UF_CRM_1772730777 !== null && deal.UF_CRM_1772730777 !== "") {
    objectiveDoc = scalarBitrixField(deal.UF_CRM_1772730777);
  }
  if (objectiveDoc) {
    values.ufCrmObjetivoProposta = objectiveDoc;
    values.objective = objectiveDoc;
    values.proposalObjective = objectiveDoc;
  }

  var supplierLabelDoc = (clientOpts.proposalSupplierLabel || "").trim();
  if (!supplierLabelDoc && window.FORNECEDOR_DATA && window.FORNECEDOR_DATA.display) {
    supplierLabelDoc = String(window.FORNECEDOR_DATA.display).trim();
  }
  if (supplierLabelDoc) {
    values.supplierName = supplierLabelDoc;
    values.proposalSupplierLabel = supplierLabelDoc;
  }

  if (clientOpts.proposalPrazoEntrega !== undefined && clientOpts.proposalPrazoEntrega !== null && clientOpts.proposalPrazoEntrega !== "") {
    const prazoNum = Number(clientOpts.proposalPrazoEntrega);
    if (!isNaN(prazoNum) && prazoNum >= 0) values.ufCrmPrazoDeEntrega = prazoNum;
  }

  // CNPJ de Faturamento e Entrega: sempre preencher com o CNPJ do cliente (não há mais campos no formulário)
  // Será definido logo abaixo a partir de COMPANY_DATA

  // ────────────────────────────────────────────────────────────
  //  CONSTRUÇÃO DAS VARIÁVEIS DE PRODUTOS E SERVIÇOS
  //  Leitura DIRETA das coleções (sem depender de isService/ITEM_TYPE).
  //  • SELECTED_PRODUCTS            → array Products
  //  • SELECTED_SERVICES_CATALOG    → array Services
  //  • MANUAL_SERVICES              → array Services
  // ────────────────────────────────────────────────────────────

  function formatMoneyValue(value, currency) {
    const num = Number(value) || 0;
    return num.toFixed(2).replace(/\./g, ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function safeText(v) {
    return (typeof window.normalizeTextValue === 'function')
      ? window.normalizeTextValue(v)
      : String(v || '').trim();
  }

  function itemName(r) {
    return safeText(r.NAME) || safeText(r.DESCRIPTION) || safeText(r.PARTNUMBER) || safeText(r.PRODUCT_NAME) || 'Sem nome';
  }

  /** Texto para coluna Descrição no DOCX: nome/descrição comercial — nunca usar PARTNUMBER como fallback. */
  function itemDescriptionForDoc(r) {
    if (!r) return '';
    var d = safeText(r.DESCRIPTION);
    if (d) return d;
    return safeText(r.NAME) || safeText(r.PRODUCT_NAME) || '';
  }

  const appState = window.AppState || {};

  // -- PRODUTOS (só de SELECTED_PRODUCTS) --
  const selProducts = appState.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || SELECTED_PRODUCTS || {};
  const selServicesCat = appState.SELECTED_SERVICES_CATALOG || window.SELECTED_SERVICES_CATALOG || SELECTED_SERVICES_CATALOG || {};
  const selManual = appState.MANUAL_SERVICES || window.MANUAL_SERVICES || MANUAL_SERVICES || [];

  let totalProductsBRL = 0;
let productCount = 0;
let productQtyTotal = 0;
let hasHwSwLc = false;

const productsArr = [];
var cf = window.PRODUCT_CUSTOM_FIELDS || {};

  function resolvePartNumberForDocItem(p) {
    if (!p) return '';
    var pn = safeText(p.PARTNUMBER);
    if (pn) return pn;
    if (cf.PARTNUMBER && p[cf.PARTNUMBER] != null && String(p[cf.PARTNUMBER]).length) {
      var raw = p[cf.PARTNUMBER];
      var u = typeof window.unwrapBxValue === 'function' ? window.unwrapBxValue(raw) : raw;
      pn = safeText(u != null ? u : raw);
      if (pn) return pn;
    }
    var codeStr = safeText(p.CODE);
    var idStr = String(p.PRODUCT_ID || p.ID || '').trim();
    if (codeStr && (!idStr || codeStr !== idStr)) return codeStr;
    return safeText(p.XML_ID || p.PRODUCT_XML_ID || p.productXmlId || p.xmlId);
  }

Object.keys(selProducts).forEach(function (id) {
  const p = selProducts[id];
  if (!p) return;

  const typeCode = String(p.ITEM_TYPE || '').trim().toUpperCase();

  if (!isRealProductItem(p)) {
    return;
  }

  const qty = Number(p.QUANTITY || 1);
  const unit = Number(p.SALE || p.PRICE || 0);
  const total = unit * qty;
  const cur = 'BRL';

  productCount += 1;
  productQtyTotal += qty;

  totalProductsBRL += total;

  if (typeCode === 'HW' || typeCode === 'SW' || typeCode === 'LC' || typeCode === 'ST') {
    hasHwSwLc = true;
  }

  var productSku = safeText(p.SKU || p.ProductSku || (cf && cf.SKU && p[cf.SKU]) || p.PRODUCT_XML_ID || p.productXmlId || p.xmlId || p.UF_SKU || p.UF_CRM_SKU || p.PROPERTY_319 || '');
  var productOrigin = safeText(p.ORIGIN || p.ORIGEM || (cf && cf.ORIGIN && p[cf.ORIGIN]) || p.PROPERTY_323 || p.UF_ORIGIN || p.UF_ORIGEM || p.UF_CRM_ORIGIN || p.UF_CRM_ORIGEM || '');
  var productTitle = itemName(p);
  productsArr.push({
    Index: productsArr.length + 1,
    ProductName: productTitle,
    ProductDescription: itemDescriptionForDoc(p),
    ProductSku: productSku,
    ProductOrigin: productOrigin,
    ProductNcm: safeText(p.NCM || (cf.NCM && p[cf.NCM]) || p.PROPERTY_175 || ''),
    ProductFornecedor: safeText(
      typeof window.resolveFornecedorLabel === "function"
        ? window.resolveFornecedorLabel(
            p.FORNECEDOR_LABEL || p.PROPERTY_327 || (cf.FORNECEDOR && p[cf.FORNECEDOR]) || ""
          )
        : p.FORNECEDOR_LABEL || ""
    ),
    ProductPartnumber: resolvePartNumberForDocItem(p),
    ProductType: typeCode || 'HW',
    ProductGroup: safeText(p.GROUP) || '',
    ProductCurrency: cur,
    ProductQuantity: qty,
    ProductPriceBrutto: unit,
    ProductPriceBruttoFormatted: 'BRL ' + formatMoneyValue(unit, cur),
    ProductPriceSum: total,
    ProductPriceSumFormatted: 'BRL ' + formatMoneyValue(total, cur)
  });
  });

  (function () {
    var seen = Object.create(null);
    var labels = [];
    productsArr.forEach(function (row) {
      var lab = safeText(row.ProductFornecedor || "");
      if (!lab) return;
      var k = lab.toLowerCase();
      if (seen[k]) return;
      seen[k] = 1;
      labels.push(lab);
    });
    var supplierFromProducts = labels.join(" / ");
    if (supplierFromProducts) {
      values.supplierName = supplierFromProducts;
      values.proposalSupplierLabel = supplierFromProducts;
      values.fornecedorDistribuidor = supplierFromProducts;
    }
  })();

  // -- SERVIÇOS (só de SELECTED_SERVICES_CATALOG + MANUAL_SERVICES) --
  let totalServicesBRL = 0;
  let serviceCount = 0;
  let serviceQtyTotal = 0;

  const servicesArr = [];

  Object.keys(selServicesCat).forEach(function (id) {
    const s = selServicesCat[id];
    if (!s) return;
    const qty = Number(s.QUANTITY || 1);
    const unit = Number(s.SALE || s.PRICE || 0);
    const total = unit * qty;
    const cur = 'BRL';

    serviceCount += 1;
    serviceQtyTotal += qty;
    totalServicesBRL += total;

    var serviceSku = safeText(s.SKU || s.ServiceSku || (cf && cf.SKU && s[cf.SKU]) || s.PRODUCT_XML_ID || s.productXmlId || s.xmlId || s.UF_SKU || s.UF_CRM_SKU || s.PROPERTY_319 || '');
    var serviceOrigin = safeText(s.ORIGIN || s.ORIGEM || (cf && cf.ORIGIN && s[cf.ORIGIN]) || s.PROPERTY_323 || s.UF_ORIGIN || s.UF_ORIGEM || s.UF_CRM_ORIGIN || s.UF_CRM_ORIGEM || '');
    servicesArr.push({
      Index: servicesArr.length + 1,
      ServiceName: itemName(s),
      ServiceDescription: itemDescriptionForDoc(s),
      ServiceSku: serviceSku,
      ServiceOrigin: serviceOrigin,
      FORNECEDOR_LABEL: safeText(
        typeof window.resolveFornecedorLabel === "function"
          ? window.resolveFornecedorLabel(
              s.FORNECEDOR_LABEL || s.PROPERTY_327 || (cf.FORNECEDOR && s[cf.FORNECEDOR]) || ""
            )
          : s.FORNECEDOR_LABEL || ""
      ),
      ServicePartnumber: resolvePartNumberForDocItem(s),
      ServiceType: 'SRV',
      ServiceGroup: safeText(s.GROUP) || '',
      ServiceCurrency: cur,
      ServiceQuantity: qty,
      ServicePriceBrutto: unit,
      ServicePriceBruttoFormatted: 'BRL ' + formatMoneyValue(unit, cur),
      ServicePriceSum: total,
      ServicePriceSumFormatted: 'BRL ' + formatMoneyValue(total, cur)
    });
  });

  selManual.forEach(function (s, idx) {
    if (!s || !s.NAME) return;
    const qty = Number(s.QUANTITY || 1);
    const unit = Number(s.SALE || s.PRICE || 0);
    const total = unit * qty;
    const cur = 'BRL';

    serviceCount += 1;
    serviceQtyTotal += qty;
    totalServicesBRL += total;

    servicesArr.push({
      Index: servicesArr.length + 1,
      ServiceName: safeText(s.NAME) || 'Sem nome',
      ServiceDescription: safeText(s.NAME) || 'Sem nome',
      ServiceSku: '',
      ServicePartnumber: '',
      ServiceType: 'SRV',
      ServiceGroup: safeText(s.GROUP) || '',
      ServiceCurrency: cur,
      ServiceQuantity: qty,
      ServicePriceBrutto: unit,
      ServicePriceBruttoFormatted: 'BRL ' + formatMoneyValue(unit, cur),
      ServicePriceSum: total,
      ServicePriceSumFormatted: 'BRL ' + formatMoneyValue(total, cur)
    });
  });

  // -- TOTAIS --
  const totalBRL = totalProductsBRL + totalServicesBRL;
  const totalUSD = 0;

  // Arrays para o template (regiões repetíveis)
  values.Products = productsArr;
  values.Services = servicesArr;

  // Totais gerais
  values.TotalBRL = totalBRL;
  values.TotalUSD = totalUSD;
  values.TotalBRLFormatado = formatMoneyValue(totalBRL, 'BRL');
  values.TotalUSDFormatado = formatMoneyValue(0, 'BRL');
  values.TotalGeral = totalBRL;
  values.TotalGeralFormatado = formatMoneyValue(totalBRL, 'BRL');

  // Totais de serviço
  values.ServiceCount = serviceCount;
  values.ServiceQtyTotal = serviceQtyTotal;
  values.ServiceTotalBRL = totalServicesBRL;
  values.ServiceTotalUSD = 0;
  values.ServiceTotalBRLFormatado = formatMoneyValue(totalServicesBRL, 'BRL');
  values.ServiceTotalUSDFormatado = formatMoneyValue(0, 'BRL');
  values.ServiceTotalGeral = totalServicesBRL;
  values.ServiceTotalGeralFormatado = formatMoneyValue(totalServicesBRL, 'BRL');

  values.TotalServicosBRL = values.ServiceTotalBRL;
  values.TotalServicosUSD = values.ServiceTotalUSD;
  values.TotalServicosBRLFormatado = values.ServiceTotalBRLFormatado;
  values.TotalServicosUSDFormatado = values.ServiceTotalUSDFormatado;
  values.QuantidadeServicos = values.ServiceCount;
  values.QuantidadeTotalServicos = values.ServiceQtyTotal;

  // Totais de produto
  values.ProductCount = productCount;
  values.ProductQtyTotal = productQtyTotal;
  values.ProductTotalBRL = totalProductsBRL;
  values.ProductTotalUSD = 0;
  values.ProductTotalBRLFormatado = formatMoneyValue(totalProductsBRL, 'BRL');
  values.ProductTotalUSDFormatado = formatMoneyValue(0, 'BRL');

  // Lista textual de serviços
  values.ServicesListTexto = servicesArr.length
    ? servicesArr.map(function (s, idx) {
        return (idx + 1) + '. ' + (s.ServiceName || 'Servico') +
          ' | Qtd: ' + s.ServiceQuantity +
          ' | Unit: ' + s.ServicePriceBruttoFormatted +
          ' | Total: ' + s.ServicePriceSumFormatted;
      }).join('\n')
    : '';

  values.TotalGeralTexto = totalBRL > 0 ? 'BRL ' + formatMoneyValue(totalBRL, 'BRL') : '0,00';

  // Contato no documento ({companyContact} / {contato}): UF empresa → UF negócio → contato CRM
  const contact = window.CONTACT_DATA;
  const CFco = window.COMPANY_CUSTOM_FIELDS || {};
  let contactForDoc = "";
  if (window.COMPANY_DATA && CFco.CONTATO_EMPRESA && window.COMPANY_DATA[CFco.CONTATO_EMPRESA] !== undefined && window.COMPANY_DATA[CFco.CONTATO_EMPRESA] !== null && window.COMPANY_DATA[CFco.CONTATO_EMPRESA] !== "") {
    contactForDoc = scalarBitrixField(window.COMPANY_DATA[CFco.CONTATO_EMPRESA]);
  }
  if (!contactForDoc && window.SELECTED_DEAL && CFco.CONTATO_EMPRESA && window.SELECTED_DEAL[CFco.CONTATO_EMPRESA] !== undefined && window.SELECTED_DEAL[CFco.CONTATO_EMPRESA] !== null && window.SELECTED_DEAL[CFco.CONTATO_EMPRESA] !== "") {
    contactForDoc = scalarBitrixField(window.SELECTED_DEAL[CFco.CONTATO_EMPRESA]);
  }
  if (!contactForDoc && contact) {
    contactForDoc = [contact.NAME, contact.LAST_NAME].filter(Boolean).join(" ").trim() || "";
  }
  if (!contactForDoc && window.COMPANY_DATA && window.COMPANY_DATA.CompanyContactName) {
    contactForDoc = window.COMPANY_DATA.CompanyContactName;
  }
  if (!contactForDoc && window.CLIENT_OPTIONS) {
    contactForDoc = String(window.CLIENT_OPTIONS.contatoEmpresa || window.CLIENT_OPTIONS.CONTATO_EMPRESA || "").trim();
  }
  values.ContactName = contactForDoc;
  values.contatoEmpresa = contactForDoc;

  // Empresa
  if (window.COMPANY_DATA) {
    const company = window.COMPANY_DATA;
    const CF = window.COMPANY_CUSTOM_FIELDS || {};

    values.CompanyTitle = company.TITLE || company.COMPANY_TITLE || values.CompanyTitle || "";

    if (company.ADDRESS) values.CompanyAddress = company.ADDRESS;
    if (company.ADDRESS_CITY) values.CompanyCity = company.ADDRESS_CITY;
    if (company.ADDRESS_REGION) values.CompanyRegion = company.ADDRESS_REGION;
    if (company.ADDRESS_POSTAL_CODE) values.CompanyPostalCode = company.ADDRESS_POSTAL_CODE;
    // Endereço completo (de fetchCompanyDataFull ou montado)
    values.CompanyAddressFull = company.CompanyAddressFull
      || company.FULL_ADDRESS
      || [company.ADDRESS, company.ADDRESS_CITY, company.ADDRESS_REGION].filter(Boolean).join(" - ")
      || company.ADDRESS_2
      || "";

    if (CF.CNPJ && company[CF.CNPJ]) {
      const cnpj = company[CF.CNPJ];
      values.CompanyCNPJ = typeof cnpj === "string" ? cnpj : (cnpj?.VALUE || cnpj?.value || "");
    }
    // Fallback: campos padrão/alternativos do Bitrix24 para CNPJ / VAT
    if (!values.CompanyCNPJ) {
      const cnpjFallbackFields = ['VAT_ID', 'RQ_VAT_ID', 'UF_CRM_CNPJ', 'CNPJ', 'cnpj'];
      for (const f of cnpjFallbackFields) {
        if (company[f]) {
          const raw = company[f];
          const v = typeof raw === 'string' ? raw : (raw?.VALUE || raw?.value || String(raw || ''));
          if (v && v !== 'null' && v !== 'undefined') { values.CompanyCNPJ = v; break; }
        }
      }
    }
    if (CF.IE && company[CF.IE] !== undefined && company[CF.IE] !== null && company[CF.IE] !== "") {
      values.CompanyIE = scalarBitrixField(company[CF.IE]);
    }
    // CNPJ base da empresa (para entrega)
    const clientCnpj = values.CompanyCNPJ || (CF.CNPJ && company[CF.CNPJ]
      ? (typeof company[CF.CNPJ] === "string"
          ? company[CF.CNPJ]
          : (company[CF.CNPJ]?.VALUE || company[CF.CNPJ]?.value || ""))
      : "");
    if (clientCnpj) {
      const cnpjStr = String(clientCnpj).trim();
      values.CnpjEntrega = cnpjStr;
    }

    // CNPJ de Faturamento:
    // - Somente quando houver itens HW / SW / Licença (ITEM_TYPE = HW/SW/LC)
    // - clientOpts.faturamentoUF vem do negócio: lista UF_CRM_1776194775 (local Barueri x ES), via applyLocalFaturamentoUfFromDeal.
    // - Regra:
    //   1) Se UF faturamento for diferente de SP -> CNPJ_ES
    //   2) Caso contrário -> CNPJ_BARUERI
    if (hasHwSwLc) {
      const ufFat = String(clientOpts.faturamentoUF || '').trim().toUpperCase();
      let faturamentoCnpj = '';

      if (ufFat && ufFat !== 'SP') {
        faturamentoCnpj = CNPJ_ES;
      } else {
        faturamentoCnpj = CNPJ_BARUERI;
      }

      values.CnpjFaturamento = faturamentoCnpj;
    } else if (clientCnpj && !values.CnpjFaturamento) {
      // Fallback: se não tiver HW/SW/LC, usar o próprio CNPJ da empresa
      values.CnpjFaturamento = String(clientCnpj).trim();
    }
  } else if (deal?.COMPANY_TITLE) {
    values.CompanyTitle = deal.COMPANY_TITLE;
  }

  var ieFromOpts = (clientOpts.ie != null ? String(clientOpts.ie) : "").trim();
  if (!ieFromOpts && clientOpts.IE != null) ieFromOpts = String(clientOpts.IE).trim();
  if (!ieFromOpts && deal && window.DEAL_CLIENT_IE_UF) {
    var ufIe = String(window.DEAL_CLIENT_IE_UF || "").trim();
    if (ufIe && deal[ufIe] !== undefined && deal[ufIe] !== null && deal[ufIe] !== "") {
      if (typeof window.extractDealUserFieldScalar === "function") {
        var qIe = window.extractDealUserFieldScalar(deal[ufIe]);
        if (qIe && qIe !== "[object Object]") {
          if (!/^\d+$/.test(qIe)) ieFromOpts = qIe;
          else if (window.DEAL_ENUM_CACHE && window.DEAL_ENUM_CACHE[ufIe + "_" + qIe]) {
            ieFromOpts = String(window.DEAL_ENUM_CACHE[ufIe + "_" + qIe]).trim();
          }
        }
      }
      if (!ieFromOpts && typeof window.dealUserFieldEnumId === "function") {
        var eidIe = window.dealUserFieldEnumId(deal[ufIe]);
        if (eidIe && window.DEAL_ENUM_CACHE && window.DEAL_ENUM_CACHE[ufIe + "_" + eidIe]) {
          ieFromOpts = String(window.DEAL_ENUM_CACHE[ufIe + "_" + eidIe]).trim();
        }
      }
    }
  }
  if (ieFromOpts) {
    values.CompanyIE = ieFromOpts;
    values.companyIe = ieFromOpts;
  }

  if (typeof window.propostaFlowLog === "function") {
    window.propostaFlowLog("gerarDoc:apos_montar_itens_e_empresa", {
      produtos: productCount,
      servicos: serviceCount,
      CompanyTitle: values.CompanyTitle,
      CompanyIE: values.CompanyIE,
      companyIe: values.companyIe,
      CompanyCNPJ: values.CompanyCNPJ ? String(values.CompanyCNPJ).slice(0, 24) + (String(values.CompanyCNPJ).length > 24 ? "…" : "") : "",
      supplierName: values.supplierName,
      CnpjFaturamento: values.CnpjFaturamento,
      objetivo: (values.ufCrmObjetivoProposta || "").slice(0, 120),
      formaPagamento: (values.ufCrmFormaPagamento || "").slice(0, 80),
      prazoEntrega: values.ufCrmPrazoDeEntrega,
      campoIECustomEmpresa: window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.IE,
      CLIENT_OPTIONS_ie: clientOpts.ie != null ? String(clientOpts.ie).slice(0, 80) : "",
    });
  }

  function buscarResponsavel(cb) {
    const responsavelId = extractUserId(deal?.ASSIGNED_BY_ID);
    if (!responsavelId) return cb();

    var done = false;
    var safeCb = function () { if (!done) { done = true; cb(); } };
    var timeout = setTimeout(safeCb, 6000);

    const ramalField = window.USER_RAMAL_FIELD || "UF_PHONE_INNER";
    BX24.callMethod("user.get", {
      ID: responsavelId,
      select: ["ID", "NAME", "LAST_NAME", "EMAIL", "WORK_PHONE", "PERSONAL_MOBILE", "PERSONAL_PHONE", ramalField]
    }, (respRes) => {
      clearTimeout(timeout);
      if (done) return;
      var u = (respRes && !respRes.error() && respRes.data && respRes.data()[0]) ? respRes.data()[0] : null;
      if (u) {
        values.ufCrmResponsavel = [u.NAME, u.LAST_NAME].filter(Boolean).join(" ");
        values.ufCrmResponsavelEmail = u.EMAIL || "";
        var personalPhone = (u.PERSONAL_MOBILE || u.PERSONAL_PHONE || "").toString().trim();
        var workPhone = (u.WORK_PHONE || "").toString().trim();
        values.ufCrmResponsavelPersonalPhone = personalPhone;
        values.ufCrmResponsavelWorkPhone = workPhone;
        values.ufCrmResponsavelPhone = [personalPhone, workPhone].filter(Boolean).join(" | ") || "";
        var ramal = (u[ramalField] != null && u[ramalField] !== "") ? String(u[ramalField]).trim() : "";
        values.ufCrmResponsavelExtension = ramal;
        values.responsibleExtension = ramal;
      }
      safeCb();
    });
  }

  function buscarSupervisor(cb) {
    const rawValue = deal?.UF_CRM_1765550733;
    const supervisorId = extractUserId(rawValue);
    if (!supervisorId) return cb();

    var done = false;
    var safeCb = function () { if (!done) { done = true; cb(); } };
    var timeout = setTimeout(safeCb, 6000);

    const ramalField = window.USER_RAMAL_FIELD || "UF_PHONE_INNER";
    BX24.callMethod("user.get", {
      ID: supervisorId,
      select: ["ID", "NAME", "LAST_NAME", "EMAIL", "WORK_PHONE", "PERSONAL_MOBILE", "PERSONAL_PHONE", ramalField]
    }, (userRes) => {
      clearTimeout(timeout);
      if (done) return;
      var u = (userRes && !userRes.error() && userRes.data && userRes.data()[0]) ? userRes.data()[0] : null;
      if (u) {
        values.ufCrmSupervisorNome = [u.NAME, u.LAST_NAME].filter(Boolean).join(" ");
        values.ufCrmSupervisorEmail = u.EMAIL || "";
        var personalPhone = (u.PERSONAL_MOBILE || u.PERSONAL_PHONE || "").toString().trim();
        var workPhone = (u.WORK_PHONE || "").toString().trim();
        values.ufCrmSupervisorPersonalPhone = personalPhone;
        values.ufCrmSupervisorWorkPhone = workPhone;
        values.ufCrmSupervisorPhone = personalPhone || "";
        var ramal = (u[ramalField] != null && u[ramalField] !== "") ? String(u[ramalField]).trim() : "";
        values.ufCrmSupervisorExtension = workPhone || ramal;
        values.supervisorExtension = workPhone || ramal;
      }
      safeCb();
    });
  }

  function buscarGerentePorId(gerenteId, cb) {
    if (!gerenteId) return cb();

    var done = false;
    var safeCb = function () { if (!done) { done = true; cb(); } };
    var timeout = setTimeout(safeCb, 6000);

    const ramalField = window.USER_RAMAL_FIELD || "UF_PHONE_INNER";
    BX24.callMethod("user.get", {
      ID: gerenteId,
      select: ["ID", "NAME", "LAST_NAME", "EMAIL", "WORK_PHONE", "PERSONAL_MOBILE", "PERSONAL_PHONE", ramalField]
    }, (gerenteRes) => {
      clearTimeout(timeout);
      if (done) return;
      var g = (gerenteRes && !gerenteRes.error() && gerenteRes.data && gerenteRes.data()[0]) ? gerenteRes.data()[0] : null;
      if (g) {
        values.ufCrmGerenteResponsavel = [g.NAME, g.LAST_NAME].filter(Boolean).join(" ");
        values.ufCrmGerenteResponsavelEmail = g.EMAIL || "";
        var personalPhone = (g.PERSONAL_MOBILE || g.PERSONAL_PHONE || "").toString().trim();
        var workPhone = (g.WORK_PHONE || "").toString().trim();
        values.ufCrmGerenteResponsavelPersonalPhone = personalPhone;
        values.ufCrmGerenteResponsavelWorkPhone = workPhone;
        values.ufCrmGerenteResponsavelPhone = [personalPhone, workPhone].filter(Boolean).join(" | ") || "";
        var ramal = (g[ramalField] != null && g[ramalField] !== "") ? String(g[ramalField]).trim() : "";
        values.ufCrmGerenteExtension = ramal;
      }
      safeCb();
    });
  }

  function buscarGerenteDoResponsavel(cb) {
    const responsavelId = extractUserId(deal?.ASSIGNED_BY_ID);
    if (!responsavelId) return cb();

    var done = false;
    var safeCb = function () { if (!done) { done = true; cb(); } };
    var timeout = setTimeout(safeCb, 8000);

    BX24.callMethod("user.get", {
      ID: responsavelId,
      select: ["ID", "NAME", "LAST_NAME", "EMAIL", "PERSONAL_MOBILE", "PERSONAL_PHONE", "WORK_PHONE", "UF_DEPARTMENT", "UF_HEAD_ID", "UF_MANAGER_ID", "UF_CRM_MANAGER_ID"]
    }, (respRes) => {
      clearTimeout(timeout);
      if (done) return;
      var responsavel = (respRes && !respRes.error() && respRes.data && respRes.data()[0]) ? respRes.data()[0] : null;
      if (!responsavel) return safeCb();

      // 1) tenta via UF_* do usuário
      var gerenteId =
        extractUserId(responsavel.UF_HEAD_ID) ||
        extractUserId(responsavel.UF_MANAGER_ID) ||
        extractUserId(responsavel.UF_CRM_MANAGER_ID);

      if (gerenteId) return buscarGerentePorId(gerenteId, safeCb);

      // 2) fallback via departamento (department.get pode retornar 401 se sem permissão)
      var departmentId = extractUserId(responsavel.UF_DEPARTMENT);
      if (!departmentId) return safeCb();

      var deptDone = false;
      var deptSafeCb = function () {
        if (!deptDone) {
          deptDone = true;
          safeCb();
        }
      };
      var deptTimeout = setTimeout(deptSafeCb, 6000);

      BX24.callMethod("department.get", { ID: departmentId }, (deptRes) => {
        clearTimeout(deptTimeout);
        if (deptDone) return;
        if (deptRes && deptRes.error && deptRes.error()) return deptSafeCb();

        var list = (deptRes && deptRes.data) ? deptRes.data() : [];
        var dept = Array.isArray(list) ? list[0] : list;
        var headId = extractUserId(dept && dept.UF_HEAD);
        if (headId) return buscarGerentePorId(headId, deptSafeCb);
        deptSafeCb();
      });
    });
  }

  // Função para buscar e preencher controle de proposta
  async function buscarControleProposta() {
    try {
      const dealId = deal?.ID || dealIdForUpload;
      if (!dealId) {
        dlog("[Controle Proposta] dealId não disponível, pulando busca de versões");
        values.versioning = [];
        return;
      }

      dlog("[Controle Proposta] Buscando versões para dealId:", dealId, "quoteId:", quoteId);

      if (typeof loadVersionListFields === "function") {
        await new Promise(function (resolve) {
          loadVersionListFields(function () {
            resolve();
          });
        });
      }

      if (typeof window.getMergedVersionListFieldCodes === "function") {
        var _m = window.getMergedVersionListFieldCodes();
      }

      // Busca todas as versões (SEM filtrar por quoteId para pegar TODAS as versões do negócio)
      const elements = await getAllVersionsFromList(dealId, null);
      

      // Monta as linhas da tabela
      let rows = await buildProposalControlRows(elements);

      // Nova versão: já pode ter sido gravada em persistVersionListRowEarly (clique em Gerar proposta).
      {
        dlog("[Controle Proposta] Criando / reutilizando versão...");
        var pin = window._versionListRowPinnedForDoc;
        var pinOk =
          pin &&
          Number(pin.dealId) === Number(dealId) &&
          Number(pin.quoteId) === Number(quoteId) &&
          Number(pin.elementId) > 0 &&
          Date.now() - Number(pin.ts || 0) < 5 * 60 * 1000;

        if (pinOk) {
          values._versionElementId = Number(pin.elementId);
          window._versionListAttachElementId = Number(pin.elementId);
          window._versionListRowPinnedForDoc = null;
          var hasPinVersion = rows.some(function (r) {
            return Number(r.VERSAO) === Number(pin.nextVersion);
          });
          if (!hasPinVersion) {
            rows.push({
              DATA: pin.dataFormatada,
              VERSAO: String(pin.nextVersion),
              AUTOR: String(pin.autorNome || "").trim(),
              ALTERACAO: pin.alteracaoTexto,
              _quoteIdStr: String(quoteId || ""),
              _fileRaw: undefined,
            });
            rows.sort(function (a, b) {
              return (Number(a.VERSAO) || 0) - (Number(b.VERSAO) || 0);
            });
          }
        } else {
          const nextVersion = calculateNextVersion(elements);

          const currentUser = window.CURRENT_USER || null;
          let autorNome = "";
          if (currentUser && currentUser.ID) {
            autorNome = await getUserName(currentUser.ID);
          }

          const now = new Date();
          const day = String(now.getDate()).padStart(2, "0");
          const month = String(now.getMonth() + 1).padStart(2, "0");
          const year = now.getFullYear();
          const dataFormatada = `${day}/${month}/${year}`;

          const alteracaoTexto = (clientOpts.proposalAlteracao || "").trim()
            || `Proposta gerada em ${dataFormatada}`;

          const newRow = {
            DATA: dataFormatada,
            VERSAO: String(nextVersion),
            AUTOR: autorNome || "",
            ALTERACAO: alteracaoTexto,
          };

          rows.push(newRow);

          rows.sort((a, b) => {
            const vA = Number(a.VERSAO) || 0;
            const vB = Number(b.VERSAO) || 0;
            return vA - vB;
          });

          try {
            const elementId = await saveNewVersion(dealId, quoteId, nextVersion, alteracaoTexto, autorNome);
            dlog("[Controle Proposta] Nova versão salva com sucesso, ID:", elementId);
            values._versionElementId = Number(elementId) || null;
            if (values._versionElementId) window._versionListAttachElementId = values._versionElementId;
          } catch (saveErr) {
            dlog("[Controle Proposta] Erro ao salvar versão:", saveErr);
            values._versionElementId = null;
          }
        }
      }

      // Garantir que todos os valores sejam strings (não objetos)
      const rowsForTemplate = rows.map(row => {
        return {
          DATA: String(row.DATA || "").trim(),
          VERSAO: String(row.VERSAO || "").trim(),
          AUTOR: String(row.AUTOR || "").trim(),
          ALTERACAO: String(row.ALTERACAO || "").trim()
        };
      });

      // Formato para payload (versioning): versionDate (YYYY-MM-DD), version, versionChange
      function dataToVersionDate(dataStr) {
        if (!dataStr) return "";
        const s = String(dataStr).trim();
        const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        return s;
      }

      values.versioning = rowsForTemplate.map(function (r) {
        return {
          versionDate: dataToVersionDate(r.DATA),
          version: r.VERSAO,
          versionChange: r.ALTERACAO
        };
      });

      // Se houver versões, passar também como texto formatado (para template atual)
      if (rowsForTemplate.length > 0) {
        const versoesTexto = rowsForTemplate.map((r) => {
          const autor = (r.AUTOR || "").replace(/\s+/g, " ").trim();
          const alteracao = (r.ALTERACAO || "").replace(/\s+/g, " ").trim();
          const alteracaoCurta = alteracao.length > 160 ? alteracao.slice(0, 160) + "..." : alteracao;
          return `Versão ${r.VERSAO} | ${r.DATA} | ${autor}\r\n${alteracaoCurta}`;
        }).join("\r\n\r\n");
        values.ProposalControlTexto = versoesTexto;
      } else {
        values.ProposalControlTexto = "";
      }

      dlog("[Controle Proposta] Tabela preenchida com", rowsForTemplate.length, "versões");
    } catch (error) {
      values.ProposalControlTexto = "";
      values.versioning = [];
    }
  }

  // Engenharia + responsável + gerente + supervisor + controle proposta -> cria doc via backend
  let runCreateExecuted = false;
  const runCreate = async () => {
    if (runCreateExecuted) {
      return;
    }
    runCreateExecuted = true;
    await buscarControleProposta();
    // ID fixo desta geração — evita anexar no elemento errado se houver 2º clique/XHR anterior
    const versionElementIdForThisDoc = values._versionElementId != null ? Number(values._versionElementId) : null;
    if (typeof window.propostaFlowLog === "function") {
      window.propostaFlowLog("gerarDoc:antes_backend_docx", {
        dealId: dealIdForUpload,
        quoteId: quoteId,
        scenario: scenario,
        versionElementId: versionElementIdForThisDoc,
        CompanyIE: values.CompanyIE,
        supplierName: values.supplierName,
        nProdutos: values.Products && values.Products.length,
        nServicos: values.Services && values.Services.length,
        nVersoes: values.versioning && values.versioning.length,
        responsavel: (values.ufCrmResponsavel || "").slice(0, 60),
        engenheiro: (values.ufCrmEngRespNome || "").slice(0, 60),
        supervisor: (values.ufCrmSupervisorNome || "").slice(0, 60),
        FORNECEDOR_DATA_keys: window.FORNECEDOR_DATA ? Object.keys(window.FORNECEDOR_DATA) : null,
      });
    }
    if (typeof generateProposalDocxFromTemplate === "function") {
      createDocumentWithProjectDocx(values, scenario, dealIdForUpload, quoteId, versionElementIdForThisDoc);
    } else {
      proposalGenProgressFail("Gerador DOCX não carregado.", 78);
      setQuoteResultMessage("Erro: proposalDocxGenerator não carregado.", "error");
      _generateQuoteRunning = false;
      if (typeof setGenerateProposalButtonBusy === "function") setGenerateProposalButtonBusy(false);
      if (typeof uxToastProposal === "function") {
        uxToastProposal("Gerador DOCX não carregado. Recarregue a página.", "error");
      }
    }
  };

  if (deal?.ID) {
    buscarDadosEngenharia(deal.ID)
      .then((eng) => {
        if (eng) {
          values.ufCrmEngStageId = eng.stageId || "";
          values.ufCrmEngRespNome = eng.responsavelNome || "";
          values.ufCrmEngRespEmail = eng.responsavelEmail || "";
          values.ufCrmEngRespPersonalPhone = eng.responsavelPersonalPhone || "";
          values.ufCrmEngRespWorkPhone = eng.responsavelWorkPhone || "";
          values.ufCrmEngRespPhone = eng.responsavelPhone || "";
          values.ufCrmEngRespExtension = eng.responsavelExtension || "";
          values.engineerExtension = eng.responsavelExtension || "";
        }

        buscarResponsavel(() => {
          buscarGerenteDoResponsavel(() => {
            buscarSupervisor(runCreate);
          });
        });
      })
      .catch(() => {
        buscarResponsavel(() => {
          buscarGerenteDoResponsavel(() => {
            buscarSupervisor(runCreate);
          });
        });
      });
  } else {
    buscarResponsavel(() => {
      buscarGerenteDoResponsavel(() => {
        buscarSupervisor(runCreate);
      });
    });
  }
}

/* ============================================================
   createDocumentWithProjectDocx (tabelas dinâmicas via backend)
   ============================================================ */
/**
 * @param {number|null|undefined} versionElementIdPinned - ELEMENT_ID da versão criada nesta execução (após buscarControleProposta).
 *   Se informado, o anexo do DOCX usa só este ID (não lê values._versionElementId no callback async — evita corrida com 2 gerações).
 */
function createDocumentWithProjectDocx(values, scenario, dealIdForUpload, quoteId, versionElementIdPinned) {
  proposalGenProgressSetSteps(2, 82, "Gerando arquivo DOCX no servidor...");
  const cf = window.PRODUCT_CUSTOM_FIELDS || {};
  var pinnedAttachId =
    versionElementIdPinned != null && versionElementIdPinned !== ""
      ? Number(versionElementIdPinned)
      : NaN;
  if (isNaN(pinnedAttachId) || pinnedAttachId <= 0) pinnedAttachId = null;

  function formatDeadlineForDoc(days) {
    if (days === undefined || days === null || days === "") return "";
    const n = Number(days);
    return isNaN(n) || n < 0 ? "" : n + " Dias";
  }

  function normalizeMoneyForDoc(s) {
    if (!s || typeof s !== "string") return s || "";
    return s.replace(/^BRL\s*/i, "R$ ").trim();
  }

  function trimDocStr(v) {
    if (v == null) return "";
    var s = String(v).trim();
    return s;
  }

  function pickSkuDocRow(p) {
    if (!p) return "";
    if (trimDocStr(p.ProductSku)) return trimDocStr(p.ProductSku);
    return trimDocStr(
      p.SKU ||
        (cf.SKU && p[cf.SKU]) ||
        p.PRODUCT_XML_ID ||
        p.productXmlId ||
        p.xmlId ||
        p.UF_SKU ||
        p.UF_CRM_SKU ||
        p.PROPERTY_319 ||
        ""
    );
  }

  function pickPartNumberDocRow(p) {
    if (!p) return "";
    if (trimDocStr(p.ProductPartnumber)) return trimDocStr(p.ProductPartnumber);
    if (trimDocStr(p.PARTNUMBER)) return trimDocStr(p.PARTNUMBER);
    if (cf.PARTNUMBER && trimDocStr(p[cf.PARTNUMBER])) return trimDocStr(p[cf.PARTNUMBER]);
    var codeStr = trimDocStr(p.CODE || "");
    var idStr = trimDocStr(p.ID || p.PRODUCT_ID || "");
    if (codeStr && (!idStr || codeStr !== idStr)) return codeStr;
    return trimDocStr(p.XML_ID || p.PRODUCT_XML_ID || p.productXmlId || p.xmlId || "");
  }

  function pickDescriptionDocRow(p) {
    if (!p) return "";
    var out = "";
    if (trimDocStr(p.ProductDescription)) out = trimDocStr(p.ProductDescription);
    else if (typeof window.mergeProductDescriptionFromBitrix === "function") {
      out = trimDocStr(window.mergeProductDescriptionFromBitrix(p));
    }
    if (!out) out = trimDocStr(p.detailText || p.DETAIL_TEXT);
    if (!out) out = trimDocStr(p.DESCRIPTION);
    if (!out) out = trimDocStr(p.PREVIEW_TEXT || p.previewText);
    if (!out) out = trimDocStr(p.NAME);
    if (!out) out = trimDocStr(p.PRODUCT_NAME);
    if (!out) return "";
    var pn = pickPartNumberDocRow(p);
    var sku = trimDocStr(p.SKU || p.PROPERTY_319 || "");
    var ol = out.toLowerCase();
    if (pn && ol === pn.toLowerCase()) return "";
    if (sku && ol === sku.toLowerCase()) return "";
    return out;
  }

  function pickNcmDocRow(p) {
    if (!p) return "";
    if (trimDocStr(p.ProductNcm)) return trimDocStr(p.ProductNcm);
    return trimDocStr(p.NCM || (cf.NCM && p[cf.NCM]) || p.PROPERTY_175 || "");
  }

  function pickOriginDocRow(p) {
    if (!p) return "";
    if (trimDocStr(p.ProductOrigin)) return trimDocStr(p.ProductOrigin);
    return trimDocStr(
      p.ORIGIN ||
        p.ORIGEM ||
        (cf.ORIGIN && p[cf.ORIGIN]) ||
        p.PROPERTY_323 ||
        p.UF_ORIGIN ||
        p.UF_ORIGEM ||
        p.UF_CRM_ORIGIN ||
        p.UF_CRM_ORIGEM ||
        ""
    );
  }

  function pickFornecedorDocRow(p) {
    if (!p) return "";
    var raw =
      trimDocStr(p.ProductFornecedor) ||
      trimDocStr(p.FORNECEDOR_LABEL || (cf.FORNECEDOR && p[cf.FORNECEDOR]) || "");
    if (typeof window.resolveFornecedorLabel === "function") {
      return trimDocStr(window.resolveFornecedorLabel(raw));
    }
    return raw;
  }

  function mapProductToRow(p) {
    const unitPrice = Number(p && (p.ProductPriceBrutto ?? p.SALE ?? p.PRICE)) || 0;
    let prazo = "";
    if (values.ufCrmPrazoDeEntrega != null && values.ufCrmPrazoDeEntrega !== "") {
      const v = String(values.ufCrmPrazoDeEntrega).trim();
      prazo = /dias?$/i.test(v) ? v : v + " dias";
    }
    var skuVal = pickSkuDocRow(p);
    return {
      sku: skuVal,
      partNumber: pickPartNumberDocRow(p),
      description: pickDescriptionDocRow(p),
      ncm: pickNcmDocRow(p),
      origin: pickOriginDocRow(p),
      fornecedor: pickFornecedorDocRow(p),
      qty: (p && (p.ProductQuantity != null ? Number(p.ProductQuantity) : p.QUANTITY != null ? Number(p.QUANTITY) : 1)) || 1,
      unitPrice,
      deliveryDeadline: prazo,
      billing: (values.ufCrmFormaPagamento != null ? String(values.ufCrmFormaPagamento) : values.CnpjFaturamento != null ? String(values.CnpjFaturamento) : "") || "",
    };
  }

  function mapServiceToRow(s) {
    const unitPrice = Number(s && (s.ServicePriceBrutto ?? s.SALE ?? s.PRICE)) || 0;
    let prazo = "";
    if (values.ufCrmPrazoDeEntrega != null && values.ufCrmPrazoDeEntrega !== "") {
      const v = String(values.ufCrmPrazoDeEntrega).trim();
      prazo = /dias?$/i.test(v) ? v : v + " dias";
    }
    var skuVal = (s && (s.ServiceSku != null && s.ServiceSku !== "" ? String(s.ServiceSku) : s.SKU || (cf && cf.SKU && s[cf.SKU]) || s.PRODUCT_XML_ID || s.productXmlId || s.xmlId || s.UF_SKU || s.UF_CRM_SKU || s.PROPERTY_319 || "")) || "";
    var partSvc =
      s && trimDocStr(s.ServicePartnumber)
        ? trimDocStr(s.ServicePartnumber)
        : s && trimDocStr(s.PARTNUMBER)
          ? trimDocStr(s.PARTNUMBER)
          : "";
    return {
      sku: (typeof skuVal === "string" ? skuVal : String(skuVal || "")).trim(),
      partNumber: partSvc,
      description:
        (s &&
          (trimDocStr(s.ServiceDescription) ||
            (typeof window.mergeProductDescriptionFromBitrix === "function"
              ? trimDocStr(window.mergeProductDescriptionFromBitrix(s))
              : "") ||
            trimDocStr(s.detailText || s.DETAIL_TEXT) ||
            trimDocStr(s.ServiceName) ||
            trimDocStr(s.NAME) ||
            trimDocStr(s.DESCRIPTION) ||
            "")) ||
        "",
      ncm: s ? trimDocStr(s.NCM || (cf.NCM && s[cf.NCM]) || s.PROPERTY_175 || "") : "",
      origin: s ? trimDocStr(s.ORIGIN || s.ORIGEM || (cf.ORIGIN && s[cf.ORIGIN]) || s.PROPERTY_323 || "") : "",
      fornecedor: s
        ? trimDocStr(
            typeof window.resolveFornecedorLabel === "function"
              ? window.resolveFornecedorLabel(
                  s.FORNECEDOR_LABEL || (cf.FORNECEDOR && s[cf.FORNECEDOR]) || ""
                )
              : s.FORNECEDOR_LABEL || (cf.FORNECEDOR && s[cf.FORNECEDOR]) || ""
          )
        : "",
      qty: (s && (s.ServiceQuantity != null ? Number(s.ServiceQuantity) : s.QUANTITY != null ? Number(s.QUANTITY) : 1)) || 1,
      unitPrice,
      deliveryDeadline: prazo,
      billing: (values.ufCrmFormaPagamento != null ? String(values.ufCrmFormaPagamento) : values.CnpjFaturamento != null ? String(values.CnpjFaturamento) : "") || "",
    };
  }

  const productRows = (values.Products || []).map(mapProductToRow);
  const serviceRows = (values.Services || []).map(mapServiceToRow);

  const productsTable =
    typeof buildProductsTable === "function"
      ? buildProductsTable(
          productRows,
          values.ProductTotalBRL || 0
        )
      : {
          rows: productRows,
          productTotalFormatted: values.ProductTotalBRLFormatado || "R$ 0,00",
          hasRows: productRows.length > 0,
        };

  const servicesTable =
    typeof buildServicesTable === "function"
      ? buildServicesTable(
          serviceRows,
          values.ServiceTotalBRL || 0
        )
      : {
          rows: serviceRows,
          serviceTotalFormatted: values.ServiceTotalBRLFormatado || "R$ 0,00",
          hasRows: serviceRows.length > 0,
        };

  const companyAddressFull = values.CompanyAddressFull || [values.CompanyAddress, values.CompanyCity, values.CompanyRegion].filter(Boolean).join(" - ") || "";
  values.deliveryAddress = companyAddressFull;
  values.companyAddress = companyAddressFull;
  values.billingAddress = values.CnpjFaturamento ? "CNPJ " + values.CnpjFaturamento : companyAddressFull;

  const plainValues = {};
  for (const key in values) {
    const v = values[key];
    if (Array.isArray(v) || (v && typeof v === "object" && !(v instanceof Date))) continue;
    plainValues[key] = v == null ? "" : String(v);
  }

  const backendUrl = typeof BACKEND_URL !== "undefined" ? BACKEND_URL : "";

  if (typeof generateProposalDocxFromTemplate !== "function") {
    proposalGenProgressFail("Gerador DOCX não carregado.", 82);
    setQuoteResultMessage("Erro: proposalDocxGenerator não carregado.", "error");
    _generateQuoteRunning = false;
    if (typeof setGenerateProposalButtonBusy === "function") setGenerateProposalButtonBusy(false);
    if (typeof uxToastProposal === "function") {
      uxToastProposal("Gerador DOCX não carregado. Recarregue a página.", "error");
    }
    return;
  }

  var onSuccess = function (base64, filename) {
    var _attachLabel =
      typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()
        ? "registrando anexo no banco"
        : "registrando anexo na lista";
    proposalGenProgressSetSteps(3, 92, "Disponibilizando download e " + _attachLabel + "...");
    var doDownload = (typeof downloadBase64File === "function") ? downloadBase64File
      : (typeof ProposalDocxGenerator !== "undefined" && ProposalDocxGenerator.downloadBase64File)
        ? ProposalDocxGenerator.downloadBase64File.bind(ProposalDocxGenerator) : null;
    if (doDownload) doDownload(base64, filename);

    // ── Armazenar o documento na versão da lista ──────────────────────────────
    (function attachDocToVersion() {
      const versionElementId = pinnedAttachId != null ? pinnedAttachId : values._versionElementId;
      if (!versionElementId || !base64) {
        dlog("[Versão] Attachment ignorado: elementId=" + versionElementId + " base64=" + (base64 ? "ok" : "vazio"));
        return;
      }
      const VF = typeof window.getMergedVersionListFieldCodes === 'function'
        ? window.getMergedVersionListFieldCodes()
        : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {});
      const VT = window.VERSION_LIST_FIELD_TYPES || {};

      // 1) Prioridade: lógico proposta_file / PROPOSTA_FILE (lista 59)
      let FILE_FIELD =
        VF["proposta_file"] ||
        VF["PROPOSTA_FILE"] ||
        VF["DOCUMENTO"] ||
        VF["ARQUIVO"] ||
        VF["FILE"] ||
        VF["DOCX"];

      // 2) Tipo FILE / DISK na API
      if (!FILE_FIELD) {
        FILE_FIELD = Object.keys(VT).find(k => {
          const t = VT[k];
          return t === 'F' || t === 'DISK_FILE' || t.includes('FILE');
        });
      }

      // 3) Fallback por chaves semânticas no mapa mesclado
      if (!FILE_FIELD) {
        const normKat = k => k.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        FILE_FIELD = Object.keys(VF).find(k => {
          const n = normKat(k);
          return (n === 'PROPOSTA_FILE' || n.includes('DOCUMENTO') || n.includes('ARQUIVO') || n === 'FILE' || n.includes('DOCX')) && typeof VF[k] === 'string';
        });
      }


      const safeName = (filename || "proposta.docx").replace(/[^\w.\-]/g, "_");
      const cleanBase64 = String(base64).replace(/^data:[^;]+;base64,/, "");
      const listIdForUpdate = window.VERSION_LIST_ID || VERSION_LIST_ID || 59;

      // Determina se o campo é referência ao Disk (S:DiskFile) ou upload padrão (F)
      const fieldType = FILE_FIELD ? String(VT[FILE_FIELD] || "").toUpperCase() : "";
      const isDiskRefField = fieldType === 'DISK_FILE' || fieldType.includes('DISK');

      dlog("[Versão] Anexando '" + safeName + "' | elementId:", versionElementId, "| campo:", FILE_FIELD, "| tipo:", fieldType || "(sem tipo)");

      // ── Função auxiliar: upload para Disk ────────────────────────────────────
      // Usada para attachProposalFileToProductList e para campos tipo Disk reference
      function uploadToDisk(onFileId) {
        var authObj = null;
        try {
          if (typeof BX24 !== 'undefined') {
            if (typeof BX24.getAuth === 'function') authObj = BX24.getAuth();
            if (!authObj || !authObj.access_token) authObj = BX24.auth || null;
          }
        } catch (e) {}
        if (!authObj || !authObj.access_token) {
          return;
        }

        var docxBlob;
        try {
          var bc = atob(cleanBase64);
          var bytes = new Uint8Array(bc.length);
          for (var i = 0; i < bc.length; i++) bytes[i] = bc.charCodeAt(i);
          docxBlob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        } catch (e) {
          return;
        }

        BX24.callMethod("disk.storage.getlist", {}, function(storRes) {
          var folderId = null;
          if (!storRes.error()) {
            var storages = storRes.data() || [];
            var storage = storages.find(function(s) { return s.ENTITY_TYPE === 'company'; })
                       || storages.find(function(s) { return s.ENTITY_TYPE === 'network_drive'; })
                       || storages[0];
            if (storage) folderId = storage.ROOT_OBJECT_ID;
          }
          if (!folderId) {
            return;
          }

          BX24.callMethod("disk.folder.uploadfile", { id: folderId, generateUniqueName: true }, function(upInit) {
            if (upInit.error()) {
              return;
            }
            var init = upInit.data() || {};
            var uploadUrl = init.uploadUrl || init.UPLOAD_URL;
            var fieldName = init.field || init.FIELD || "file";
            if (!uploadUrl) {
              return;
            }

            var uniqueName = safeName.replace(/(\.[^.]+)$/, function(ext) { return "-" + Date.now() + ext; });
            if (uniqueName === safeName) uniqueName = safeName + "-" + Date.now();
            var diskForm = new FormData();
            diskForm.append(fieldName, docxBlob, uniqueName);

            fetch(uploadUrl, { method: "POST", body: diskForm })
              .then(function(r) { return r.text(); })
              .then(function(text) {
                var data;
                try { data = JSON.parse(text); } catch(e) {
                }
                if (data.error) {
                  return;
                }
                var file = data.result;
                if (!file && data.ID != null) file = data;
                if (!file || file.ID == null) {
                  return;
                }
                onFileId(String(file.ID));
              })
              .catch(function() {});
          });
        });
      }

      if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
        uploadToDisk(function (driveFileId) {
          var targetEid =
            Number(versionElementId) ||
            Number(window._versionListAttachElementId) ||
            (window._versionListRowPinnedForDoc && Number(window._versionListRowPinnedForDoc.elementId));
          if (targetEid > 0 && typeof window.attachFileToVersionList === "function") {
            window.attachFileToVersionList(targetEid, driveFileId);
          }
        });
        return;
      }

      // ── Função auxiliar: atualizar elemento de lista com o arquivo ────────────
      function wrapDiskIdForListField(val) {
        if (val == null || !FILE_FIELD) return val;
        var meta = (window.VERSION_LIST_FIELD_META || {})[FILE_FIELD];
        if (meta && meta.multiple && typeof val !== "object") {
          return Array.isArray(val) ? val : [String(val)];
        }
        return val;
      }

      function updateVersionListElement(elementName, fileValue) {
        var fv = fileValue;
        if (fv != null && typeof fv === "object" && fv.fileData) {
          /* campo F com { fileData: [...] } */
        } else if (fv != null && (typeof fv === "string" || typeof fv === "number")) {
          if (typeof window.attachFileToVersionList === "function") {
            var targetEid =
              versionElementId ||
              window._versionListAttachElementId ||
              (window._versionListRowPinnedForDoc && window._versionListRowPinnedForDoc.elementId);
            targetEid = Number(targetEid);
            if (targetEid > 0) {
              window.attachFileToVersionList(targetEid, String(fv), elementName);
              return;
            }
          }
          fv = wrapDiskIdForListField(String(fv));
        }
        if (window._lastProposalPayloads) {
          var logFv = fv;
          if (logFv && typeof logFv === "object" && logFv.fileData && Array.isArray(logFv.fileData)) {
            logFv = {
              _type: "fileData",
              fileName: logFv.fileData[0],
              base64Chars: logFv.fileData[1] ? String(logFv.fileData[1]).length : 0,
            };
          }
          window._lastProposalPayloads.list59.versionRows.push({
            method: "lists.element.update",
            elementId: versionElementId,
            iblockId: listIdForUpdate,
            fields: cloneForPayloadLog({ NAME: elementName, [FILE_FIELD]: logFv }),
          });
        }
        BX24.callMethod("lists.element.update", {
          IBLOCK_TYPE_ID: "lists",
          IBLOCK_ID: listIdForUpdate,
          ELEMENT_ID: versionElementId,
          FIELDS: { NAME: elementName, [FILE_FIELD]: fv }
        }, function(res) {
          if (res.error()) {
            if (fileValue && typeof fileValue === "object" && fileValue.fileData) {
              BX24.callMethod("lists.element.update", {
                IBLOCK_TYPE_ID: "lists",
                IBLOCK_ID: listIdForUpdate,
                ELEMENT_ID: versionElementId,
                FIELDS: { NAME: elementName, [FILE_FIELD]: fileValue.fileData },
              }, function() {});
            }
          }
        });
      }

      // ── Fluxo principal ───────────────────────────────────────────────────────
      if (!FILE_FIELD) {
        return;
      }

      // Obtém o NAME atual do elemento (obrigatório no update)
      BX24.callMethod("lists.element.get", {
        IBLOCK_TYPE_ID: "lists",
        IBLOCK_ID: listIdForUpdate,
        ELEMENT_ID: versionElementId
      }, function(getRes) {
        var elementName = "Versão #" + versionElementId;
        if (!getRes.error()) {
          var rawData = getRes.data();
          // lists.element.get retorna array ou objeto indexado — normaliza
          var el = Array.isArray(rawData)
            ? (rawData[0] || {})
            : (rawData && typeof rawData === 'object' ? (Object.values(rawData)[0] || rawData) : {});
          if (el.NAME != null && String(el.NAME).trim() !== "") elementName = String(el.NAME);
        } else {
        }

        if (isDiskRefField) {
          uploadToDisk(function(driveFileId) {
            updateVersionListElement(elementName, driveFileId);
          });
        } else {
          updateVersionListElement(elementName, { fileData: [safeName, cleanBase64] });
        }
      });
    })();
    // ─────────────────────────────────────────────────────────────────────────

    setQuoteResultHTML(
      "<div class='quote-result__lead'>✅ Proposta gerada com sucesso</div>" +
        "<p class='hint quote-result__sub'>Clique no botão para baixar o documento.</p>" +
        "<button type='button' class='btn btn-secondary' id='btn-download-proposal'>📄 Baixar proposta</button>",
      "success"
    );
    var btn = document.getElementById("btn-download-proposal");
    if (btn && doDownload) {
      btn.onclick = function () {
        doDownload(base64, filename);
      };
    }
    proposalGenProgressComplete("Proposta pronta. O anexo pode levar alguns segundos na lista.");
    _generateQuoteRunning = false;
    if (typeof setGenerateProposalButtonBusy === "function") {
      setGenerateProposalButtonBusy(false, { keepHint: true });
    }
    var hintEl = document.getElementById("proposal-download-hint");
    if (hintEl && filename) {
      hintEl.style.display = "block";
      hintEl.textContent = "Arquivo: " + filename;
    }
    if (typeof uxToastProposal === "function") {
      uxToastProposal("Proposta gerada. O download deve iniciar automaticamente.", "success");
    }
  };

  var onError = function (msg) {
    proposalGenProgressFail("Erro ao gerar DOCX: " + msg, 85);
    setQuoteResultMessage("Erro ao gerar proposta: " + msg, "error");
    _generateQuoteRunning = false;
    if (typeof setGenerateProposalButtonBusy === "function") setGenerateProposalButtonBusy(false);
    if (typeof uxToastProposal === "function") uxToastProposal(String(msg || "Erro ao gerar DOCX"), "error");
  };

  const versioning = Array.isArray(values.versioning) ? values.versioning : [];

  if (typeof window.propostaFlowLog === "function") {
    window.propostaFlowLog("gerarDoc:payload_POST_generate", {
      scenario: scenario,
      dealId: dealIdForUpload,
      quoteId: quoteId,
      backendUrl: backendUrl ? String(backendUrl).slice(0, 60) : "(vazio)",
      linhasTabelaProdutos: productsTable && productsTable.rows ? productsTable.rows.length : 0,
      linhasTabelaServicos: servicesTable && servicesTable.rows ? servicesTable.rows.length : 0,
      plainValues_chaves: Object.keys(plainValues).length,
      amostraCampos: {
        CompanyTitle: plainValues.CompanyTitle,
        CompanyIE: plainValues.CompanyIE,
        supplierName: plainValues.supplierName,
        proposalNumber: plainValues.proposalNumber,
      },
      primeiraLinhaProduto: productRows[0]
        ? {
            sku: productRows[0].sku,
            fornecedor: productRows[0].fornecedor,
            description: String(productRows[0].description || "").slice(0, 80),
          }
        : null,
    });
  }

  /* ID da linha no banco de versões (SQLite/Postgres): pinnedAttachId vem de buscarControleProposta e é confiável.
     Não usar só window._versionListAttachElementId — listSaveDiagInitRun() zera essa global no início do fluxo. */
  var versionRowIdForGen = null;
  if (pinnedAttachId != null && Number.isFinite(pinnedAttachId) && pinnedAttachId > 0) {
    versionRowIdForGen = pinnedAttachId;
  } else if (typeof window._versionListAttachElementId !== "undefined" && window._versionListAttachElementId) {
    var _vr = Number(window._versionListAttachElementId);
    if (Number.isFinite(_vr) && _vr > 0) versionRowIdForGen = _vr;
  }

  generateProposalDocxFromTemplate({
    scenario,
    values: plainValues,
    productsTable,
    servicesTable,
    versioning,
    backendUrl,
    versionRowId: versionRowIdForGen,
    onSuccess,
    onError
  });
}

/* ============================================================
   logBx24Error (mantido - grande, mas útil)
   ============================================================ */
function logBx24Error(context, res, extra) {
  // Logs removidos - manter função vazia para compatibilidade
}
