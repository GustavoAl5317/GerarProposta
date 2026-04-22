// js/products.js
// Arquitetura unificada de carregamento de produtos:
//   1) crm.item.productrow.list → linhas do negócio (ID, PRODUCT_ID, QUANTITY, PRICE, CURRENCY_ID, productName)
//   2) crm.product.get → detalhes do cadastro para cada linha com PRODUCT_ID
//   3) buildItemFromCatalog → montagem: row (qtd,preço) + produto do catálogo
// Campos: PROPERTY_323, 321, 319, 317, 327 (fornecedor lista), 243, 181, 179, 175, 93

const DEFAULT_FACTOR = 1.3;
const MIN_FACTOR = 1.3;

const EB_RATE_ISENTO = 0.6;
const EB_RATE_NAO_ISENTO = 0.565;

/** Sobreposto por GET /api/panel/config (index.html define antes de carregar scripts). */
function getProductLogicConfig() {
  const c = window.PRODUCT_LOGIC_CONFIG;
  return c && typeof c === 'object' ? c : null;
}
function getDefaultFactor() {
  const c = getProductLogicConfig();
  const v = c && c.defaultFactor;
  return typeof v === 'number' && v > 0 && !Number.isNaN(v) ? v : DEFAULT_FACTOR;
}
function getMinFactor() {
  const c = getProductLogicConfig();
  const v = c && c.minFactor;
  return typeof v === 'number' && v > 0 && !Number.isNaN(v) ? v : MIN_FACTOR;
}
function getEbRateIsento() {
  const c = getProductLogicConfig();
  const v = c && c.ebRateIsento;
  return typeof v === 'number' && !Number.isNaN(v) && v >= 0 && v <= 1 ? v : EB_RATE_ISENTO;
}
function getEbRateNaoIsento() {
  const c = getProductLogicConfig();
  const v = c && c.ebRateNaoIsento;
  return typeof v === 'number' && !Number.isNaN(v) && v >= 0 && v <= 1 ? v : EB_RATE_NAO_ISENTO;
}

// =============================
// CONFIG
// =============================
window.EXCLUDE_SERVICES = (typeof window.EXCLUDE_SERVICES === 'boolean') ? window.EXCLUDE_SERVICES : true;

function logProductFieldsDebug(tag, payload) {
  if (!window.DEBUG_PRODUCT_FIELDS) return;
  try {
    console.log("[DEBUG_PRODUCT_FIELDS] " + tag, payload);
  } catch (e) {}
}
window.logProductFieldsDebug = logProductFieldsDebug;

function isBuscaProdutosLogEnabled() {
  try {
    if (window.DEBUG_PRODUCT_SEARCH === true) return true;
    if (window.DEBUG_PRODUCT_FIELDS === true) return true;
    if (window.DEBUG_PROD === true) return true;
    var q = (typeof location !== 'undefined' && location.search) ? location.search : '';
    if (q.indexOf('debugsearch=1') !== -1) return true;
    if (q.indexOf('debugprod=1') !== -1) return true;
    if (typeof localStorage !== 'undefined') {
      if (localStorage.getItem('debugsearch') === '1') return true;
      if (localStorage.getItem('debugprod') === '1') return true;
    }
  } catch (e) {}
  return false;
}

/** Log da busca / carga de produtos (negócio + filtro). Console: [BUSCA_PRODUTOS]. Painel verde: ?debugsearch=1 (mesmo fluxo que debugprod). */
function logBuscaProdutos(tag, payload) {
  if (!isBuscaProdutosLogEnabled()) return;
  var usePanel = false;
  try {
    var q = (typeof location !== 'undefined' && location.search) ? location.search : '';
    if (q.indexOf('debugsearch=1') !== -1 || q.indexOf('debugprod=1') !== -1) usePanel = true;
    if (typeof localStorage !== 'undefined' && (localStorage.getItem('debugsearch') === '1' || localStorage.getItem('debugprod') === '1')) {
      usePanel = true;
    }
    if (window.DEBUG_PROD === true) usePanel = true;
  } catch (e0) {}
  try {
    if (usePanel && typeof window.debugProdLog === 'function') {
      window.debugProdLog('[BUSCA_PRODUTOS] ' + tag, payload);
    } else {
      console.log('[BUSCA_PRODUTOS] ' + tag, payload);
    }
  } catch (e) {}
}
window.logBuscaProdutos = logBuscaProdutos;

/** Chaves do objeto Bitrix relevantes para diagnóstico (sem despejar o JSON inteiro). */
function collectProductRawKeyHints(obj, max) {
  if (!obj || typeof obj !== "object") return [];
  max = max || 80;
  var keys = Object.keys(obj);
  var hint = keys.filter(function (k) {
    return (
      /^PROPERTY_/i.test(k) ||
      /^property\d/i.test(k) ||
      /^UF_CRM_/i.test(k) ||
      /^(SKU|CODE|XML_ID|NAME|DESCRIPTION|DETAIL_TEXT|NCM|ORIGIN|COST|PRICE|detailText|previewText)$/i.test(k)
    );
  });
  if (hint.length > max) hint = hint.slice(0, max).concat(["…+" + (hint.length - max) + " keys"]);
  return hint;
}
window.collectProductRawKeyHints = collectProductRawKeyHints;

/**
 * Tabela rápida no console: estado atual de ALL_PRODUCTS (após carregar negócio).
 * Uso: window.logProductFieldsSnapshot()
 */
window.logProductFieldsSnapshot = function logProductFieldsSnapshot() {
  var S = window.AppState || {};
  var list = (Array.isArray(S.ALL_PRODUCTS) && S.ALL_PRODUCTS.length
    ? S.ALL_PRODUCTS
    : Array.isArray(window.ALL_PRODUCTS)
      ? window.ALL_PRODUCTS
      : []) || [];
  if (!list.length) {
    console.warn("[DEBUG_PRODUCT_FIELDS] ALL_PRODUCTS vazio — carregue o negócio primeiro.");
    return;
  }
  var rows = list.map(function (p) {
    return {
      ID: p.ID,
      PID: p.PRODUCT_ID,
      SKU: p.SKU || "",
      PN: (p.PARTNUMBER || "").toString().slice(0, 24),
      NAME: ((p.NAME || "") + "").slice(0, 36),
      DESC: ((p.DESCRIPTION || "") + "").slice(0, 24),
      NCM: p.NCM || "",
      ORIG: p.ORIGIN || "",
      FORN: ((p.FORNECEDOR_LABEL || "") + "").slice(0, 20),
      P319: p.PROPERTY_319 != null ? String(p.PROPERTY_319).slice(0, 16) : "",
      P175: p.PROPERTY_175 != null ? String(p.PROPERTY_175).slice(0, 12) : "",
    };
  });
  console.log("[DEBUG_PRODUCT_FIELDS] snapshot ALL_PRODUCTS (" + rows.length + " itens)");
  console.table(rows);
};

// Mapeamento de campos que EXISTEM no retorno do productrow.list (Bitrix retorna camelCase: price, productId, productName)
window.PRODUCTROW_FIELD_MAP = window.PRODUCTROW_FIELD_MAP || {
  DESCRIPTION: ['productName', 'DESCRIPTION', 'PRODUCT_NAME', 'NAME'],
  QUANTITY: ['quantity', 'QUANTITY', 'QTY', 'QUANTIDADE'],
  PRICE: ['price', 'priceAccount', 'priceBrutto', 'PRICE', 'priceNetto'],
  SKU: ['SKU', 'PRODUCT_XML_ID', 'UF_SKU', 'UF_CRM_SKU'],
  CODE: ['code', 'CODE', 'productCode', 'PRODUCT_CODE'],
  XML_ID: ['productXmlId', 'PRODUCT_XML_ID', 'xmlId', 'XML_ID'],
  PARTNUMBER: ['PARTNUMBER', 'PART_NUMBER', 'PN', 'UF_PARTNUMBER', 'UF_CRM_PARTNUMBER'],
  PARTNUMBER_TYPE: ['PARTNUMBER_TYPE', 'TIPO_PARTNUMBER', 'UF_PARTNUMBER_TYPE', 'UF_CRM_PARTNUMBER_TYPE'],
  NCM: ['NCM', 'UF_NCM', 'UF_CRM_NCM'],
  ORIGIN: ['ORIGIN', 'ORIGEM', 'UF_ORIGIN', 'UF_ORIGEM', 'UF_CRM_ORIGIN', 'UF_CRM_ORIGEM'],
  CURRENCY_ID: ['currencyId', 'CURRENCY_ID', 'CURRENCY', 'MOEDA'],
  FORNECEDOR: ['FORNECEDOR_LABEL', 'PROPERTY_327', 'FORNECEDOR', 'UF_CRM_FORNECEDOR']
};

/** Select unificado para crm.product.get / crm.product.list (PROPERTY_* do catálogo). */
function buildCrmProductListSelect() {
  var baseSelect = ['ID', 'NAME', 'CODE', 'PRICE', 'CURRENCY_ID', 'DESCRIPTION', 'DETAIL_TEXT', 'PREVIEW_TEXT', 'SKU', 'XML_ID',
    'PROPERTY_319', 'PROPERTY_321', 'PROPERTY_175', 'PROPERTY_323', 'PROPERTY_327',
    'PROPERTY_179', 'PROPERTY_181', 'PROPERTY_317', 'PROPERTY_243', 'PROPERTY_93'];
  var cfSel = window.PRODUCT_CUSTOM_FIELDS || {};
  Object.keys(cfSel).forEach(function (ck) {
    var fk = cfSel[ck];
    if (typeof fk !== 'string' || !fk.length || baseSelect.indexOf(fk) !== -1) return;
    if (fk.indexOf('PROPERTY_') === 0 || fk.indexOf('UF_') === 0) baseSelect.push(fk);
  });
  return baseSelect;
}
window.buildCrmProductListSelect = buildCrmProductListSelect;

// =============================
// IDs DAS PROPRIEDADES DO CADASTRO BITRIX (conforme tela)
// =============================
// PROPERTY_323=Origem, 321=Tipo Part Number, 319=SKU, 317=CFOP, 327=Fornecedor (lista)
// 243=Margem, 181=Valor Venda, 179=Valor Custo, 175=NCM, 93=Mais fotos
// NÃO EXISTE campo "Part Number" na tela - apenas "Tipo de Part Number"
window.BITRIX_PRODUCT_PROP_IDS = {
  ORIGIN: 323,
  PARTNUMBER_TYPE: 321,
  SKU: 319,
  CFOP: 317,
  FORNECEDOR: 327,
  MARGIN: 243,
  SALE: 181,
  COST: 179,
  NCM: 175,
  MORE_PHOTOS: 93
};
window.CRM_PROP_IDS = window.CRM_PROP_IDS || { ...window.BITRIX_PRODUCT_PROP_IDS };
window.CATALOG_PROP_IDS = window.CATALOG_PROP_IDS || { ...window.BITRIX_PRODUCT_PROP_IDS };

// =============================
// HELPERS
// =============================
function unwrapBitrixValue(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.value != null && String(v.value).trim() !== '') return String(v.value).trim();
    if (v.VALUE != null && String(v.VALUE).trim() !== '') return String(v.VALUE).trim();
  }
  return String(v).trim();
}
window.unwrapBitrixValue = unwrapBitrixValue;

function stripHtml(s) {
  const base = (typeof window.normalizeTextValue === 'function')
    ? window.normalizeTextValue(s)
    : String(s || '');
  return String(base || '').replace(/<[^>]*>/g, '').trim();
}

function unwrapBxValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  var unwrap = typeof window.unwrapBitrixValue === 'function' ? window.unwrapBitrixValue : function(x){ if (x && typeof x === 'object' && (x.value != null || x.VALUE != null)) return String(x.value ?? x.VALUE ?? '').trim(); return x != null ? String(x) : ''; };
  if (Array.isArray(v) && v.length > 0) {
    var first = v[0];
    var res = unwrap(first);
    if (res) return res;
    if (first && typeof first === 'object') {
      if (first.value != null) return String(first.value).trim();
      if (first.VALUE != null) return String(first.VALUE).trim();
      if (first.valueId != null) return String(first.valueId);
      if (first.NAME != null) return String(first.NAME);
    }
    return String(first ?? '');
  }
  if (typeof v === 'object') {
    var res = unwrap(v);
    if (res) return res;
    if (v.value != null) return String(v.value).trim();
    if (v.VALUE != null) return String(v.VALUE).trim();
    if (v.valueId != null) return String(v.valueId);
    if (v.NAME != null) return String(v.NAME);
    if (v.name != null) return String(v.name);
  }
  return String(v || '');
}
window.unwrapBxValue = unwrapBxValue;

/** Evita DESCRIPTION/DETAIL “lixo” do Bitrix (ex.: valor literal "text", placeholders). */
function isPlaceholderProductDescription(s) {
  var t = String(s || '').trim();
  if (!t) return true;
  if (t.length >= 24) return false;
  var low = t.toLowerCase();
  var badExact = {
    text: 1, html: 1, body: 1, test: 1, none: 1, null: 1, undefined: 1,
    'n/a': 1, na: 1, tbd: 1, todo: 1, '-': 1, '--': 1, '.': 1,
    description: 1, detalhe: 1, conteudo: 1, conteúdo: 1,
  };
   if (badExact[low]) return true;
  if (/^lorem(\s+ipsum)?/i.test(low)) return true;
  return false;
}
window.isPlaceholderProductDescription = isPlaceholderProductDescription;

/** True se o texto for igual ao part number ou SKU do item (não usar como descrição comercial). */
function descriptionEqualsPartOrSku(text, raw) {
  if (text == null || text === '' || !raw || typeof raw !== 'object') return false;
  var u =
    typeof window.unwrapBxValue === 'function'
      ? window.unwrapBxValue
      : function (v) {
          if (v != null && typeof v === 'object' && (v.value != null || v.VALUE != null)) {
            return String(v.value != null ? v.value : v.VALUE).trim();
          }
          return v != null ? String(v).trim() : '';
        };
  var p = raw.product && typeof raw.product === 'object' ? raw.product : raw;
  var xl = String(stripHtml(String(text || '')).trim()).toLowerCase();
  if (!xl) return false;
  var pn = String(u(p.PARTNUMBER) || u(raw.PARTNUMBER) || '').trim().toLowerCase();
  var sk = String(u(p.SKU) || u(p.PROPERTY_319) || u(raw.SKU) || u(raw.PROPERTY_319) || '').trim().toLowerCase();
  if (pn && xl === pn) return true;
  if (sk && xl === sk) return true;
  return false;
}
window.descriptionEqualsPartOrSku = descriptionEqualsPartOrSku;

/**
 * Remove descrição exibida quando for só duplicata de part number / SKU / nome (etapa produtos / revisão).
 */
function stripDescriptionIfSameAsRefStrings(desc, refs) {
  var d = stripHtml(String(desc || '')).trim();
  if (!d) return '';
  var dl = d.toLowerCase();
  var list = refs || [];
  for (var i = 0; i < list.length; i++) {
    var r = String(list[i] || '').trim();
    if (r && dl === r.toLowerCase()) return '';
  }
  return d;
}
window.stripDescriptionIfSameAsRefStrings = stripDescriptionIfSameAsRefStrings;

/**
 * Descrição comercial unificada.
 * - crm.product.get traz DESCRIPTION (editável no CRM); costuma ser o campo desejado na proposta.
 * - catalog.product.* reforça detailText / DETAIL_TEXT (texto longo do catálogo comercial).
 * Ordem: DESCRIPTION (CRM) → detailText/DETAIL_TEXT → previewText.
 */
function mergeProductDescriptionFromBitrix(raw) {
  if (!raw || typeof raw !== 'object') return '';
  var u = typeof window.unwrapBxValue === 'function' ? window.unwrapBxValue : function (v) {
    if (v != null && typeof v === 'object' && (v.value != null || v.VALUE != null)) {
      return String(v.value != null ? v.value : v.VALUE).trim();
    }
    return v != null ? String(v).trim() : '';
  };
  var p = raw.product && typeof raw.product === 'object' ? raw.product : raw;
  // 1) crm.product.* — DESCRIPTION
  var shortD = String(u(p.DESCRIPTION) || u(raw.DESCRIPTION) || '').trim();
  var shortDClean = stripHtml(String(shortD || '').trim());
  if (shortDClean && !isPlaceholderProductDescription(shortDClean) && !descriptionEqualsPartOrSku(shortDClean, raw)) {
    return shortDClean;
  }

  // 2) Catálogo — detailText / DETAIL_TEXT (não exige checagem PN/SKU; texto longo)
  var detail = String(
    u(p.detailText) ||
      u(p.DETAIL_TEXT) ||
      u(p.detail_text) ||
      u(raw.detailText) ||
      u(raw.DETAIL_TEXT) ||
      u(raw.detail_text) ||
      ''
  ).trim();
  if (!detail && raw.detail && typeof raw.detail === 'object') {
    detail = String(
      u(raw.detail.detailText) || u(raw.detail.text) || u(raw.detail.DETAIL_TEXT) || ''
    ).trim();
  }
  var detailClean = stripHtml(String(detail || '').trim());
  if (detailClean && !isPlaceholderProductDescription(detailClean)) return detailClean;

  // 3) Prévia + última tentativa em DESCRIPTION (ex.: rejeitada só por igual a PN/SKU)
  var prev = String(
    u(p.previewText) ||
      u(p.PREVIEW_TEXT) ||
      u(raw.previewText) ||
      u(raw.PREVIEW_TEXT) ||
      ''
  ).trim();
  var parts = [shortD, prev];
  for (var i = 0; i < parts.length; i++) {
    var x = stripHtml(String(parts[i] || '').trim());
    if (x && !isPlaceholderProductDescription(x) && !descriptionEqualsPartOrSku(x, raw)) return x;
  }
  return '';
}
window.mergeProductDescriptionFromBitrix = mergeProductDescriptionFromBitrix;

/**
 * Mescla campos conhecidos + varre o objeto do Bitrix por chaves de descrição (detailText em formatos variados).
 */
function extractProductDescriptionDeep(raw) {
  var base = mergeProductDescriptionFromBitrix(raw);
  if (base && String(base).trim().length > 2) return base;
  if (!raw || typeof raw !== 'object') return '';
  var candidates = [];
  function addFromObj(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return;
    for (var k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      var lk = String(k).toLowerCase();
      if (!/(detail|preview|description|text$|body|content|comment|observ|anuncio|complemento)/.test(lk)) continue;
      if (/(picture|image|typeid|pricetype|vat|measure|sort|id$|rate$|sum$|code$)/.test(lk)) continue;
      if (/(^|_)(type|kind|mode|format|status|state)(\b|_|$)/.test(lk)) continue;
      var v = o[k];
      var s = '';
      if (typeof v === 'string') s = stripHtml(v).trim();
      else if (v != null && typeof window.unwrapBxValue === 'function') {
        s = stripHtml(String(window.unwrapBxValue(v) || '')).trim();
      }
      if (s.length > 2 && !isPlaceholderProductDescription(s)) candidates.push(s);
    }
  }
  addFromObj(raw);
  if (raw.product && typeof raw.product === 'object') addFromObj(raw.product);
  if (raw.fields && typeof raw.fields === 'object') addFromObj(raw.fields);
  if (!candidates.length) return '';
  candidates.sort(function (a, b) {
    return b.length - a.length;
  });
  for (var ci = 0; ci < candidates.length; ci++) {
    if (!descriptionEqualsPartOrSku(candidates[ci], raw)) return candidates[ci];
  }
  return '';
}
window.extractProductDescriptionDeep = extractProductDescriptionDeep;

/**
 * @param {boolean} [fromCatalog] - true: só preenche se DESCRIPTION vazia (não troca por DETAIL longo do catálogo).
 *   false/omitido: valor vindo de crm.product.get pode definir ou atualizar a descrição.
 */
function mergeDescriptionIntoEntry(entry, newDesc, fromCatalog) {
  if (!entry || !newDesc || !String(newDesc).trim()) return false;
  var d = String(newDesc).trim();
  var cur = String(entry.DESCRIPTION || '').trim();
  if (fromCatalog) {
    if (!cur) {
      entry.DESCRIPTION = d;
      return true;
    }
    return false;
  }
  if (d !== cur) {
    entry.DESCRIPTION = d;
    return true;
  }
  return false;
}

/**
 * Enriquece itens já montados (PRODUCT_ID) com catalog.product.get — único lugar confiável para detailText.
 */
function enrichItemsWithCatalogDescriptions(items, onDone) {
  if (!items || !items.length) {
    if (onDone) onDone();
    return;
  }
  var ids = [];
  var seen = {};
  items.forEach(function (it) {
    var pid = Number(it && it.PRODUCT_ID);
    if (pid && !seen[pid]) {
      seen[pid] = true;
      ids.push(pid);
    }
  });
  if (!ids.length) {
    if (onDone) onDone();
    return;
  }
  var CHUNK = 45;
  var pos = 0;
  function runChunk() {
    if (pos >= ids.length) {
      if (onDone) onDone();
      return;
    }
    var chunk = ids.slice(pos, pos + CHUNK);
    pos += CHUNK;
    var cmds = {};
    chunk.forEach(function (pid, i) {
      cmds['enrIt' + i] = ['catalog.product.get', { id: pid }];
    });
    BX24.callBatch(cmds, function (batch) {
      var needCrm = [];
      chunk.forEach(function (pid, i) {
        var pk = Number(pid);
        var r = batch['enrIt' + i];
        var err = r && r.error && (typeof r.error === 'function' ? r.error() : r.error);
        if (r && !err) {
          var d = typeof r.data === 'function' ? r.data() : r.data;
          var rawCat = d && d.result !== undefined ? d.result : d;
          var inner = rawCat && typeof rawCat === 'object' && rawCat.product ? rawCat.product : rawCat;
          var desc = extractProductDescriptionDeep(inner || rawCat || {});
          var dtxt = '';

          if (inner && typeof inner === 'object') {
            dtxt = String(
              stripHtml(
                String(
                  (typeof window.unwrapBxValue === 'function'
                    ? window.unwrapBxValue(inner.detailText || inner.DETAIL_TEXT || inner.detail_text || '')
                    : inner.detailText || inner.DETAIL_TEXT || inner.detail_text || '') || ''
                ).trim()
              )
            ).trim();
          }

          console.log('catalog.product.get PRODUCT_ID:', pk);
          console.log('catalog desc:', desc);
          console.log('catalog dtxt:', dtxt);

          items.forEach(function (it) {
            if (Number(it.PRODUCT_ID) !== pk) return;
            mergeDescriptionIntoEntry(it, desc, true);
            if (dtxt) {
              it.detailText = dtxt;
              it.DETAIL_TEXT = dtxt;
              if (!String(it.DESCRIPTION || '').trim()) it.DESCRIPTION = dtxt;
            }
          });
        } else {
          console.log('catalog erro PRODUCT_ID:', pk, err);
          if (typeof logBuscaProdutos === 'function') {
            logBuscaProdutos('catalog.product.get (descrição) erro', {
              PRODUCT_ID: pk,
              err: err ? String(err()) : 'sem resposta',
            });
          }
          if (needCrm.indexOf(pk) === -1) needCrm.push(pk);
        }

        var anyItem = items.filter(function (it) {
          return Number(it.PRODUCT_ID) === pk;
        })[0];

        console.log('item após catálogo:', anyItem);

        if (anyItem && !String(anyItem.DESCRIPTION || '').trim() && needCrm.indexOf(pk) === -1) {
          needCrm.push(pk);
        }
      });

      console.log('needCrm antes do fallback:', needCrm);
      console.log('items antes do fallback CRM:', items.map(function (it) {
        return {
          PRODUCT_ID: it.PRODUCT_ID,
          NAME: it.NAME,
          DESCRIPTION: it.DESCRIPTION,
          DETAIL_TEXT: it.DETAIL_TEXT,
          detailText: it.detailText
        };
      }));

      if (!needCrm.length) {
        runChunk();
        return;
      }
      var ccmds = {};
      needCrm.forEach(function (id, j) {
        ccmds['crmDesc' + j] = ['crm.product.get', { id: id }];
      });

      BX24.callBatch(ccmds, function (cbatch) {
        needCrm.forEach(function (id, j) {
          var cr = cbatch['crmDesc' + j];
          var cerr = cr && cr.error && (typeof cr.error === 'function' ? cr.error() : cr.error);
          if (!cr || cerr) return;

          var pr = typeof cr.data === 'function' ? cr.data() : cr.data;
          var rawCrm = pr && pr.result !== undefined ? pr.result : pr;

          console.log('crm.product.get bruto:', pr);
          console.log('crm.product.get rawCrm:', rawCrm);
          console.log('crm.product.get DESCRIPTION:', rawCrm && rawCrm.DESCRIPTION);

          var d2 = extractProductDescriptionDeep(rawCrm || {});
          console.log('descrição extraída:', d2);

          items.forEach(function (it) {
            if (Number(it.PRODUCT_ID) !== Number(id)) return;
            mergeDescriptionIntoEntry(it, d2, false);
          });
        });
        runChunk();
      });
    });
  }
  runChunk();
}
window.enrichItemsWithCatalogDescriptions = enrichItemsWithCatalogDescriptions;

/** Normaliza valor vindo do Bitrix (objeto {valueId,value}, {VALUE}, array, etc.) */
function normalizeBxPropValue(raw) {
  return stripHtml(unwrapBxValue(raw)).trim();
}

function normalizeNumber(v) {
  if (v === null || v === undefined) return 0;
  let s = String(v).trim();
  if (!s) return 0;
  s = s.replace(/[^\d.,-]/g, '');

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let decSep = null;

  if (lastComma > -1 && lastDot > -1) decSep = lastComma > lastDot ? ',' : '.';
  else if (lastComma > -1) decSep = ',';
  else if (lastDot > -1) decSep = '.';

  if (decSep) {
    const thouSep = decSep === ',' ? '.' : ',';
    s = s.replace(new RegExp('\\' + thouSep, 'g'), '');
    if (decSep === ',') s = s.replace(/,/g, '.');
  }

  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
}

function formatByCurrency(value, currencyId) {
  const num = Number(value);
  const curr = (currencyId || 'BRL').toUpperCase();
  if (isNaN(num)) return curr === 'USD' ? '0.00' : '0,00';

  if (curr === 'USD') {
    return num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  return num.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function escapeHtml(str) {
  const s = String(str ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function pickFirst(obj, keys) {
  for (const k of keys || []) {
    if (!k) continue;
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return '';
}

/**
 * Coluna "Part number" no passo 3 / revisão: usa somente NAME (não PARTNUMBER nem CODE).
 */
function getDisplayPartNumberForRow(prod, sel) {
  var p = prod || {};
  var s = sel;
  if (s) {
    var n = stripHtml(String(s.NAME || '')).trim();
    if (n) return n;
  }
  return stripHtml(String(p.NAME || '')).trim();
}
window.getDisplayPartNumberForRow = getDisplayPartNumberForRow;

/**
 * Variações Bitrix: CODE/xmlId do filho costuma ser "CODIGO_PAI_1", "CODIGO_PAI_2".
 * Usa o código do pai quando o do filho é claramente o mesmo + sufixo _[1-999].
 */
function preferBasePartCodeFromParent(childCode, parentCode) {
  var c = String(childCode || '').trim();
  var par = String(parentCode || '').trim();
  if (!c || !par || c === par) return c || par;
  var esc = par.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp('^' + esc + '_([1-9]\\d{0,2})$').test(c)) return par;
  return c;
}

/**
 * Remove sufixo de variação Bitrix no final: _1, _01, _999 (até 3 dígitos).
 * Não remove _2024 etc. Sempre ativo quando STRIP_BITRIX_PART_VARIANT_SUFFIX !== false.
 * `product` é ignorado (compatível com chamadas antigas).
 */
function stripTrailingBitrixPartSuffix(str, product) {
  if (window.STRIP_BITRIX_PART_VARIANT_SUFFIX === false) return String(str || '').trim();
  var pn = String(str || '').trim();
  if (!pn) return pn;
  return pn.replace(/_\d{1,3}$/i, '') || pn;
}
function stripBitrixVariantSuffixIfChildProduct(product, partNumberStr) {
  return stripTrailingBitrixPartSuffix(partNumberStr, product);
}
window.preferBasePartCodeFromParent = preferBasePartCodeFromParent;
window.stripTrailingBitrixPartSuffix = stripTrailingBitrixPartSuffix;
window.stripBitrixVariantSuffixIfChildProduct = stripBitrixVariantSuffixIfChildProduct;

// -----------------------------
// FLAGS / CLIENT OPTIONS
// -----------------------------
function isClientIsentoICMS() {
  return !!(typeof window.CLIENT_OPTIONS === 'object' && window.CLIENT_OPTIONS && window.CLIENT_OPTIONS.isentoICMS);
}
function getEbRateByClient() {
  return isClientIsentoICMS() ? getEbRateIsento() : getEbRateNaoIsento();
}

// -----------------------------
// TYPE MAPPING (Tipo de Part Number - PROPERTY_321)
// -----------------------------
// PROPERTY_321 é a FONTE PRINCIPAL para definir: Hardware, Licença, Software, Serviço Interatell, Serviço de terceiros
// 1) valueId numérico → PARTNUMBER_TYPE_ENUM em config.js
// 2) texto do enum → matching por palavra-chave
function mapPartnumberTypeToItemType(raw) {
  if (!raw) return null;

  const v = String(raw).trim();
  if (!v) return null;

  // 1) valueId numérico do Bitrix (PROPERTY_321 retorna objeto {valueId, value} ou só o ID)
  const numId = Number(v);
  if (!isNaN(numId) && window.PARTNUMBER_TYPE_ENUM && window.PARTNUMBER_TYPE_ENUM[numId]) {
    return window.PARTNUMBER_TYPE_ENUM[numId];
  }

  // 2) Código direto (ex: PROPERTY_321 retorna "SRV", "HW", "SW", "LC", "ST")
  const vUp = v.toUpperCase();
  if (vUp === 'HW') return 'HW';
  if (vUp === 'SW') return 'SW';
  if (vUp === 'LC') return 'LC';
  if (vUp === 'SRV') return 'SRV';
  if (vUp === 'ST') return 'ST';

  // 3) texto do enum (PT/EN) - nomes exibidos no Bitrix "Tipo de Part Number"
  const s = v.toLowerCase();

  // Serviço Interatell → SRV (único que vai para aba de Serviços)
  if ((s.includes('serv') && s.includes('interatell')) || s.includes('serviço interatell')) return 'SRV';

  // Serviço de terceiros → ST (produto com código ST)
  if (s.includes('terceir') || s.includes('terceiro') || (s.includes('serv') && s.includes('terceir'))) return 'ST';

  // Hardware → HW
  if (s.includes('hardware') || s.includes('hard')) return 'HW';

  // Licença → LC
  if (s.includes('licen') || s.includes('licença')) return 'LC';

  // Software → SW
  if (s.includes('software') || s.includes('soft')) return 'SW';

  // Qualquer outro "serviço" genérico → ST
  if (s.includes('serv')) return 'ST';

  return null;
}

function inferItemTypeFromProduct(p) {
  // 0) ITEM_TYPE explícito (ex: vindo de carregamento de versão/proposta)
  if (p && p.ITEM_TYPE) {
    const it = String(p.ITEM_TYPE).toUpperCase().trim();
    if (it === 'SRV' || it === 'HW' || it === 'SW' || it === 'LC' || it === 'ST') return it;
  }

  // 1) PROPERTY_321 (Tipo de Part Number) é a FONTE PRINCIPAL - define HW/LC/SW/SRV/ST
  var rawType = stripHtml(unwrapBxValue(p && (p.PARTNUMBER_TYPE || p.PROPERTY_321))).trim();
  if (!rawType && window.PRODUCT_CUSTOM_FIELDS && window.PRODUCT_CUSTOM_FIELDS.PARTNUMBER_TYPE) {
    var propField = window.PRODUCT_CUSTOM_FIELDS.PARTNUMBER_TYPE;
    rawType = stripHtml(unwrapBxValue(p && p[propField])).trim();
  }
  var mapped = mapPartnumberTypeToItemType(rawType);
  if (mapped) return mapped;

  // 2) Heurística extra quando PROPERTY_321 vem vazio:
  //    tentar inferir pelo próprio código (PARTNUMBER) e pela descrição/nome
  const pn = stripHtml(unwrapBxValue(p && p.PARTNUMBER)).trim().toLowerCase();
  const nameOrDesc = stripHtml(
    unwrapBxValue(
      p && (p.NAME || p.DESCRIPTION || p.productName || '')
    )
  ).trim().toLowerCase();

  const text = (pn + ' ' + nameOrDesc).trim();

  if (!text) return '—';

  // Serviço Interatell: códigos SRV00001, SRV00002... (padrão Interatell) ou textos com "interatell"
  if (pn.startsWith('srv')) return 'SRV';
  if (text.includes('servi') && text.includes('interatell')) return 'SRV';

  // Serviços de terceiros: textos de serviço sem "interatell"
  if (text.includes('servi') || text.includes(' service')) return 'ST';

  // Heurísticas secundárias para HW / SW / Licença quando o texto ajuda
  if (text.includes('hardware') || text.includes(' hard')) return 'HW';
  if (text.includes('software') || text.includes(' soft')) return 'SW';
  if (text.includes('licen') || text.includes(' lic ')) return 'LC';

  // Fallback: códigos de produto (ex: CS-BRDP55-K9, HW-xxx) → HW; sem match → HW como padrão
  if (pn && /^[A-Z0-9]{2,}[-_]/i.test(pn)) return 'HW';
  return 'HW';
}

function getItemTypeLabel(itemType) {
  const code = String(itemType || '').toUpperCase();
  if (code === 'HW') return 'Hardware';
  if (code === 'LC') return 'Licença';
  if (code === 'SW') return 'Software';
  if (code === 'ST') return 'Serviço de terceiros';
  if (code === 'SRV') return 'Serviço';
  return itemType || '—';
}

window.getItemTypeLabel = window.getItemTypeLabel || getItemTypeLabel;
window.mapPartnumberTypeToItemType = window.mapPartnumberTypeToItemType || mapPartnumberTypeToItemType;

// =============================
// DEAL CONTEXT
// =============================
function getPlacementOptions() {
  try {
    const info = BX24.placement && BX24.placement.info && BX24.placement.info();
    return (info && info.options) ? info.options : {};
  } catch (e) {
    return {};
  }
}

function getCurrentDealId() {
  if (window.DEAL_ID) return String(window.DEAL_ID);
  if (window.SELECTED_DEAL_ID) return String(window.SELECTED_DEAL_ID);

  const S = window.AppState || {};
  if (S.DEAL_ID) return String(S.DEAL_ID);

  const el = document.getElementById('deal-id');
  if (el) {
    const m = String(el.textContent || '').match(/\d+/);
    if (m) return m[0];
  }

  const opt = getPlacementOptions();
  return String(opt.ID || opt.id || opt.dealId || opt.DEAL_ID || opt.entityId || opt.ENTITY_ID || '');
}

// =============================
// HELPERS DE PROPRIEDADES BITRIX
// =============================

/**
 * Extrai valor de campo PROPERTY_* do Bitrix.
 * Formato confirmado: {valueId: 174391, value: "215"} — objeto simples
 * Também suporta: array [{...}], string direta, número.
 */
function extractPropVal(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
  if (Array.isArray(v)) {
    if (!v.length) return '';
    var first = v[0];
    if (first && typeof first === 'object') {
      return String(first.value ?? first.VALUE ?? first.ENUM_ID ?? first.valueId ?? first.ID ?? '').trim();
    }
    return String(first || '').trim();
  }
  if (typeof v === 'object') {
    return String(v.value ?? v.VALUE ?? v.ENUM_ID ?? v.valueId ?? v.ID ?? '').trim();
  }
  return String(v).trim();
}
window.extractPropVal = extractPropVal;

/**
 * Lista/catalogo Bitrix: extrai texto legível (nome do fornecedor etc.) do objeto { valueId, value, ... }.
 */
function extractCatalogListDisplay(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
    return String(v).trim();
  }
  if (Array.isArray(v)) {
    if (!v.length) return '';
    return extractCatalogListDisplay(v[0]);
  }
  if (typeof v === 'object') {
    var o = v;
    var named =
      o.VALUE_NAME ?? o.valueName ??
      o.NAME ?? o.name ??
      o.DISPLAY_VALUE ?? o.displayValue ??
      o.TITLE ?? o.title ?? '';
    if (named !== '' && named != null) return String(named).trim();
    var val = o.VALUE ?? o.value;
    var vid = o.valueId ?? o.VALUE_ID ?? o.id ?? o.ID ?? o.ENUM_ID ?? '';
    if (val !== '' && val != null) {
      var vs = String(val).trim();
      // Bitrix às vezes coloca o mesmo ID numérico em value e valueId — texto humano não veio.
      if (/^\d+$/.test(vs) && String(vid).replace(/\s/g, '') === vs) {
        return vs;
      }
      if (!/^\d+$/.test(vs)) return vs;
      return vs;
    }
    if (vid !== '' && vid != null) return String(vid).trim();
    return '';
  }
  return String(v).trim();
}
window.extractCatalogListDisplay = extractCatalogListDisplay;

var _fornecedorCatalogEnumRequested = false;
var _fornecedorCatalogEnumSettled = false;
var _fornecedorCatalogWaiters = [];
/** true quando list/get do catálogo falham por permissão (401, ACCESS_DENIED, escopo). Evita novos POST e spam na rede. */
var _catalogEnumRestDisabled = false;
var _catalogEnumRestWarned = false;

function extractBxErrorInfo(res) {
  if (!res || typeof res.error !== "function") return "";
  var e = res.error();
  if (e == null || e === false) return "";
  if (typeof e === "string") return e;
  if (typeof e === "object") {
    return String(
      e.error_description || e.error || e.EX || e.ex || e.message || ""
    ).trim() || "";
  }
  return String(e);
}

function isCatalogPermissionError(res) {
  var e = res && typeof res.error === "function" ? res.error() : null;
  var code = "";
  if (e && typeof e === "object" && e.error != null) {
    code = String(e.error).toUpperCase();
  }
  var info = extractBxErrorInfo(res).toLowerCase();
  if (
    code === "ACCESS_DENIED" ||
    code === "INSUFFICIENT_SCOPE" ||
    code === "WRONG_AUTH" ||
    code === "INVALID_TOKEN"
  ) {
    return true;
  }
  if (
    info.indexOf("401") >= 0 ||
    info.indexOf("unauthorized") >= 0 ||
    info.indexOf("insufficient_scope") >= 0 ||
    info.indexOf("access denied") >= 0 ||
    info.indexOf("permission") >= 0
  ) {
    return true;
  }
  return false;
}

function catalogEnumMarkForbiddenOnce(reason) {
  _catalogEnumRestDisabled = true;
  window.CATALOG_ENUM_REST_DISABLED = true;
  if (_catalogEnumRestWarned) return;
  _catalogEnumRestWarned = true;
  console.warn(
    "[Fornecedor] API REST do catálogo recusada (401 / sem permissão). " +
      "No Bitrix: Aplicações → a sua app local → Permissões → inclua Catálogo (loja online) / catalog. " +
      "Alternativa: mapeie IDs em window.FORNECEDOR_ENUM no config.js. " +
      (reason ? "Detalhe: " + reason : "")
  );
}

function notifyFornecedorCatalogWaiters() {
  var w = _fornecedorCatalogWaiters;
  _fornecedorCatalogWaiters = [];
  w.forEach(function (fn) {
    try {
      if (typeof fn === 'function') fn();
    } catch (e) {}
  });
}

/**
 * Preenche window.FORNECEDOR_ENUM com catalog.productPropertyEnum.list (escopo catalog).
 * Se o app não tiver permissão, continua valendo só o mapa manual em config.js.
 * @param {function=} onReady chamado após a listagem terminar (sucesso, erro ou sem dados).
 */
function fetchFornecedorCatalogEnumIfNeeded(onReady) {
  if (typeof onReady === 'function') _fornecedorCatalogWaiters.push(onReady);
  if (_catalogEnumRestDisabled) {
    if (!_fornecedorCatalogEnumSettled) {
      _fornecedorCatalogEnumSettled = true;
    }
    notifyFornecedorCatalogWaiters();
    return;
  }
  if (_fornecedorCatalogEnumSettled) {
    notifyFornecedorCatalogWaiters();
    return;
  }
  if (_fornecedorCatalogEnumRequested) return;
  if (typeof BX24 === 'undefined' || !BX24.callMethod) {
    _fornecedorCatalogEnumRequested = true;
    _fornecedorCatalogEnumSettled = true;
    notifyFornecedorCatalogWaiters();
    return;
  }
  _fornecedorCatalogEnumRequested = true;

  var propId = window.FORNECEDOR_CATALOG_PROPERTY_ID;
  if (propId == null || propId === '') {
    propId = (window.BITRIX_PRODUCT_PROP_IDS && window.BITRIX_PRODUCT_PROP_IDS.FORNECEDOR) || 327;
  }
  propId = Number(propId);
  if (!propId || propId <= 0) {
    _fornecedorCatalogEnumSettled = true;
    notifyFornecedorCatalogWaiters();
    return;
  }

  var before = Object.keys(window.FORNECEDOR_ENUM || {}).length;

  BX24.callMethod(
    'catalog.productPropertyEnum.list',
    {
      select: ['id', 'propertyId', 'value'],
      filter: { propertyId: propId },
      order: { id: 'ASC' }
    },
    function (res) {
      var failed = res && typeof res.error === 'function' && res.error();
      if (failed && isCatalogPermissionError(res)) {
        catalogEnumMarkForbiddenOnce(extractBxErrorInfo(res));
      }
      if (!failed) {
        var data = res && typeof res.data === 'function' ? res.data() : null;
        var rows =
          (data && data.productPropertyEnums) ||
          (data && data.result && data.result.productPropertyEnums) ||
          [];
        if (Array.isArray(rows) && rows.length) {
          window.FORNECEDOR_ENUM = window.FORNECEDOR_ENUM || {};
          rows.forEach(function (r) {
            if (!r || r.id == null || r.value == null) return;
            var label = String(r.value).trim();
            if (!label) return;
            window.FORNECEDOR_ENUM[r.id] = label;
            window.FORNECEDOR_ENUM[String(r.id)] = label;
          });
        }
      }

      _fornecedorCatalogEnumSettled = true;
      notifyFornecedorCatalogWaiters();

      var after = Object.keys(window.FORNECEDOR_ENUM || {}).length;
      if (after > before && typeof window.renderStep3Products === 'function') {
        window.renderStep3Products();
      }
    }
  );
}
window.fetchFornecedorCatalogEnumIfNeeded = fetchFornecedorCatalogEnumIfNeeded;

/** Extrai possível ID numérico do enum de fornecedor (catálogo) a partir do item. */
function fornecedorCatalogEnumIdFromRaw(raw) {
  if (raw == null || raw === '') return '';
  var disp =
    extractCatalogListDisplay(raw) ||
    (typeof window.unwrapBxValue === 'function' ? String(window.unwrapBxValue(raw) || '').trim() : '');
  var s = String(disp || '').trim();
  if (/^\d+$/.test(s) && resolveFornecedorLabel(s) === s) return s;
  return '';
}

/** IDs de item da lista (catalog.productPropertyEnum.id) ainda sem texto em FORNECEDOR_ENUM. */
function collectUnresolvedFornecedorEnumIds(items) {
  var out = {};
  (items || []).forEach(function (it) {
    if (!it) return;
    [it.FORNECEDOR_LABEL, it.PROPERTY_327].forEach(function (fld) {
      if (fld == null || fld === '') return;
      var s = fornecedorCatalogEnumIdFromRaw(fld);
      if (!s) return;
      var n = Number(s);
      if (n > 0) out[n] = true;
    });
  });
  return Object.keys(out).map(Number);
}

/**
 * Para cada id de valor da lista (não confundir com propertyId), catalog.productPropertyEnum.get devolve { value: "Nome" }.
 * Funciona mesmo quando productPropertyEnum.list por propertyId retorna vazio (ID de propriedade diferente no catálogo).
 */
function fetchFornecedorEnumByValueIds(ids, callback) {
  ids = (ids || []).filter(function (x) {
    var n = Number(x);
    return n > 0;
  });
  var uniq = [];
  var seen = {};
  ids.forEach(function (n) {
    if (seen[n]) return;
    seen[n] = 1;
    uniq.push(n);
  });
  if (!uniq.length) {
    if (callback) callback();
    return;
  }
  if (typeof BX24 === 'undefined' || !BX24.callMethod) {
    if (callback) callback();
    return;
  }
  if (_catalogEnumRestDisabled) {
    if (callback) callback();
    return;
  }

  window.FORNECEDOR_ENUM = window.FORNECEDOR_ENUM || {};
  var i = 0;
  function finishChain() {
    if (callback) callback();
  }
  function next() {
    if (_catalogEnumRestDisabled) return finishChain();
    if (i >= uniq.length) return finishChain();
    var id = uniq[i++];
    if (window.FORNECEDOR_ENUM[id] && String(window.FORNECEDOR_ENUM[id]).trim() !== String(id)) {
      next();
      return;
    }
    BX24.callMethod('catalog.productPropertyEnum.get', { id: id }, function (res) {
      if (res && typeof res.error === 'function' && res.error()) {
        if (isCatalogPermissionError(res)) {
          catalogEnumMarkForbiddenOnce(extractBxErrorInfo(res));
          return finishChain();
        }
        next();
        return;
      }
      var data = res && typeof res.data === 'function' ? res.data() : null;
      var row =
        (data && data.productPropertyEnum) ||
        (data && data.result && data.result.productPropertyEnum) ||
        null;
      if (row && row.value != null) {
        var lab = String(row.value).trim();
        if (lab) {
          window.FORNECEDOR_ENUM[row.id != null ? row.id : id] = lab;
          window.FORNECEDOR_ENUM[String(row.id != null ? row.id : id)] = lab;
          window.FORNECEDOR_ENUM[id] = lab;
          window.FORNECEDOR_ENUM[String(id)] = lab;
        }
      }
      next();
    });
  }
  next();
}
window.fetchFornecedorEnumByValueIds = fetchFornecedorEnumByValueIds;

function syncSelectedProductsFornecedorLabels() {
  var S = window.AppState || {};
  var selected = S.SELECTED_PRODUCTS || {};
  var g = window.SELECTED_PRODUCTS || {};
  var all = S.ALL_PRODUCTS || [];
  function patchSel(sel, label) {
    if (!sel || label == null || String(label).trim() === '') return;
    var lab = String(label).trim();
    sel.FORNECEDOR_LABEL = lab;
    sel.PROPERTY_327 = lab;
  }
  all.forEach(function (row) {
    if (!row) return;
    var label = row.FORNECEDOR_LABEL || row.PROPERTY_327;
    if (label == null || String(label).trim() === '') return;
    var keys = [row.ID, row.PRODUCT_ID];
    keys.forEach(function (k) {
      if (k == null || k === '') return;
      [k, String(k)].forEach(function (key) {
        if (selected[key]) patchSel(selected[key], label);
        if (g[key]) patchSel(g[key], label);
      });
    });
  });
}
window.syncSelectedProductsFornecedorLabels = syncSelectedProductsFornecedorLabels;

function patchItemFornecedorEnumFields(it) {
  if (!it) return;
  ['FORNECEDOR_LABEL', 'PROPERTY_327'].forEach(function (fk) {
    var v = it[fk];
    if (v == null || v === '') return;
    var flat = String(
      extractCatalogListDisplay(v) ||
        (typeof window.unwrapBxValue === 'function'
          ? String(window.unwrapBxValue(v) || '').trim()
          : '')
    ).trim();
    if (!flat || !/^\d+$/.test(flat)) return;
    var r = resolveFornecedorLabel(flat);
    if (r && r !== flat) it[fk] = r;
  });
}

function hydrateFornecedorLabelsFromItems(items, andThen) {
  function afterList() {
    (items || []).forEach(patchItemFornecedorEnumFields);
    var ids = collectUnresolvedFornecedorEnumIds(items);
    if (!ids.length) {
      syncSelectedProductsFornecedorLabels();
      if (andThen) andThen();
      return;
    }
    fetchFornecedorEnumByValueIds(ids, function () {
      (items || []).forEach(patchItemFornecedorEnumFields);
      syncSelectedProductsFornecedorLabels();
      if (andThen) andThen();
    });
  }
  fetchFornecedorCatalogEnumIfNeeded(afterList);
}
window.hydrateFornecedorLabelsFromItems = hydrateFornecedorLabelsFromItems;

/**
 * Resolve o label do enum de ORIGIN (PROPERTY_323).
 * ex: "227" → "Nacional" | "229" → "Importado" | texto já resolvido → retorna direto
 */
function resolveOriginLabel(raw) {
  if (!raw) return '';
  var numId = Number(raw);
  if (!isNaN(numId) && window.ORIGIN_ENUM && window.ORIGIN_ENUM[numId]) {
    return window.ORIGIN_ENUM[numId];
  }
  return raw;
}
window.resolveOriginLabel = resolveOriginLabel;

/**
 * PROPERTY_327 (lista Fornecedor): valueId numérico → FORNECEDOR_ENUM; senão retorna o texto já vindo do Bitrix.
 */
function resolveFornecedorLabel(raw) {
  if (raw == null || raw === "") return "";
  var s = String(raw).trim();
  if (!s) return "";
  var en = window.FORNECEDOR_ENUM || {};
  var numId = Number(s);
  if (!isNaN(numId) && en[numId] != null && String(en[numId]).trim() !== "") {
    return String(en[numId]).trim();
  }
  if (en[s] != null && String(en[s]).trim() !== "") {
    return String(en[s]).trim();
  }
  return s;
}
window.resolveFornecedorLabel = resolveFornecedorLabel;

// =============================
// NORMALIZAÇÃO UNIFICADA
// =============================
/**
 * Normaliza um produto retornado por qualquer endpoint do Bitrix
 * (crm.product.get, catalog.product.get, crm.product.list).
 * Sempre devolve o mesmo objeto padronizado com PROPERTY_319, 321, 175, 323, etc.
 */
function normalizeProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;

  // catalog.product.get aninha o produto em { product: {...} }
  var p = raw.product || raw;
  var pid = p.ID || p.id;
  if (!pid) return null;

  // Propriedades podem vir em:
  //   a) top-level PROPERTY_NNN      (crm.product.get / crm.product.list)
  //   b) top-level property NNN      (catalog.product.get — camelCase SEM underscore: property319)
  //   c) p.properties / p.PROPERTIES (objetos aninhados)
  var props = Object.assign({}, p.properties || {}, p.PROPERTIES || {});

  function getProp(num) {
    var keyUpper  = 'PROPERTY_' + num;       // crm.product.*: PROPERTY_319
    var keyLower  = 'property_' + num;       // variante com underscore minúsculo
    var keyCamel  = 'property'  + num;       // catalog.product.*: property319 (sem underscore)
    var keyStr    = String(num);             // aninhado só com o número

    var v = p[keyUpper]  !== undefined ? p[keyUpper]
          : p[keyLower]  !== undefined ? p[keyLower]
          : p[keyCamel]  !== undefined ? p[keyCamel]
          : props[keyUpper] !== undefined ? props[keyUpper]
          : props[keyLower] !== undefined ? props[keyLower]
          : props[keyCamel] !== undefined ? props[keyCamel]
          : props[keyStr]   !== undefined ? props[keyStr]
          : '';
    var out = extractPropVal(v);
    if (out !== '') return out;

    // Variações de chave no JSON do portal (case / prefixos)
    var nu = String(num);
    for (var k in p) {
      if (!Object.prototype.hasOwnProperty.call(p, k) || p[k] === undefined || p[k] === null) continue;
      var ku = k.toUpperCase();
      if (ku === 'PROPERTY_' + nu || ku === 'PROPERTY_' + nu + '_VALUE') {
        out = extractPropVal(p[k]);
        if (out !== '') return out;
      }
    }
    for (var pk in props) {
      if (!Object.prototype.hasOwnProperty.call(props, pk) || props[pk] === undefined) continue;
      var pu = pk.toUpperCase();
      if (pu === 'PROPERTY_' + nu || pu === 'PROPERTY_' + nu + '_VALUE') {
        out = extractPropVal(props[pk]);
        if (out !== '') return out;
      }
    }
    return '';
  }

  function getPropRaw(num) {
    var keyUpper  = 'PROPERTY_' + num;
    var keyLower  = 'property_' + num;
    var keyCamel  = 'property'  + num;
    var keyStr    = String(num);
    var v = p[keyUpper]  !== undefined ? p[keyUpper]
          : p[keyLower]  !== undefined ? p[keyLower]
          : p[keyCamel]  !== undefined ? p[keyCamel]
          : props[keyUpper] !== undefined ? props[keyUpper]
          : props[keyLower] !== undefined ? props[keyLower]
          : props[keyCamel] !== undefined ? props[keyCamel]
          : props[keyStr]   !== undefined ? props[keyStr]
          : undefined;
    if (v !== undefined && v !== null && v !== '') return v;
    var nu = String(num);
    for (var kr in p) {
      if (!Object.prototype.hasOwnProperty.call(p, kr) || p[kr] === undefined || p[kr] === null) continue;
      var kru = kr.toUpperCase();
      if (kru === 'PROPERTY_' + nu || kru === 'PROPERTY_' + nu + '_VALUE') return p[kr];
    }
    for (var pr in props) {
      if (!Object.prototype.hasOwnProperty.call(props, pr) || props[pr] === undefined) continue;
      var pru = pr.toUpperCase();
      if (pru === 'PROPERTY_' + nu || pru === 'PROPERTY_' + nu + '_VALUE') return props[pr];
    }
    return undefined;
  }

  // parentId: catalog.product.get retorna { parentId: { value: 125217 } } para variações (type=4)
  var parentIdRaw = p.parentId || p.PARENT_ID || p.parent_id || null;
  var parentId = '';
  if (parentIdRaw) {
    parentId = typeof parentIdRaw === 'object'
      ? String(parentIdRaw.value || parentIdRaw.id || parentIdRaw.ID || '')
      : String(parentIdRaw);
  }

  // Mesma lógica que deals.js: ler chaves de PRODUCT_CUSTOM_FIELDS (PROPERTY_* ou UF_CRM_*)
  var cfMap = window.PRODUCT_CUSTOM_FIELDS || {};
  function readCf(field) {
    var fk = cfMap[field];
    if (!fk || typeof fk !== 'string') return '';
    if (p[fk] !== undefined && p[fk] !== null && p[fk] !== '') return extractPropVal(p[fk]);
    if (props[fk] !== undefined && props[fk] !== null && props[fk] !== '') return extractPropVal(props[fk]);
    return '';
  }

  function readCfRaw(field) {
    var fk = cfMap[field];
    if (!fk || typeof fk !== 'string') return undefined;
    if (p[fk] !== undefined && p[fk] !== null && p[fk] !== '') return p[fk];
    if (props[fk] !== undefined && props[fk] !== null && props[fk] !== '') return props[fk];
    return undefined;
  }

  var fornecedorRaw =
    getPropRaw(327) ||
    readCfRaw('FORNECEDOR') ||
    p.FORNECEDOR ||
    p.fornecedor;
  var fornecedorStr =
    extractCatalogListDisplay(fornecedorRaw) ||
    getProp(327) ||
    extractPropVal(p.FORNECEDOR || p.fornecedor || '') ||
    readCf('FORNECEDOR');

  var codeRaw = String(p.CODE    || p.code    || '');
  var xmlRaw = String(p.XML_ID || p.xmlId || p.PRODUCT_XML_ID || p.productXmlId || '');
  var detailPass = stripHtml(
    String(
      unwrapBxValue(p.detailText || p.DETAIL_TEXT || p.detail_text || '') || ''
    ).trim()
  );
  var out = {
    ID:           String(pid),
    PARENT_ID:    parentId,
    NAME:         stripHtml(String(p.NAME         || p.name         || '')),
    /** Mantém detailText no objeto para merge na UI mesmo quando DESCRIPTION ainda não foi enriquecido. */
    detailText:   detailPass,
    DETAIL_TEXT:  detailPass,
    DESCRIPTION:  extractProductDescriptionDeep(p),
    /** Artigo do catálogo; não misturar com xmlId no mesmo campo (evita CODE = id numérico sem fallback) */
    CODE:         stripTrailingBitrixPartSuffix(codeRaw),
    XML_ID:       stripHtml(String(xmlRaw || '').trim()),
    PRICE:        normalizeNumber(p.PRICE          || p.price          || p.purchasingPrice || 0),
    COST:         normalizeNumber(p.COST           || p.cost           || p.purchasingPrice || 0),
    CURRENCY_ID:  String(p.CURRENCY_ID || p.currency_id || p.purchasingCurrency || 'BRL').toUpperCase(),
    GROUP:        String(p.GROUP        || p.IBLOCK_SECTION_ID || p.iblockSectionId || ''),
    PROPERTY_319: getProp(319) || extractPropVal(p.SKU    || p.sku    || '') || readCf('SKU'),
    PROPERTY_321: getProp(321) || extractPropVal(p.PARTNUMBER_TYPE || p.partNumberType || '') || readCf('PARTNUMBER_TYPE'),
    PROPERTY_175: getProp(175) || extractPropVal(p.NCM    || p.ncm    || '') || readCf('NCM'),
    PROPERTY_323: resolveOriginLabel(getProp(323) || extractPropVal(p.ORIGIN || p.ORIGEM || p.origin || '') || readCf('ORIGIN')),
    PROPERTY_317: getProp(317) || extractPropVal(p.CFOP   || '') || readCf('CFOP'),
    PROPERTY_243: getProp(243) || extractPropVal(p.MARGIN || '') || readCf('MARGIN'),
    PROPERTY_179: getProp(179) || extractPropVal(p.COST   || p.purchasingPrice || '') || readCf('COST'),
    PROPERTY_181: getProp(181) || extractPropVal(p.SALE   || p.price  || '') || readCf('SALE'),
    PROPERTY_93:  getProp(93) || readCf('MORE_PHOTOS'),
    PROPERTY_327: resolveFornecedorLabel(fornecedorStr)
  };
  if (cfMap.PARTNUMBER && cfMap.PARTNUMBER !== 'CODE') {
    var pnv = readCf('PARTNUMBER');
    if (pnv) out[cfMap.PARTNUMBER] = stripTrailingBitrixPartSuffix(String(pnv));
  }
  (function stripDescIfDuplicatePnSku() {
    var d = String(out.DESCRIPTION || '').trim();
    if (!d) return;
    var pn2 = '';
    if (cfMap.PARTNUMBER && out[cfMap.PARTNUMBER] != null && out[cfMap.PARTNUMBER] !== '') {
      pn2 = String(stripHtml(unwrapBxValue(out[cfMap.PARTNUMBER])) || '').trim();
    }
    if (!pn2) pn2 = stripTrailingBitrixPartSuffix(String(readCf('PARTNUMBER') || extractPropVal(p.PARTNUMBER || '') || '').trim());
    var sk2 = String(out.PROPERTY_319 || '').trim();
    var dl = d.toLowerCase();
    if (pn2 && dl === pn2.toLowerCase()) out.DESCRIPTION = '';
    else if (sk2 && dl === sk2.toLowerCase()) out.DESCRIPTION = '';
  })();
  logProductFieldsDebug("normalizeProduct", {
    productId: pid,
    customFieldKeys: Object.keys(cfMap || {}).map(function (k) {
      return k + "=" + cfMap[k];
    }),
    rawTopKeyHints: collectProductRawKeyHints(p),
    propsKeyHints: collectProductRawKeyHints(props),
    normalized: {
      PROPERTY_319: out.PROPERTY_319,
      PROPERTY_175: out.PROPERTY_175,
      PROPERTY_323: out.PROPERTY_323,
      PROPERTY_327: out.PROPERTY_327,
      PROPERTY_321: out.PROPERTY_321,
      CODE: out.CODE,
      XML_ID: String(out.XML_ID || "").slice(0, 40),
      NAME: String(out.NAME || "").slice(0, 80),
      DESCRIPTION: String(out.DESCRIPTION || "").slice(0, 80),
    },
  });
  return out;
}
window.normalizeProduct = normalizeProduct;

/**
 * Evita exibir ID interno Bitrix (CODE/linha) como part number quando já há nome/SKU com letras.
 * @param {string} partNumStr
 * @param {{ catalogId?: string, rowProductId?: string|number, parentCatId?: string, displayName?: string, sku?: string }} opts
 */
window.refinePartNumberAgainstBitrixIds = function refinePartNumberAgainstBitrixIds(partNumStr, opts) {
  opts = opts || {};
  var catalogId = String(opts.catalogId != null ? opts.catalogId : '').trim();
  var rowPid = String(opts.rowProductId != null ? opts.rowProductId : '').trim();
  var parentCatId = String(opts.parentCatId != null ? opts.parentCatId : '').trim();
  var displayName = String(opts.displayName != null ? opts.displayName : '').trim();
  var sku = String(opts.sku != null ? opts.sku : '').trim();
  function isPureDigits(v) {
    return v != null && String(v).trim() !== '' && /^\d+$/.test(String(v).trim());
  }
  function hasLatinLetter(v) {
    return /[A-Za-z]/.test(String(v || ''));
  }
  function isLikelyInternalIdStr(v) {
    if (v == null || String(v).trim() === '') return false;
    var t = String(v).trim();
    if (catalogId && t === catalogId) return true;
    if (rowPid && t === rowPid) return true;
    if (parentCatId && t === parentCatId) return true;
    return false;
  }
  function reject(v) {
    if (!v) return true;
    if (isLikelyInternalIdStr(v)) return true;
    if (isPureDigits(v) && (hasLatinLetter(displayName) || hasLatinLetter(sku))) return true;
    return false;
  }
  var s = String(partNumStr || '').trim();
  if (!reject(s)) return s;
  var fb = (sku && !reject(sku) ? sku : '') || (displayName && !reject(displayName) ? displayName : '');
  return fb;
};

// =============================
// BUILD ITEM (100% do catálogo)
// =============================
/**
 * Monta item: rowData = só ID, QUANTITY, PRICE, CURRENCY_ID da linha do negócio.
 * product = 100% do catálogo (crm.product.list) – NAME, SKU, COST, SALE, NCM, ORIGIN, etc.
 * Prioriza preço da LINHA quando > 0 (acordado no negócio), senão usa catálogo.
 */
function buildItemFromCatalog(rowData, product) {
  // unwrapBxValue lida com arrays retornados pelo catálogo: [{valueId, value}]
  // Após normalizeCrmProduct/normalizeCatalogProduct os PROPERTY_* já chegam como string,
  // mas clean garante que qualquer remanescente em array/objeto seja tratado
  function clean(v) { return stripHtml(unwrapBxValue(v || '')).trim(); }

  var Mrow = window.PRODUCTROW_FIELD_MAP || {};
  function rowHintField(dealRow, field) {
    var r = dealRow && dealRow._row;
    if (!r || typeof r !== 'object') return '';
    var keys = Mrow[field];
    if (!keys || !keys.length) return '';
    return stripHtml(String(unwrapBxValue(pickFirst(r, keys) || ''))).trim();
  }

  function costFromDealRow(rd) {
    var raw = rd && rd._row;
    if (!raw || typeof raw !== 'object') return 0;
    var v =
      raw.costPrice != null ? raw.costPrice
        : raw.COST_PRICE != null ? raw.COST_PRICE
        : raw.pricePurchase != null ? raw.pricePurchase
        : raw.PRICE_PURCHASE != null ? raw.PRICE_PURCHASE
        : raw.purchasingPrice != null ? raw.purchasingPrice
        : raw.PURCHASING_PRICE != null ? raw.PURCHASING_PRICE
        : raw.cost != null ? raw.cost
        : raw.COST != null ? raw.COST
        : '';
    return normalizeNumber(v) || 0;
  }

  // COST e SALE: PROPERTY_179/181 já normalizados como string; fallback para COST/PRICE direto
  var costFromCatalog = normalizeNumber(product.PROPERTY_179) || normalizeNumber(product.COST || 0) || 0;
  var costRow = costFromDealRow(rowData);
  if (costFromCatalog <= 0 && costRow > 0) costFromCatalog = costRow;
  var saleFromCatalog = normalizeNumber(product.PROPERTY_181) || normalizeNumber(product.PRICE || 0) || 0;
  var saleFromRow     = normalizeNumber(rowData.PRICE) || 0;
  // Priorizar preço da LINHA do negócio; cai para catálogo se linha for 0
  var saleVal = saleFromRow > 0 ? saleFromRow : (saleFromCatalog || saleFromRow);

  // Nome / SKU primeiro — heurística de part number depende deles (CODE/XML às vezes = ID interno Bitrix).
  var rawName = clean(product.NAME) || clean(rowData.NAME);
  var rawDesc = clean(product.DESCRIPTION);
  if (!rawDesc && (product.detailText || product.DETAIL_TEXT)) {
    rawDesc = clean(product.detailText || product.DETAIL_TEXT);
  }
  var rowDesc = clean(rowData.DESCRIPTION);
  var rowPnEarly = rowHintField(rowData, 'PARTNUMBER');
  if (rowDesc && rowPnEarly && rowDesc.toLowerCase() === rowPnEarly.toLowerCase()) {
    rowDesc = '';
  }
  var displayName = rawName || clean(rowData.NAME);
  var displayDesc = rawDesc || '';
  if (rowDesc && (!displayDesc || rowDesc.length > String(displayDesc).length)) {
    displayDesc = rowDesc;
  }
  var sku = clean(product.PROPERTY_319) || clean(product.SKU) || clean(product.PRODUCT_XML_ID) || '';

  // Part number: não usar CODE/XML/linha quando for o mesmo ID do catálogo/negócio, nem "só dígitos" se já temos nome/SKU com letras (artigo real).
  var partNumberField = (window.PRODUCT_CUSTOM_FIELDS && window.PRODUCT_CUSTOM_FIELDS.PARTNUMBER);
  var catalogId = String(product.ID || '').trim();
  var parentCatId = String(product.PARENT_ID || '').trim();
  var rowPid = rowData.PRODUCT_ID != null ? String(rowData.PRODUCT_ID).trim() : '';
  var codeFromCat = clean(product.CODE);
  var xmlFromCat = clean(product.XML_ID || product.PRODUCT_XML_ID || '');
  var rowCode = rowHintField(rowData, 'CODE');

  function isPureDigits(v) {
    return v != null && String(v).trim() !== '' && /^\d+$/.test(String(v).trim());
  }
  function hasLatinLetter(v) {
    return /[A-Za-z]/.test(String(v || ''));
  }
  function isLikelyInternalIdStr(v) {
    if (v == null || String(v).trim() === '') return false;
    var t = String(v).trim();
    if (t === catalogId) return true;
    if (rowPid && t === rowPid) return true;
    if (parentCatId && t === parentCatId) return true;
    return false;
  }
  function rejectPnCandidate(v) {
    if (!v) return true;
    if (isLikelyInternalIdStr(v)) return true;
    if (isPureDigits(v) && (hasLatinLetter(displayName) || hasLatinLetter(sku))) return true;
    return false;
  }

  var partNumber = '';
  if (partNumberField && partNumberField !== 'CODE' && product[partNumberField]) {
    partNumber = clean(product[partNumberField]);
    if (rejectPnCandidate(partNumber)) partNumber = '';
  }
  if (!partNumber && partNumberField === 'CODE' && codeFromCat && !rejectPnCandidate(codeFromCat)) {
    partNumber = codeFromCat;
  }
  if (!partNumber) {
    if (rowPnEarly && !rejectPnCandidate(rowPnEarly)) partNumber = rowPnEarly;
    else if (xmlFromCat && !rejectPnCandidate(xmlFromCat)) partNumber = xmlFromCat;
    else if (rowCode && !rejectPnCandidate(rowCode)) partNumber = rowCode;
    else if (codeFromCat && !rejectPnCandidate(codeFromCat)) partNumber = codeFromCat;
  }
  if (!partNumber) partNumber = sku;
  if (!partNumber && displayName && !rejectPnCandidate(displayName)) partNumber = displayName;
  if (!partNumber) partNumber = clean(product.PARTNUMBER) || '';

  partNumber = stripTrailingBitrixPartSuffix(String(partNumber || '').trim());
  if (typeof window.refinePartNumberAgainstBitrixIds === 'function') {
    partNumber = window.refinePartNumberAgainstBitrixIds(partNumber, {
      catalogId: catalogId,
      rowProductId: rowPid,
      parentCatId: parentCatId,
      displayName: displayName,
      sku: sku,
    });
  }
  partNumber = stripTrailingBitrixPartSuffix(String(partNumber || '').trim());
  var pnNorm = String(partNumber || '').trim().toLowerCase();
  var dNorm = String(displayDesc || '').trim().toLowerCase();
  var skuNorm = String(sku || '').trim().toLowerCase();
  var nameNorm = String(displayName || '').trim().toLowerCase();
  if (displayDesc && pnNorm && dNorm === pnNorm) displayDesc = '';
  if (displayDesc && skuNorm && dNorm === skuNorm) displayDesc = '';
  if (displayDesc && nameNorm && dNorm === nameNorm) displayDesc = '';
  if (displayDesc && catalogId && String(displayDesc).trim() === catalogId) displayDesc = '';

  var pnType = clean(product.PROPERTY_321) || clean(product.PARTNUMBER_TYPE) || '';
  var ncm    = clean(product.PROPERTY_175) || clean(product.NCM)    || '';
  // PROPERTY_323 retorna o enum ID numérico (ex: "227") — resolver para label
  var origin = resolveOriginLabel(clean(product.PROPERTY_323) || clean(product.ORIGIN) || clean(product.ORIGEM) || '');
  var fornecedorRaw327 = product.PROPERTY_327;
  var fornecedorStr =
    extractCatalogListDisplay(fornecedorRaw327) ||
    clean(fornecedorRaw327) ||
    '';
  var fornecedorLabel = resolveFornecedorLabel(fornecedorStr);
  var cfop   = clean(product.PROPERTY_317) || clean(product.CFOP)   || '';
  var margin = clean(product.PROPERTY_243) || clean(product.MARGIN) || '';
  var group  = clean(product.GROUP)        || clean(product.IBLOCK_SECTION_ID) || '';

  
  
  
  
  
  
  
  
  

  var item = {
    ID:             rowData.ID,
    PRODUCT_ID:     rowData.PRODUCT_ID,
    NAME:           displayName,
    DESCRIPTION:    displayDesc,
    QUANTITY:       rowData.QUANTITY,
    PRICE:          rowData.PRICE,
    CURRENCY_ID:    (rowData.CURRENCY_ID || product.CURRENCY_ID || 'BRL').toString().toUpperCase(),
    SKU:            sku,
    PARTNUMBER_TYPE: pnType,
    NCM:            ncm,
    ORIGIN:         origin,
    CFOP:           cfop,
    COST:           costFromCatalog,
    SALE:           saleVal,
    MARGIN:         margin,
    MORE_PHOTOS:    clean(product.PROPERTY_93) || '',
    PARTNUMBER:     partNumber,
    GROUP:          group,
    FORNECEDOR_LABEL: fornecedorLabel,
    PROPERTY_327:   fornecedorLabel
  };

  logProductFieldsDebug("buildItemFromCatalog", {
    rowLineId: rowData.ID,
    rowProductId: rowData.PRODUCT_ID,
    partNumberField: partNumberField || "(CODE/PARTNUMBER)",
    fromNormalized: {
      PROPERTY_319: product.PROPERTY_319,
      PROPERTY_175: product.PROPERTY_175,
      PROPERTY_323: product.PROPERTY_323,
      PROPERTY_327: product.PROPERTY_327,
      PROPERTY_321: product.PROPERTY_321,
      CODE: product.CODE,
      PARTNUMBER_raw: product.PARTNUMBER,
      NAME: String(product.NAME || "").slice(0, 80),
      DESCRIPTION: String(product.DESCRIPTION || "").slice(0, 80),
    },
    builtItem: {
      SKU: item.SKU,
      PARTNUMBER: item.PARTNUMBER,
      NAME: String(item.NAME || "").slice(0, 80),
      DESCRIPTION: String(item.DESCRIPTION || "").slice(0, 80),
      NCM: item.NCM,
      ORIGIN: item.ORIGIN,
      FORNECEDOR_LABEL: item.FORNECEDOR_LABEL,
    },
  });

  return item;
}
window.buildItemFromCatalog = buildItemFromCatalog;

function extractRowsFromList(res) {
  const d = (res && typeof res.data === 'function') ? res.data() : null;
  const arr = d?.result?.productRows || d?.productRows || d?.result?.items || d?.items || d?.productRows || d?.result;
  return Array.isArray(arr) ? arr : [];
}


/**
 * Log detalhado de todos os produtos recuperados do negócio
 * @param {string} origem - Fonte dos dados (ex: "crm.item.productrow.list", "raw")
 * @param {Array} items - Array de produtos
 */
function logProdutosRecuperados(origem, items) {
  if (!items || items.length === 0) {
    
    return;
  }
  
  
  items.forEach(function (p, idx) {
    const dados = {
      indice: idx + 1,
      ID: p.ID,
      PRODUCT_ID: p.PRODUCT_ID,
      NAME: p.NAME,
      QUANTITY: p.QUANTITY,
      PRICE: p.PRICE,
      SALE: p.SALE,
      COST: p.COST,
      CURRENCY_ID: p.CURRENCY_ID,
      SKU: p.SKU,
      PARTNUMBER: p.PARTNUMBER,
      PARTNUMBER_TYPE: p.PARTNUMBER_TYPE,
      NCM: p.NCM,
      ORIGIN: p.ORIGIN,
      GROUP: p.GROUP,
      ITEM_TYPE: p.ITEM_TYPE
    };
    
  });
  
}
window.logProdutosRecuperados = logProdutosRecuperados;

// =============================
// DIAGNÓSTICO: chame window.diagnoseProduto(ID) no console
// Testa crm.product.get E catalog.product.get e mostra
// o JSON completo de cada resposta + onde estão os campos
// =============================
window.diagnoseProduto = function diagnoseProduto(productId) {
  if (!productId) return;
  var pid = Number(productId);

  BX24.callMethod('crm.product.get', { id: pid }, function() {
    BX24.callMethod('catalog.product.get', { id: pid }, function() {
      BX24.callMethod('crm.product.list', {
        filter: { '@ID': [pid] },
        select: ['ID', 'NAME', 'CODE', 'PRICE', 'CURRENCY_ID',
                 'PROPERTY_319', 'PROPERTY_321', 'PROPERTY_175', 'PROPERTY_323', 'PROPERTY_327',
                 'PROPERTY_317', 'PROPERTY_243', 'PROPERTY_179', 'PROPERTY_181']
      }, function() {});
    });
  });
};

/**
 * Carrega produtos do negócio.
 * FLUXO uniforme para todos os itens (produtos e serviços):
 *   1) crm.item.productrow.list  → linhas do negócio (id, PRODUCT_ID, qty, price)
 *   2) crm.product.get (batch)   → dados completos do catálogo incluindo PROPERTY_*
 *   3) catalog.product.get (batch, fallback) → para IDs que falharam no passo 2
 *   4) buildItemFromCatalog      → monta o item final (mesmo código para todos)
 * Itens deletados do catálogo são incluídos com NAME/PRICE da linha, campos vazios.
 */
function filterProductsBySearchQuery(products, q) {
  var list = products || [];
  if (!q || !String(q).trim()) {
    logBuscaProdutos('filtro (sem texto — exibindo todos)', {
      total: list.length,
      idsAmostra: list.slice(0, 40).map(function (p) {
        return p && (p.PRODUCT_ID != null ? p.PRODUCT_ID : p.ID);
      }),
    });
    return list;
  }
  var t = String(q).trim().toLowerCase();
  var M = window.PRODUCTROW_FIELD_MAP || {};
  var detail = [];
  var filtered = list.filter(function (p) {
    var name = stripHtml(p.NAME || p.DESCRIPTION || "").toLowerCase();
    var sku = stripHtml(unwrapBxValue(pickFirst(p, M.SKU) || p.SKU || "")).toLowerCase();
    var pn = stripHtml(p.PARTNUMBER || "").toLowerCase();
    var fnRaw = (typeof pickFirst === 'function' ? pickFirst(p, M.FORNECEDOR) : '') || p.FORNECEDOR_LABEL || p.PROPERTY_327 || '';
    var fnResolved = resolveFornecedorLabel(
      stripHtml((extractCatalogListDisplay(fnRaw) || unwrapBxValue(fnRaw) || '')).trim()
    );
    var fn = stripHtml(fnResolved || '').toLowerCase();
    var hit =
      name.indexOf(t) !== -1 ||
      sku.indexOf(t) !== -1 ||
      pn.indexOf(t) !== -1 ||
      fn.indexOf(t) !== -1;
    if (hit) {
      var by = [];
      if (name.indexOf(t) !== -1) by.push('NAME/DESC');
      if (sku.indexOf(t) !== -1) by.push('SKU');
      if (pn.indexOf(t) !== -1) by.push('PARTNUMBER');
      if (fn.indexOf(t) !== -1) by.push('FORNECEDOR');
      detail.push({
        PRODUCT_ID: p && p.PRODUCT_ID,
        rowId: p && p.ID,
        NAME: p && String(p.NAME || '').slice(0, 60),
        PARTNUMBER: p && p.PARTNUMBER,
        SKU: p && p.SKU,
        matchedBy: by,
      });
    }
    return hit;
  });
  logBuscaProdutos('filtro por texto', {
    query: String(q).trim(),
    totalAntes: list.length,
    totalDepois: filtered.length,
    criterio: 'substring em NAME|DESCRIPTION, SKU, PARTNUMBER ou fornecedor (rótulo)',
    itens: detail,
  });
  return filtered;
}

function productListSkeletonHtml() {
  var h = '<div class="skeleton-list" role="status" aria-label="Carregando produtos">';
  for (var i = 0; i < 6; i++) h += '<div class="skeleton-line"></div>';
  return h + "</div>";
}

window.applyProductSearchFilter = function applyProductSearchFilter() {
  var S = window.AppState || {};
  var inp = document.getElementById("product-search");
  var q = inp ? inp.value : "";
  var all = S.ALL_PRODUCTS || [];
  logBuscaProdutos('applyProductSearchFilter (campo busca)', {
    valorCampo: q,
    allProductsLength: all.length,
  });
  if (!all.length) return;
  renderProductList(filterProductsBySearchQuery(all, q));
};

function loadProducts(reset = true) {
  var S = window.AppState || (window.AppState = {});
  S.SELECTED_PRODUCTS = S.SELECTED_PRODUCTS || {};

  var container = document.getElementById('product-container');
  if (reset && container) container.innerHTML = productListSkeletonHtml();

  var dealId = Number(getCurrentDealId());
  if (!dealId) {
    if (container) {
      container.innerHTML =
        '<div class="empty-state-box" role="status">' +
        '<div class="empty-state-box__icon" aria-hidden="true">📋</div>' +
        "<p>Selecione um negócio na etapa <strong>Negócio</strong> para carregar os itens.</p>" +
        "</div>";
    }
    return;
  }

  

  logBuscaProdutos('início loadProducts', { dealId: dealId, api: 'crm.item.productrow.list' });

  BX24.callMethod('crm.item.productrow.list', {
    filter: { '=ownerType': 'D', '=ownerId': dealId },
    order: { sort: 'asc' }
  }, function(res) {
    if (res.error()) {
      logBuscaProdutos('crm.item.productrow.list ERRO', { dealId: dealId, error: String(res.error()) });
      if (container) container.innerHTML = '<div class="alert">Erro ao carregar itens: ' + res.error() + '</div>';
      return;
    }

    var rows = extractRowsFromList(res) || [];
    var M = window.PRODUCTROW_FIELD_MAP || {};

    logBuscaProdutos('crm.item.productrow.list OK', {
      dealId: dealId,
      linhasBrutas: rows.length,
      amostra: rows.slice(0, 5).map(function (r, i) {
        var o = r && typeof r === 'object' ? r : {};
        var keys = Object.keys(o).slice(0, 25);
        return {
          i: i,
          keys: keys,
          productId: o.productId != null ? o.productId : o.PRODUCT_ID,
          productName: o.productName != null ? String(o.productName).slice(0, 80) : o.PRODUCT_NAME,
          quantity: o.quantity != null ? o.quantity : o.QUANTITY,
          price: o.price != null ? o.price : o.PRICE,
        };
      }),
    });

    // Converte a linha bruta do negócio para objeto interno padronizado
    var rowList = rows.map(function(r, idx) {
      var productId = Number(unwrapBxValue(r.productId != null ? r.productId : (r.PRODUCT_ID != null ? r.PRODUCT_ID : '0'))) || null;
      var qty       = normalizeNumber(r.quantity != null ? r.quantity : pickFirst(r, M.QUANTITY)) || 1;
      var priceVal  = normalizeNumber(pickFirst(r, M.PRICE) || r.price || r.priceAccount || r.priceBrutto || r.PRICE) || 0;
      var curr      = String(unwrapBxValue(r.currencyId != null ? r.currencyId : pickFirst(r, M.CURRENCY_ID)) || r.CURRENCY_ID || 'BRL').toUpperCase();
      var rowId     = String(r.id != null ? r.id : (r.ID != null ? r.ID : ('ROW_' + idx)));
      var name      = stripHtml(unwrapBxValue(r.productName || r.PRODUCT_NAME || pickFirst(r, M.DESCRIPTION))).trim();
      return { _row: r, ID: rowId, PRODUCT_ID: productId, QUANTITY: qty, PRICE: priceVal, CURRENCY_ID: curr, NAME: name };
    });

    logBuscaProdutos('linhas do negócio normalizadas (pré catálogo)', rowList.map(function (r) {
      return {
        ID: r.ID,
        PRODUCT_ID: r.PRODUCT_ID,
        NAME: r.NAME,
        QTY: r.QUANTITY,
        PRICE: r.PRICE,
      };
    }));

    var withId    = rowList.filter(function(r) { return  r.PRODUCT_ID; });
    var withoutId = rowList.filter(function(r) { return !r.PRODUCT_ID; });

    

    var productById = {};

    // ── Montagem e renderização final ──────────────────────────────────
    function rowHint(dealRow, field) {
      var r = dealRow._row;
      if (!r || typeof r !== 'object') return '';
      var keys = M[field];
      if (!keys || !keys.length) return '';
      return stripHtml(String(unwrapBxValue(pickFirst(r, keys) || ''))).trim();
    }

    function finish() {
      var items = [];
      withId.forEach(function(row) {
        var pidKey = Number(row.PRODUCT_ID);
        var prod = pidKey ? productById[pidKey] : null;
        if (prod) {
          items.push(buildItemFromCatalog(row, prod));
        } else {
          logProductFieldsDebug("finish: catálogo sem registro para linha do negócio", {
            rowId: row.ID,
            PRODUCT_ID: row.PRODUCT_ID,
            PRODUCT_ID_num: pidKey,
            rowName: row.NAME,
            productByIdCount: Object.keys(productById).length,
            productByIdKeysSample: Object.keys(productById).slice(0, 15),
            hint:
              "ID ausente no catálogo CRM após get/list e fallback por CODE/XML_ID da linha. Possíveis causas: produto excluído, PRODUCT_ID legado, ou CODE da linha diferente do cadastro. Corrija a linha do negócio ou recrie o produto. catalog.product.get com «insufficient_scope»: conceda escopo «catálogo» ao app no Bitrix24.",
          });
          // Catálogo não retornou o item (excluído, permissão, ID legado) — manter linha + o que vier no productrow
          items.push({
            ID: row.ID,
            PRODUCT_ID: row.PRODUCT_ID,
            NAME: row.NAME,
            DESCRIPTION: '',
            QUANTITY: row.QUANTITY,
            PRICE: row.PRICE,
            SALE: row.PRICE,
            COST: 0,
            CURRENCY_ID: row.CURRENCY_ID,
            SKU: rowHint(row, 'SKU'),
            PARTNUMBER: rowHint(row, 'PARTNUMBER') || row.NAME,
            PARTNUMBER_TYPE: rowHint(row, 'PARTNUMBER_TYPE'),
            NCM: rowHint(row, 'NCM'),
            ORIGIN: rowHint(row, 'ORIGIN'),
            GROUP: '',
            FORNECEDOR_LABEL: '',
          });
        }
      });

      items = items.concat(withoutId.map(function(row) {
        return {
          ID: row.ID, PRODUCT_ID: null,
          NAME: row.NAME, QUANTITY: row.QUANTITY, PRICE: row.PRICE, SALE: row.PRICE,
          COST: 0, CURRENCY_ID: row.CURRENCY_ID,
          SKU: '', PARTNUMBER: row.NAME, PARTNUMBER_TYPE: '',
          NCM: '', ORIGIN: '', GROUP: '', FORNECEDOR_LABEL: ''
        };
      }));

      if (window.DEBUG_PRODUCT_FIELDS) {
        console.log(
          "[DEBUG_PRODUCT_FIELDS] finish — " +
            items.length +
            " itens (antes de resolver rótulos de fornecedor). Rode window.logProductFieldsSnapshot() para tabela."
        );
      }

      hydrateFornecedorLabelsFromItems(items, function () {
        S.ALL_PRODUCTS = items;
        S.PRODUCT_NEXT_START = 0;

        if (window.DEBUG_PRODUCT_FIELDS) {
          console.log(
            "[DEBUG_PRODUCT_FIELDS] finish — " +
              items.length +
              " itens em ALL_PRODUCTS."
          );
        }

        logProdutosRecuperados("FINAL", items);
        logBuscaProdutos('itens finais (ALL_PRODUCTS após catálogo)', items.map(function (it) {
          return {
            ID: it.ID,
            PRODUCT_ID: it.PRODUCT_ID,
            NAME: it.NAME && String(it.NAME).slice(0, 72),
            DESCRIPTION: it.DESCRIPTION && String(it.DESCRIPTION).slice(0, 48),
            PARTNUMBER: it.PARTNUMBER,
            SKU: it.SKU,
            ITEM_TYPE: it.ITEM_TYPE,
          };
        }));
        var searchInp = document.getElementById("product-search");
        var q = searchInp ? searchInp.value : "";
        renderProductList(filterProductsBySearchQuery(items, q));
        if (typeof window.loadServices === "function") window.loadServices(true);
      });
    }

    if (!withId.length) { finish(); return; }

    // IDs únicos do negócio (evita batch duplicado; crm.product.list às vezes ignora filtro e traz linhas extras)
    var allIds = [];
    (function () {
      var seen = {};
      withId.forEach(function (r) {
        var k = Number(r.PRODUCT_ID);
        if (!k || seen[k]) return;
        seen[k] = 1;
        allIds.push(k);
      });
    })();

    // ── Passo 1: crm.product.get em batch (retorna PROPERTY_* para todos) ──
    function fetchFromCrm(ids, onDone) {
      if (!ids.length) { onDone([]); return; }
      var selGet = typeof buildCrmProductListSelect === 'function' ? buildCrmProductListSelect() : ['ID', 'NAME', 'CODE', 'PRICE', 'CURRENCY_ID', 'DESCRIPTION', 'SKU', 'XML_ID'];
      var cmds = {};
      ids.forEach(function(pid, i) { cmds['p' + i] = ['crm.product.get', { id: pid, select: selGet }]; });
      BX24.callBatch(cmds, function(batch) {
        var failed = [];
        ids.forEach(function(pid, i) {
          var r   = batch['p' + i];
          var err = r && r.error && (typeof r.error === 'function' ? r.error() : r.error);
          if (r && !err) {
            var d   = typeof r.data === 'function' ? r.data() : r.data;
            var raw = (d && (d.ID || d.id)) ? d : (d && d.result ? d.result : d);
            logProductFieldsDebug("crm.product.get raw", {
              pid: pid,
              rawKeyHints: collectProductRawKeyHints(raw),
            });
            var prod = normalizeProduct(raw);
            if (prod) {
              var pkGet = Number(pid);
              if (pkGet) productById[pkGet] = prod;
            } else {
              logProductFieldsDebug("crm.product.get → normalizeProduct null", {
                pid: pid,
                rawType: raw == null ? "null" : typeof raw,
                rawKeyHints: collectProductRawKeyHints(raw),
              });
              failed.push(pid);
            }
          } else {
            logProductFieldsDebug("crm.product.get erro", { pid: pid, err: err ? String(err) : "no response" });
            failed.push(pid);
          }
        });
        onDone(failed);
      });
    }

    // ── Passo 2: catalog.product.get em batch (fallback para IDs não encontrados) ──
    // Retorna lista de { childPid, parentId } para variações (type=4 / parentId presente)
    function fetchFromCatalog(ids, onDone) {
      if (!ids.length) { onDone([]); return; }
      
      var cmds = {};
      ids.forEach(function(pid, i) { cmds['c' + i] = ['catalog.product.get', { id: pid }]; });
      BX24.callBatch(cmds, function(batch) {
        var failed = [];
        var withParent = []; // { childPid, parentId } — variações que precisam buscar o pai
        ids.forEach(function(pid, i) {
          var r   = batch['c' + i];
          var err = r && r.error && (typeof r.error === 'function' ? r.error() : r.error);
          if (r && !err) {
            var d    = typeof r.data === 'function' ? r.data() : r.data;
            var rawCat = d && d.result ? d.result : d;
            logProductFieldsDebug("catalog.product.get raw", {
              pid: pid,
              rawKeyHints: collectProductRawKeyHints(
                rawCat && typeof rawCat === "object" && rawCat.product ? rawCat.product : rawCat
              ),
            });
            var prod = normalizeProduct(rawCat);
            if (prod) {
              var pkCat = Number(pid);
              if (!pkCat) { failed.push(pid); return; }
              var ex = productById[pkCat] || {};
              productById[pkCat] = Object.assign({}, prod, {
                NAME:  ex.NAME  || prod.NAME,
                CODE:  ex.CODE  || prod.CODE,
                PRICE: ex.PRICE > 0 ? ex.PRICE : prod.PRICE,
                COST:  ex.COST  > 0 ? ex.COST  : prod.COST
              });
              if (prod.PARENT_ID) {
                // Produto filho/variação — registrar para buscar o pai
                
                withParent.push({ childPid: pkCat, parentId: Number(prod.PARENT_ID) });
              } else {
                
              }
            } else {
              logProductFieldsDebug("catalog.product.get → normalizeProduct null", {
                pid: pid,
                rawType: rawCat == null ? "null" : typeof rawCat,
              });
              failed.push(pid);
            }
          } else {
            logProductFieldsDebug("catalog.product.get erro", {
              pid: pid,
              err: err ? String(err) : "no response",
            });
            failed.push(pid);
          }
        });
        onDone(failed, withParent);
      });
    }

    // ── Passo 3: resolver produtos pai de variações ──
    // Para cada childPid com parentId: busca o pai via crm.product.get,
    // e enriquece productById[childPid] com as PROPERTY_* do pai.
    // Dados comerciais (PRICE, QUANTITY, NAME) permanecem da linha do negócio.
    function resolveParentProducts(withParent, onDone) {
      if (!withParent.length) { onDone(); return; }

      var uniqueParentIds = [];
      withParent.forEach(function(item) {
        if (uniqueParentIds.indexOf(item.parentId) === -1) uniqueParentIds.push(item.parentId);
      });

      
      var cmds = {};
      uniqueParentIds.forEach(function(pid, i) { cmds['par' + i] = ['crm.product.get', { id: pid }]; });

      BX24.callBatch(cmds, function(batch) {
        var parentById = {};
        uniqueParentIds.forEach(function(pid, i) {
          var r   = batch['par' + i];
          var err = r && r.error && (typeof r.error === 'function' ? r.error() : r.error);
          if (r && !err) {
            var d   = typeof r.data === 'function' ? r.data() : r.data;
            var raw = (d && (d.ID || d.id)) ? d : (d && d.result ? d.result : d);
            var prod = normalizeProduct(raw);
            if (prod) {
              parentById[pid] = prod;
              
            }
          }
        });

        // Enriquecer cada filho com as PROPERTY_* do pai
        withParent.forEach(function(item) {
          var child  = productById[item.childPid];
          var parent = parentById[item.parentId];
          if (!child || !parent) return;

          

          // Sobrescreve apenas os campos técnicos do catálogo com os do pai
          // Dados comerciais (NAME, PRICE, COST da row) são preservados
          var mergedCode = preferBasePartCodeFromParent(child.CODE, parent.CODE) || child.CODE;
          var noChildDesc = !String(child.DESCRIPTION || '').trim() &&
            !String(child.detailText || child.DETAIL_TEXT || '').trim();
          var descFromParent = {};
          if (noChildDesc) {
            if (String(parent.DESCRIPTION || '').trim()) descFromParent.DESCRIPTION = parent.DESCRIPTION;
            var pDetail = String(parent.detailText || parent.DETAIL_TEXT || '').trim();
            if (pDetail) {
              descFromParent.detailText = parent.detailText || parent.DETAIL_TEXT;
              descFromParent.DETAIL_TEXT = parent.DETAIL_TEXT || parent.detailText || parent.DETAIL_TEXT;
            }
          }
          productById[item.childPid] = Object.assign({}, child, {
            CODE: mergedCode,
            XML_ID: parent.XML_ID || child.XML_ID || '',
            PROPERTY_319: parent.PROPERTY_319 || child.PROPERTY_319,
            PROPERTY_321: parent.PROPERTY_321 || child.PROPERTY_321,
            PROPERTY_175: parent.PROPERTY_175 || child.PROPERTY_175,
            PROPERTY_323: parent.PROPERTY_323 || child.PROPERTY_323,
            PROPERTY_317: parent.PROPERTY_317 || child.PROPERTY_317,
            PROPERTY_243: parent.PROPERTY_243 || child.PROPERTY_243,
            PROPERTY_179: parent.PROPERTY_179 || child.PROPERTY_179,
            PROPERTY_181: parent.PROPERTY_181 || child.PROPERTY_181,
            PROPERTY_93:  parent.PROPERTY_93  || child.PROPERTY_93,
            PROPERTY_327: parent.PROPERTY_327 || child.PROPERTY_327,
            GROUP:        parent.GROUP         || child.GROUP
          });
          if (noChildDesc && Object.keys(descFromParent).length) {
            productById[item.childPid] = Object.assign({}, productById[item.childPid], descFromParent);
          }
        });

        onDone();
      });
    }

    // ── Passo 4: crm.product.list com select explícito (para produtos ainda sem PROPERTY_*) ──
    function fetchFromCrmList(ids, onDone) {
      if (!ids.length) { onDone(); return; }

      var listIdAllowed = {};
      ids.forEach(function (id) {
        var n = Number(id);
        if (n) listIdAllowed[n] = true;
      });

      var baseSelect = typeof buildCrmProductListSelect === 'function' ? buildCrmProductListSelect() : ['ID', 'NAME', 'CODE', 'PRICE', 'CURRENCY_ID'];

      logProductFieldsDebug("crm.product.list request", {
        idsCount: ids.length,
        sampleIds: ids.slice(0, 8),
        selectCount: baseSelect.length,
        select: baseSelect,
      });

      BX24.callMethod('crm.product.list', {
        filter: { '@ID': ids },
        select: baseSelect
      }, function(r) {
        if (r && !r.error()) {
          var d   = typeof r.data === 'function' ? r.data() : r.data;
          var arr = (d && Array.isArray(d.result)) ? d.result : (Array.isArray(d) ? d : []);
          logProductFieldsDebug("crm.product.list response", {
            rows: arr.length,
            expectedIds: ids.length,
            note:
              arr.length > ids.length
                ? "API retornou mais linhas que IDs do negócio — mesclando só IDs das linhas do negócio."
                : "",
          });
          arr.forEach(function(item) {
            var pid  = Number(item.ID || item.id);
            var pkList = Number(pid);
            if (!pkList || !listIdAllowed[pkList]) {
              if (window.DEBUG_PRODUCT_FIELDS && pkList) {
                logProductFieldsDebug("crm.product.list linha ignorada (ID não está nas linhas deste negócio)", {
                  pid: pkList,
                  dealIds: ids,
                });
              }
              return;
            }
            logProductFieldsDebug("crm.product.list row raw", {
              pid: pkList,
              rawKeyHints: collectProductRawKeyHints(item),
            });
            var prod = normalizeProduct(item);
            if (!prod) return;
            var ex = productById[pkList] || {};
            productById[pkList] = Object.assign({}, ex, prod, {
              NAME:  ex.NAME  || prod.NAME,
              CODE:  ex.CODE  || prod.CODE,
              PRICE: ex.PRICE > 0 ? ex.PRICE : prod.PRICE,
              COST:  ex.COST  > 0 ? ex.COST  : prod.COST
            });
            var m = productById[pkList];
            logProductFieldsDebug("crm.product.list após merge em productById", {
              pid: pid,
              PROPERTY_319: m.PROPERTY_319,
              PROPERTY_175: m.PROPERTY_175,
              PROPERTY_323: m.PROPERTY_323,
              PROPERTY_327: m.PROPERTY_327,
              CODE: m.CODE,
            });
          });
        } else {
          logProductFieldsDebug("crm.product.list erro", {
            err: r && r.error ? (typeof r.error === "function" ? r.error() : r.error) : "unknown",
          });
        }
        onDone();
      });
    }

    // ── Passo 5: PRODUCT_ID órfão (ex.: «Product is not found» ou catalog sem escopo) ──
    // A linha do negócio guarda um número (PRODUCT_ID). Se esse ID não existe mais no CRM, o produto
    // AINDA PODE existir no catálogo com OUTRO ID (recadastro, cópia, etc.). Por isso buscamos por
    // CODE/NAME/SKU/%NAME e, se vierem várias linhas, escolhemos a que casa exatamente com nome/código da linha.
    function resolveMissingFromDealRow(ids, onDone) {
      var sel = typeof buildCrmProductListSelect === 'function' ? buildCrmProductListSelect() : ['ID', 'NAME', 'CODE', 'PRICE', 'CURRENCY_ID'];
      var Fcf = window.PRODUCT_CUSTOM_FIELDS || {};
      var skuFld = Fcf.SKU;
      var missing = ids.filter(function (id) {
        var n = Number(id);
        return n && !productById[n];
      });
      if (!missing.length) {
        onDone();
        return;
      }
      var mi = 0;

      function normKey(s) {
        return stripHtml(String(s || '')).trim().toLowerCase().replace(/\s+/g, ' ');
      }

      /** Quando a API devolve 0 ou N linhas: escolhe 1 linha só se houver match único por NAME/CODE/SKU/XML. */
      function pickOneRowFromList(arr, matchHint, xmlHint) {
        if (!arr || !arr.length) return null;
        if (arr.length === 1) return arr[0];
        var c = matchHint ? normKey(matchHint) : '';
        var x = xmlHint ? stripHtml(String(xmlHint)).trim() : '';
        if (x) {
          var byXml = arr.filter(function (it) {
            var xi = stripHtml(unwrapBxValue(it.XML_ID || it.xmlId || '')).trim();
            return xi === x;
          });
          if (byXml.length === 1) return byXml[0];
        }
        if (!c) return null;
        var byName = arr.filter(function (it) {
          return normKey(it.NAME || it.name) === c;
        });
        if (byName.length === 1) return byName[0];
        var byCode = arr.filter(function (it) {
          return normKey(it.CODE || it.code) === c;
        });
        if (byCode.length === 1) return byCode[0];
        if (typeof skuFld === 'string' && skuFld.length) {
          var bySku = arr.filter(function (it) {
            return normKey(unwrapBxValue(it[skuFld])) === c;
          });
          if (bySku.length === 1) return bySku[0];
        }
        return null;
      }

      function tryOneFilter(pid, filter, label, matchHint, xmlHint, next) {
        BX24.callMethod('crm.product.list', { filter: filter, select: sel }, function (r) {
          if (!r || r.error()) {
            if (window.DEBUG_PRODUCT_FIELDS) {
              logProductFieldsDebug('resolveMissingFromDealRow: list erro', {
                pid: pid,
                label: label,
                filter: filter,
                err: r && r.error ? (typeof r.error === 'function' ? String(r.error()) : String(r.error)) : 'no response'
              });
            }
            next(false);
            return;
          }
          var d = typeof r.data === 'function' ? r.data() : r.data;
          var arr = (d && Array.isArray(d.result)) ? d.result : (Array.isArray(d) ? d : []);
          var chosen = pickOneRowFromList(arr, matchHint, xmlHint);
          if (!chosen) {
            if (window.DEBUG_PRODUCT_FIELDS && arr.length) {
              logProductFieldsDebug('resolveMissingFromDealRow: várias linhas, nenhuma bate exato com a linha do negócio', {
                pid: pid,
                label: label,
                count: arr.length,
                candidatosIds: arr.map(function (it) { return it.ID || it.id; }).slice(0, 12),
                matchHint: matchHint,
                filter: filter
              });
            }
            if (window.DEBUG_PRODUCT_FIELDS && !arr.length) {
              logProductFieldsDebug('resolveMissingFromDealRow: 0 linhas', {
                pid: pid,
                label: label,
                filter: filter
              });
            }
            next(false);
            return;
          }
          if (arr.length > 1) {
            logProductFieldsDebug('resolveMissingFromDealRow: desambiguado (' + arr.length + ' → 1) via ' + label, {
              pid: pid,
              escolhidoId: chosen.ID || chosen.id
            });
          }
          var rowDeal = null;
          for (var ri = 0; ri < withId.length; ri++) {
            if (Number(withId[ri].PRODUCT_ID) === pid) {
              rowDeal = withId[ri];
              break;
            }
          }
          var prod = normalizeProduct(chosen);
          if (!prod || !rowDeal) {
            next(false);
            return;
          }
          var ex = productById[pid] || {};
          productById[pid] = Object.assign({}, prod, ex, {
            NAME: stripHtml(rowDeal.NAME || prod.NAME || ''),
            PRICE: normalizeNumber(rowDeal.PRICE) > 0 ? normalizeNumber(rowDeal.PRICE) : prod.PRICE,
            CURRENCY_ID: rowDeal.CURRENCY_ID || prod.CURRENCY_ID || 'BRL'
          });
          logProductFieldsDebug('resolveMissingFromDealRow: recuperado via ' + label, {
            dealProductId: pid,
            catalogId: prod.ID,
            filter: filter
          });
          next(true);
        });
      }

      function runFiltersChain(pid, rowDeal, code, xmlId, chainDone) {
        var skuField = Fcf.SKU;
        var steps = [];
        if (code) {
          steps.push({ filter: { '=CODE': code }, label: '=CODE', hint: code, xh: null });
          steps.push({ filter: { '=NAME': code }, label: '=NAME', hint: code, xh: null });
          if (typeof skuField === 'string' && skuField.indexOf('PROPERTY_') === 0) {
            var skuF = {};
            skuF['=' + skuField] = code;
            steps.push({ filter: skuF, label: '=' + skuField + ' (SKU)', hint: code, xh: null });
          }
          steps.push({ filter: { '%NAME': '%' + code + '%' }, label: '%NAME', hint: code, xh: null });
        }
        if (xmlId) {
          steps.push({ filter: { '=XML_ID': xmlId }, label: '=XML_ID', hint: null, xh: xmlId });
          steps.push({ filter: { XML_ID: xmlId }, label: 'XML_ID', hint: null, xh: xmlId });
        }
        var si = 0;
        function runStep() {
          if (si >= steps.length) {
            logProductFieldsDebug('resolveMissingFromDealRow: esgotado — o PRODUCT_ID da linha não existe no CRM; busca por texto não achou 1 produto único. O item pode existir no catálogo com OUTRO ID: reassocie a linha do negócio ao produto correto.', {
              pid: pid,
              code: code,
              xmlId: xmlId,
              tentativas: steps.length
            });
            chainDone();
            return;
          }
          var step = steps[si++];
          tryOneFilter(pid, step.filter, step.label, step.hint, step.xh, function (hit) {
            if (hit) chainDone();
            else runStep();
          });
        }
        if (!steps.length) {
          chainDone();
          return;
        }
        runStep();
      }

      function runNext() {
        if (mi >= missing.length) {
          onDone();
          return;
        }
        var pid = Number(missing[mi++]);
        var rowDeal = null;
        for (var rj = 0; rj < withId.length; rj++) {
          if (Number(withId[rj].PRODUCT_ID) === pid) {
            rowDeal = withId[rj];
            break;
          }
        }
        if (!rowDeal || !rowDeal._row) {
          runNext();
          return;
        }
        var Mloc = window.PRODUCTROW_FIELD_MAP || {};
        var code = stripHtml(unwrapBxValue(rowHint(rowDeal, 'CODE') || pickFirst(rowDeal._row, Mloc.CODE || []) || '')).trim();
        if (!code) code = stripHtml(String(rowDeal.NAME || '')).trim();
        var xmlId = stripHtml(unwrapBxValue(rowHint(rowDeal, 'XML_ID') || pickFirst(rowDeal._row, Mloc.XML_ID || []) || '')).trim();

        runFiltersChain(pid, rowDeal, code, xmlId, runNext);
      }

      runNext();
    }

    /** Catálogo traz detailText; crm.product.get define DESCRIPTION (prioridade na merge). */
    function enrichDescriptionsFromCatalog(ids, onDone) {
      var pending = [];
      (ids || []).forEach(function (id) {
        var n = Number(id);
        if (n && productById[n]) pending.push(n);
      });
      if (!pending.length) {
        if (onDone) onDone();
        return;
      }
      var CHUNK = 45;
      var pos = 0;
      function runChunk() {
        if (pos >= pending.length) {
          if (onDone) onDone();
          return;
        }
        var chunk = pending.slice(pos, pos + CHUNK);
        pos += CHUNK;
        var cmds = {};
        chunk.forEach(function (pid, i) {
          cmds['enrPid' + i] = ['catalog.product.get', { id: pid }];
        });
        BX24.callBatch(cmds, function (batch) {
          var needCrm = [];
          chunk.forEach(function (pid, i) {
            var pk = Number(pid);
            var ex = productById[pk];
            var r = batch['enrPid' + i];
            var err = r && r.error && (typeof r.error === 'function' ? r.error() : r.error);

            if (r && !err) {
              var d = typeof r.data === 'function' ? r.data() : r.data;
              var rawCat = d && d.result !== undefined ? d.result : d;
              var inner = rawCat && typeof rawCat === 'object' && rawCat.product ? rawCat.product : rawCat;
              var desc = extractProductDescriptionDeep(inner || rawCat || {});
              var dtxt = '';

              if (inner && typeof inner === 'object') {
                dtxt = String(
                  stripHtml(
                    String(
                      (typeof window.unwrapBxValue === 'function'
                        ? window.unwrapBxValue(inner.detailText || inner.DETAIL_TEXT || inner.detail_text || '')
                        : inner.detailText || inner.DETAIL_TEXT || inner.detail_text || '') || ''
                    ).trim()
                  )
                ).trim();
              }

              console.log('catalog.product.get PRODUCT_ID:', pk);
              console.log('catalog desc:', desc);
              console.log('catalog dtxt:', dtxt);

              if (ex) {
                mergeDescriptionIntoEntry(ex, desc, true);
                if (dtxt) {
                  ex.detailText = dtxt;
                  ex.DETAIL_TEXT = dtxt;
                  if (!String(ex.DESCRIPTION || '').trim()) ex.DESCRIPTION = dtxt;
                }
                productById[pk] = ex;
              }
            } else {
              console.log('catalog erro PRODUCT_ID:', pk, err);
              if (typeof logBuscaProdutos === 'function') {
                logBuscaProdutos('catalog.product.get (descrição) erro', {
                  PRODUCT_ID: pk,
                  err: err ? String(err()) : 'sem resposta',
                });
              }
              if (needCrm.indexOf(pk) === -1) needCrm.push(pk);
            }

            var anyItem = productById[pk];
            console.log('item após catálogo:', anyItem);

            if (anyItem && !String(anyItem.DESCRIPTION || '').trim() && needCrm.indexOf(pk) === -1) {
              needCrm.push(pk);
            }
          });

          console.log('needCrm antes do fallback:', needCrm);
          console.log('items antes do fallback CRM:', chunk.map(function (cid) {
            var p = productById[Number(cid)];
            if (!p) {
              return {
                PRODUCT_ID: Number(cid),
                NAME: null,
                DESCRIPTION: null,
                DETAIL_TEXT: null,
                detailText: null,
                _missing: true
              };
            }
            return {
              PRODUCT_ID: p.ID,
              NAME: p.NAME,
              DESCRIPTION: p.DESCRIPTION,
              DETAIL_TEXT: p.DETAIL_TEXT,
              detailText: p.detailText
            };
          }));

          if (!needCrm.length) {
            runChunk();
            return;
          }
          var ccmds = {};
          needCrm.forEach(function (id, j) {
            ccmds['crmDesc' + j] = ['crm.product.get', { id: id }];
          });

          BX24.callBatch(ccmds, function (cbatch) {
            needCrm.forEach(function (id, j) {
              var cr = cbatch['crmDesc' + j];
              var cerr = cr && cr.error && (typeof cr.error === 'function' ? cr.error() : cr.error);
              if (!cr || cerr) return;

              var pr = typeof cr.data === 'function' ? cr.data() : cr.data;
              var rawCrm = pr && pr.result !== undefined ? pr.result : pr;

              console.log('crm.product.get bruto:', pr);
              console.log('crm.product.get rawCrm:', rawCrm);
              console.log('crm.product.get DESCRIPTION:', rawCrm && rawCrm.DESCRIPTION);

              var d2 = extractProductDescriptionDeep(rawCrm || {});
              console.log('descrição extraída:', d2);
              var ex2 = productById[id];
              if (ex2 && mergeDescriptionIntoEntry(ex2, d2, false)) {
                productById[id] = ex2;
              }
              console.log('item após CRM:', productById[id]);
            });
            runChunk();
          });
        });
      }
      runChunk();
    }

    // ── Executar fluxo completo ──
    // 1) crm.product.get → 2) catalog.product.get (falhos) →
    // 3) resolver pais de variações → 4) crm.product.list (@ID) → 5) órfãos por CODE/XML_ID →
    // 6) catalog.product.get (todos) para detailText; crm.product.get reforça DESCRIPTION
    fetchFromCrm(allIds, function(crmFailed) {
      fetchFromCatalog(crmFailed, function(catFailed, withParent) {
        resolveParentProducts(withParent || [], function() {
          // Sempre mesclar crm.product.list: crm.product.get costuma trazer só parte das PROPERTY_*.
          // Antes só chamávamos a lista quando faltavam 319/321/175/323 — se 321 (tipo) vinha preenchido,
          // custo (179), venda (181), fornecedor (327) e SKU (319) ficavam vazios na UI.
          fetchFromCrmList(allIds, function() {
            resolveMissingFromDealRow(allIds, function() {
              enrichDescriptionsFromCatalog(allIds, function () {
                finish();
              });
            });
          });
        });
      });
    });
  });
}
window.loadProducts = loadProducts;

// =============================
// CALCS
// =============================
function calcLucroEMargem_fromCostSale(cost, sale, ebRate) {
  const costVal = Number(cost) || 0;
  const saleVal = Number(sale) || 0;
  const rate = typeof ebRate === 'number' && !Number.isNaN(ebRate) ? ebRate : getEbRateNaoIsento();

  if (costVal <= 0 || saleVal <= 0) {
    return { lucro: 0, empresaBruta: 0, empresaLiquida: 0, margemPercent: 0 };
  }

  const fator = saleVal / costVal;

  if (fator < getMinFactor()) {
    return { lucro: saleVal - costVal, empresaBruta: 0, empresaLiquida: 0, margemPercent: 0 };
  }

  const lucro = saleVal - costVal;
  const empresaBruta = lucro * rate;
  const empresaLiquida = lucro - empresaBruta;
  const margemPercent = (empresaLiquida / saleVal) * 100;

  return { lucro, empresaBruta, empresaLiquida, margemPercent };
}

function getCommissionRateByMargin(m) {
  const margem = Number(m) || 0;
  const c = getProductLogicConfig();
  const bands = c && Array.isArray(c.commissionBands) && c.commissionBands.length > 0 ? c.commissionBands : null;
  if (bands) {
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i];
      if (!b || typeof b !== 'object') continue;
      const min = Number(b.min);
      const rp = Number(b.ratePercent);
      if (Number.isNaN(min) || Number.isNaN(rp)) continue;
      if (margem < min) continue;
      const mx = b.max;
      if (mx == null || mx === '') {
        return rp;
      }
      const maxN = Number(mx);
      if (Number.isNaN(maxN)) continue;
      if (margem <= maxN) return rp;
    }
    return 0;
  }
  if (margem >= 10 && margem <= 12.99) return 0.7;
  if (margem >= 13 && margem <= 13.99) return 1.5;
  if (margem >= 14 && margem <= 14.99) return 2.1;
  if (margem >= 15 && margem <= 16.99) return 2.4;
  if (margem >= 17) return 2.7;
  return 0;
}

function calcCommission_fromMarginSale(margemPercent, saleVal) {
  const ratePercent = getCommissionRateByMargin(margemPercent);
  const sale = Number(saleVal) || 0;
  const commissionValue = sale * (ratePercent / 100);
  return { ratePercent, commissionValue };
}

// =============================
// RENDER PRODUCTS
// =============================
function renderProductList(products) {
  const S = window.AppState || (window.AppState = {});
  S.SELECTED_PRODUCTS = S.SELECTED_PRODUCTS || {};

  const escapeHtmlWithBreaks = (str) => escapeHtml(str).replace(/\n/g, '<br>');

  let html = ''
    + '<div class="product-list-visual">'
    + '<div class="product-table-wrapper">'
    + '<table class="product-table">'
    + '<thead>'
    + '<tr>'
    + '<th class="col-toggle"></th>'
    + '<th class="col-desc col-desc--sku-pn"><div class="prod-sku-pn prod-sku-pn--thead" aria-hidden="true">'
    + '<span class="prod-sku-pn__th">SKU</span><span class="prod-sku-pn__th">Part number</span>'
    + '</div></th>'
    + '<th class="col-qtd">Qtd</th>'
    + '<th class="col-moeda">Moeda</th>'
    + '<th class="col-custo">Custo</th>'
    + '<th class="col-fator">Fator</th>'
    + '<th class="col-sale">Venda</th>'
    + '<th class="col-margem">Margem (%)</th>'
    + '<th class="col-comissao">Comissão</th>'
    + '</tr>'
    + '</thead>'
    + '<tbody>';

  const onlyProducts = (products || []).filter(function (p) {
    if (!window.EXCLUDE_SERVICES) return true;
    return inferItemTypeFromProduct(p) !== 'SRV';
  });

  const M = window.PRODUCTROW_FIELD_MAP || {};
  const getDisplaySku = function (prod, sel) {
    const v = stripHtml((sel && sel.SKU) || prod.SKU || pickFirst(prod, M.SKU) || prod.PRODUCT_XML_ID || prod.productXmlId || prod.xmlId || prod.XML_ID || prod.UF_SKU || prod.UF_CRM_SKU || prod.PROPERTY_319 || '').trim();
    return v || '—';
  };
  const getDisplayOrigin = function (prod, sel) {
    const v = stripHtml((sel && sel.ORIGIN) || prod.ORIGIN || pickFirst(prod, M.ORIGIN) || prod.ORIGEM || prod.UF_ORIGIN || prod.UF_ORIGEM || prod.UF_CRM_ORIGIN || prod.UF_CRM_ORIGEM || prod.PROPERTY_323 || '').trim();
    return v || '—';
  };
  const getDisplayFornecedor = function (prod, sel) {
    // Priorizar a linha do ALL_PRODUCTS (hidratação atualiza ela primeiro); SELECTED_PRODUCTS pode ficar com ID antigo.
    const raw =
      prod.FORNECEDOR_LABEL ||
      prod.PROPERTY_327 ||
      (sel && sel.FORNECEDOR_LABEL) ||
      (sel && sel.PROPERTY_327) ||
      pickFirst(prod, M.FORNECEDOR) ||
      (sel && pickFirst(sel, M.FORNECEDOR)) ||
      '';
    const fromObj = extractCatalogListDisplay(raw);
    const flat = stripHtml((fromObj || unwrapBxValue(raw) || '')).trim();
    const v = resolveFornecedorLabel(flat);
    return v || '—';
  };

  // SELECTED_PRODUCTS usa PRODUCT_ID (catálogo) ao carregar versão; linhas do negócio usam ID da linha.
  function getSelectedProductEntry(row) {
    const map = S.SELECTED_PRODUCTS || {};
    const g = window.SELECTED_PRODUCTS || {};
    const keys = [];
    if (row.ID != null && row.ID !== '') keys.push(row.ID);
    if (row.PRODUCT_ID != null && row.PRODUCT_ID !== '') keys.push(row.PRODUCT_ID);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (map[k]) return map[k];
      if (g[k]) return g[k];
      const ks = String(k);
      if (map[ks]) return map[ks];
      if (g[ks]) return g[ks];
    }
    return null;
  }

  if (!onlyProducts.length) {
    const hadAny = !!(products && products.length);
    const emptyMsg = hadAny
      ? "Nenhum item corresponde ao filtro. Limpe ou ajuste o campo de busca."
      : "Nenhuma linha de produto (hardware/software/licença) neste negócio.";
    html +=
      '<tr><td colspan="9" style="padding:20px;">' +
      '<div class="empty-state-box" style="margin:0;text-align:center;">' +
      '<div class="empty-state-box__icon" aria-hidden="true">' +
      (hadAny ? "🔍" : "📦") +
      "</div>" +
      "<p>" +
      escapeHtml(emptyMsg) +
      "</p>" +
      "</div></td></tr>";
  } else onlyProducts.forEach(function (p) {
    const selected = getSelectedProductEntry(p);

    const currVal = 'BRL';

    const sku = getDisplaySku(p, selected);
    const part = getDisplayPartNumberForRow(p, selected);
    const displayNameForDesc = stripHtml((selected && selected.NAME) || p.NAME || '').trim();

    var srcDescStep3 = Object.assign({}, p, selected || {});
    var descCatalog = '';
    if (typeof mergeProductDescriptionFromBitrix === 'function') {
      descCatalog = String(mergeProductDescriptionFromBitrix(srcDescStep3) || '').trim();
    }
    if (!descCatalog && typeof extractProductDescriptionDeep === 'function') {
      descCatalog = String(extractProductDescriptionDeep(srcDescStep3) || '').trim();
    }
    if (!descCatalog) {
      descCatalog = stripHtml(
        (selected && selected.DESCRIPTION && String(selected.DESCRIPTION).trim()) ||
          (p.DESCRIPTION && String(p.DESCRIPTION).trim()) ||
          ''
      ).trim();
    }
    descCatalog = stripDescriptionIfSameAsRefStrings(descCatalog, [part, sku, displayNameForDesc]);

    const ncm = stripHtml((selected && selected.NCM) || p.NCM || '').trim();
    const origem = getDisplayOrigin(p, selected);
    const fornecedorTxt = getDisplayFornecedor(p, selected);

    const qty = selected ? normalizeNumber(selected.QUANTITY) : (normalizeNumber(p.QUANTITY) || 1);

    const custo = selected ? normalizeNumber(selected.COST) : (normalizeNumber(p.COST) || 0);

    let fator = getDefaultFactor();
    let venda = custo * fator;
    if (!selected && (p.PRICE || p.SALE)) {
      venda = normalizeNumber(p.PRICE || p.SALE);
      if (custo > 0) fator = venda / custo;
    }

    if (selected) {
      if (selected.LOADED_FROM_VERSION && selected.SALE) {
        venda = normalizeNumber(selected.SALE);
        const savedFactor = normalizeNumber(selected.FACTOR);
        if (custo > 0) fator = venda / custo;
        else fator = (savedFactor > 0 ? savedFactor : getDefaultFactor());
        if (fator < getMinFactor()) fator = getMinFactor();
      } else {
        const fatorBase = normalizeNumber(selected.FACTOR);
        fator = (fatorBase > 0 ? fatorBase : getDefaultFactor());
        venda = custo * fator;
        if (selected.SALE) venda = normalizeNumber(selected.SALE);
      }
    }

    const ebRate = getEbRateByClient();
    const calc = calcLucroEMargem_fromCostSale(custo, venda, ebRate);
    const marginUsada = calc.margemPercent;

    const com = calcCommission_fromMarginSale(marginUsada, venda);
    const ratePercent = com.ratePercent;
    const commissionValue = com.commissionValue;

    const rowClass = 'product-row is-selected';

    const loadedFromVersion = selected && selected.LOADED_FROM_VERSION === true;
    const isExpanded = loadedFromVersion;
    const toggleButtonText = isExpanded ? '–' : '+';
    const detailsDisplay = isExpanded ? '' : 'none';
    const ariaExpanded = isExpanded ? 'true' : 'false';

    html += ''
      + '<tr class="' + rowClass + '" data-row="' + p.ID + '">'
      + '<td class="col-toggle">'
      + '<button type="button" class="row-toggle" data-toggle-row="' + p.ID + '" aria-expanded="' + ariaExpanded + '">' + toggleButtonText + '</button>'
      + '</td>'
      + '<td class="col-desc col-desc--sku-pn">'
      + '<div class="prod-block">'
      + '<div class="prod-sku-pn" role="group" aria-label="SKU e Part number">'
      + '<div class="prod-sku-pn__col">'
      + '<div class="prod-sku-pn__label">SKU</div>'
      + '<div class="prod-sku-pn__value">' + escapeHtml(sku || '—') + '</div>'
      + '</div>'
      + '<div class="prod-sku-pn__col">'
      + '<div class="prod-sku-pn__label">Part number</div>'
      + '<div class="prod-sku-pn__value">' + escapeHtml(part || '—') + '</div>'
      + '</div>'
      + '</div>'
      + '</div>'
      + '</td>'
      + '<td class="col-qtd">'
      + '<input class="prod-input" type="number" min="1" value="' + qty + '" data-qty-for="' + p.ID + '">'
      + '</td>'
      + '<td class="col-moeda">BRL<input type="hidden" data-currency-for="' + p.ID + '" value="BRL"></td>'
      + '<td class="col-custo">'
      + '<input class="prod-input" type="text" value="' + formatByCurrency(custo, currVal) + '" data-cost-for="' + p.ID + '">'
      + '</td>'
      + '<td class="col-fator">'
      + '<input class="prod-input" type="number" min="' + getMinFactor() + '" step="0.01" value="' + fator.toFixed(3) + '" data-factor-for="' + p.ID + '">'
      + '</td>'
      + '<td class="col-sale">'
      + '<input class="prod-input" type="text" value="' + formatByCurrency(venda, currVal) + '" data-sale-for="' + p.ID + '">'
      + '</td>'
      + '<td class="col-margem">'
      + '<input class="prod-input" type="text"'
      + ' value="' + marginUsada.toFixed(2) + '"'
      + ' data-margin-isento-for="' + p.ID + '"'
      + ' data-margin-nao-isento-for="' + p.ID + '"'
      + ' data-margin-isento-val="' + marginUsada.toFixed(2) + '"'
      + ' data-margin-nao-isento-val="' + marginUsada.toFixed(2) + '"'
      + ' readonly>'
      + '</td>'
      + '<td class="col-comissao">'
      + '<input class="prod-input" type="text" value="' + formatByCurrency(commissionValue, currVal) + '"'
      + ' title="Comissão ' + ratePercent.toFixed(1) + '%" data-commission-for="' + p.ID + '" readonly>'
      + '</td>'
      + '</tr>'

      + '<tr class="details-row" data-details="' + p.ID + '" style="display:' + detailsDisplay + ';">'
      + '<td colspan="9">'
      + '<div class="details-panel details-panel--auto">'

      + '<div class="details-box details-box--sm">'
      + '<div class="details-label">SKU</div>'
      + '<div class="details-value">' + escapeHtml(sku || '—') + '</div>'
      + '</div>'

      + '<div class="details-box details-box--sm">'
      + '<div class="details-label">Part number</div>'
      + '<div class="details-value">' + escapeHtml(part || '—') + '</div>'
      + '</div>'

      + '<div class="details-box details-box--desc">'
      + '<div class="details-label">Descrição</div>'
      + '<div class="details-value">' + (descCatalog ? escapeHtmlWithBreaks(descCatalog) : '—') + '</div>'
      + '</div>'

      + '<div class="details-box details-box--sm">'
      + '<div class="details-label">NCM</div>'
      + '<div class="details-value">' + escapeHtml(ncm || '—') + '</div>'
      + '</div>'

      + '<div class="details-box details-box--sm">'
      + '<div class="details-label">Origem</div>'
      + '<div class="details-value">' + escapeHtml(origem || '—') + '</div>'
      + '</div>'

      + '<div class="details-box details-box--fornecedor">'
      + '<div class="details-label">Fornecedor</div>'
      + '<div class="details-value">' + escapeHtml(fornecedorTxt || '—') + '</div>'
      + '</div>'

      + '</div>'
      + '</td>'
      + '</tr>';
  });

  html += '</tbody></table></div></div>';

  const container = document.getElementById('product-container');
  if (container) container.innerHTML = html;

  fetchFornecedorCatalogEnumIfNeeded();

  // --------- DROPDOWN TOGGLE ---------
  document.querySelectorAll('[data-toggle-row]').forEach(function (btn) {
    const id = btn.getAttribute('data-toggle-row');
    const details = document.querySelector('[data-details="' + id + '"]');

    if (details && btn.getAttribute('aria-expanded') === 'true') details.style.display = '';

    btn.addEventListener('click', function () {
      if (!details) return;
      const isOpen = details.style.display !== 'none';
      details.style.display = isOpen ? 'none' : '';
      this.textContent = isOpen ? '+' : '–';
      this.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
    });
  });

  // --------- LISTENERS ---------
  document.querySelectorAll('[data-cost-for]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      const id = this.getAttribute('data-cost-for');
      recalcFromCostOrFactor(id);
      syncProductRowFromInputs(id, true);
    });

    inp.addEventListener('blur', function () {
      const id = this.getAttribute('data-cost-for');
      const currSel = document.querySelector('[data-currency-for="' + id + '"]');
      const currVal = currSel ? currSel.value : 'BRL';
      const num = normalizeNumber(this.value);
      this.value = formatByCurrency(num, currVal);
    });
  });

  document.querySelectorAll('[data-factor-for]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      const id = this.getAttribute('data-factor-for');
      recalcFromCostOrFactor(id);
      syncProductRowFromInputs(id, true);
    });
  });

  document.querySelectorAll('[data-sale-for]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      const id = this.getAttribute('data-sale-for');
      recalcFromSale(id);
      syncProductRowFromInputs(id, true);
    });

    inp.addEventListener('blur', function () {
      const id = this.getAttribute('data-sale-for');
      const currSel = document.querySelector('[data-currency-for="' + id + '"]');
      const currVal = currSel ? currSel.value : 'BRL';
      const num = normalizeNumber(this.value);
      this.value = formatByCurrency(num, currVal);
    });
  });

  document.querySelectorAll('[data-qty-for],[data-currency-for]').forEach(function (inp) {
    const handler = function () {
      const id = this.getAttribute('data-qty-for')
        || this.getAttribute('data-currency-for');

      if (this.hasAttribute('data-currency-for')) {
        const currVal = this.value;

        const costInput = document.querySelector('[data-cost-for="' + id + '"]');
        const saleInput = document.querySelector('[data-sale-for="' + id + '"]');
        const commInput = document.querySelector('[data-commission-for="' + id + '"]');

        if (costInput) {
          const costNum = normalizeNumber(costInput.value);
          costInput.value = formatByCurrency(costNum, currVal);
        }
        if (saleInput) {
          const saleNum = normalizeNumber(saleInput.value);
          saleInput.value = formatByCurrency(saleNum, currVal);
        }
        if (commInput) {
          const commNum = normalizeNumber(commInput.value);
          commInput.value = formatByCurrency(commNum, currVal);
        }
      }

      if (this.hasAttribute('data-currency-for') || this.hasAttribute('data-qty-for')) {
        recalcFromCostOrFactor(id);
      }

      syncProductRowFromInputs(id, true);
    };

    inp.addEventListener('input', handler);
    inp.addEventListener('change', handler);
  });

  const allowedIds = new Set(onlyProducts.map(function (p) { return String(p.ID); }));
  Object.keys(S.SELECTED_PRODUCTS).forEach(function (k) {
    if (!allowedIds.has(String(k))) {
      delete S.SELECTED_PRODUCTS[k];
      if (window.SELECTED_PRODUCTS) delete window.SELECTED_PRODUCTS[k];
    }
  });
  onlyProducts.forEach(function (p) {
    syncProductRowFromInputs(p.ID, true);
  });
}

// =============================
// RECALCS
// =============================
function recalcFromCostOrFactor(id) {
  const costInput = document.querySelector('[data-cost-for="' + id + '"]');
  const factorInput = document.querySelector('[data-factor-for="' + id + '"]');
  if (!costInput || !factorInput) return;

  const costVal = normalizeNumber(costInput.value);
  const factorVal = normalizeNumber(factorInput.value || getDefaultFactor());

  const currSel = document.querySelector('[data-currency-for="' + id + '"]');
  const currVal = currSel ? currSel.value : 'BRL';

  const saleVal = costVal * (factorVal || getDefaultFactor());

  const ebRate = getEbRateByClient();
  const calc = calcLucroEMargem_fromCostSale(costVal, saleVal, ebRate);
  const margem = calc.margemPercent;

  const com = calcCommission_fromMarginSale(margem, saleVal);
  const ratePercent = com.ratePercent;
  const commissionValue = com.commissionValue;

  const saleInput = document.querySelector('[data-sale-for="' + id + '"]');
  const marginInput = document.querySelector('[data-margin-isento-for="' + id + '"]');
  const commissionInput = document.querySelector('[data-commission-for="' + id + '"]');

  if (saleInput) saleInput.value = formatByCurrency(saleVal, currVal);

  if (marginInput) {
    marginInput.dataset.marginIsentoVal = margem.toFixed(2);
    marginInput.dataset.marginNaoIsentoVal = margem.toFixed(2);
    marginInput.value = margem.toFixed(2);
  }

  if (commissionInput) {
    commissionInput.value = formatByCurrency(commissionValue, currVal);
    commissionInput.title = 'Comissão ' + ratePercent.toFixed(1) + '%';
  }
}

function recalcFromSale(id) {
  const costInput = document.querySelector('[data-cost-for="' + id + '"]');
  const saleInput = document.querySelector('[data-sale-for="' + id + '"]');
  if (!costInput || !saleInput) return;

  const costVal = normalizeNumber(costInput.value);
  const saleVal = normalizeNumber(saleInput.value);

  const currSel = document.querySelector('[data-currency-for="' + id + '"]');
  const currVal = currSel ? currSel.value : 'BRL';

  const ebRate = getEbRateByClient();
  const calc = calcLucroEMargem_fromCostSale(costVal, saleVal, ebRate);
  const margem = calc.margemPercent;

  const com = calcCommission_fromMarginSale(margem, saleVal);
  const ratePercent = com.ratePercent;
  const commissionValue = com.commissionValue;

  const marginInput = document.querySelector('[data-margin-isento-for="' + id + '"]');
  const commissionInput = document.querySelector('[data-commission-for="' + id + '"]');

  saleInput.value = formatByCurrency(saleVal, currVal);

  if (marginInput) {
    marginInput.dataset.marginIsentoVal = margem.toFixed(2);
    marginInput.dataset.marginNaoIsentoVal = margem.toFixed(2);
    marginInput.value = margem.toFixed(2);
  }

  if (commissionInput) {
    commissionInput.value = formatByCurrency(commissionValue, currVal);
    commissionInput.title = 'Comissão ' + ratePercent.toFixed(1) + '%';
  }
}

// =============================
// SYNC SELECTED
// =============================
function syncProductRowFromInputs(id, checked) {
  const S = window.AppState || (window.AppState = {});
  S.SELECTED_PRODUCTS = S.SELECTED_PRODUCTS || {};
  if (!window.SELECTED_PRODUCTS) window.SELECTED_PRODUCTS = {};

  const product = (S.ALL_PRODUCTS || []).find(function (x) { return x.ID == id; });
  if (!product) return;

  const costVal = normalizeNumber((document.querySelector('[data-cost-for="' + id + '"]') || {}).value);
  const factorVal = normalizeNumber((document.querySelector('[data-factor-for="' + id + '"]') || {}).value || getDefaultFactor());
  const saleInputVal = (document.querySelector('[data-sale-for="' + id + '"]') || {}).value;
  const saleVal = normalizeNumber(saleInputVal)
    || normalizeNumber(product.PRICE || product.SALE)
    || (costVal * (factorVal || getDefaultFactor()));

  const marginInput = document.querySelector('[data-margin-isento-for="' + id + '"]');
  let marginVal = '0';
  if (marginInput) marginVal = marginInput.value || marginInput.dataset.marginIsentoVal || '0';

  const qtyVal = normalizeNumber((document.querySelector('[data-qty-for="' + id + '"]') || {}).value || '1');
  const margemNum = Number(marginVal) || 0;
  const com = calcCommission_fromMarginSale(margemNum, saleVal);
  const ratePercent = com.ratePercent;
  const commissionValue = com.commissionValue;

  if (checked) {
    const cf = window.PRODUCT_CUSTOM_FIELDS || {};
    const M = window.PRODUCTROW_FIELD_MAP || {};
    const itemType = inferItemTypeFromProduct(product);
    // Fallback: dados podem estar em SELECTED_PRODUCTS[PRODUCT_ID] quando carregado de versão/deal
    const selectedByProductId = product.PRODUCT_ID ? (S.SELECTED_PRODUCTS[product.PRODUCT_ID] || (window.SELECTED_PRODUCTS && window.SELECTED_PRODUCTS[product.PRODUCT_ID])) : null;

    // Mesma lógica de getDisplaySku/getDisplayOrigin - inclui pickFirst e PROPERTY_319/323 (objetos Bitrix)
    const skuRaw = product.SKU || (selectedByProductId && selectedByProductId.SKU) || pickFirst(product, M.SKU) || (cf.SKU && product[cf.SKU]) || product.PRODUCT_XML_ID || product.productXmlId || product.xmlId || product.PROPERTY_319 || product.UF_SKU || product.UF_CRM_SKU;
    const originRaw = product.ORIGIN || (selectedByProductId && selectedByProductId.ORIGIN) || pickFirst(product, M.ORIGIN) || (cf.ORIGIN && product[cf.ORIGIN]) || product.ORIGEM || product.PROPERTY_323 || product.UF_ORIGIN || product.UF_ORIGEM || product.UF_CRM_ORIGIN || product.UF_CRM_ORIGEM;
    const ncmRaw = product.NCM || (selectedByProductId && selectedByProductId.NCM) || (cf.NCM && product[cf.NCM]) || product.UF_NCM || product.UF_CRM_NCM;
    const fornecedorRaw =
      product.FORNECEDOR_LABEL ||
      (selectedByProductId && selectedByProductId.FORNECEDOR_LABEL) ||
      product.PROPERTY_327 ||
      (cf.FORNECEDOR && product[cf.FORNECEDOR]) ||
      pickFirst(product, M.FORNECEDOR) ||
      "";

    var catalogPid =
      product.PRODUCT_ID != null && product.PRODUCT_ID !== ''
        ? Number(product.PRODUCT_ID)
        : NaN;
    if (!catalogPid || catalogPid <= 0) {
      catalogPid =
        selectedByProductId &&
        selectedByProductId.PRODUCT_ID != null &&
        selectedByProductId.PRODUCT_ID !== ''
          ? Number(selectedByProductId.PRODUCT_ID)
          : NaN;
    }
    if (!catalogPid || catalogPid <= 0) catalogPid = null;

    const productData = {
      ID: id,
      PRODUCT_ID: catalogPid,
      NAME: stripHtml(product.NAME || product.DESCRIPTION || ''),

      PRICE: saleVal,
      SALE: saleVal,
      CURRENCY_ID: 'BRL',
      QUANTITY: qtyVal,

      COST: costVal,
      FACTOR: factorVal,

      MARGEM: marginVal,
      MARGIN: marginVal,
      MARGEM_ISENTO: marginVal,
      MARGEM_NAO_ISENTO: marginVal,

      EB_RATE: getEbRateByClient(),

      COMMISSION_RATE: ratePercent,
      COMMISSION: commissionValue,

      GROUP: '',
      ITEM_TYPE: itemType,

      SKU: stripHtml(unwrapBxValue(skuRaw || '')).trim(),
      PARTNUMBER: stripHtml(product.PARTNUMBER || ''),
      PARTNUMBER_TYPE: stripHtml(product.PARTNUMBER_TYPE || ''),
      NCM: stripHtml(unwrapBxValue(ncmRaw || '')).trim(),
      ORIGIN: stripHtml(unwrapBxValue(originRaw || '')).trim(),
      FORNECEDOR_LABEL: resolveFornecedorLabel(
        stripHtml(
          extractCatalogListDisplay(fornecedorRaw) || unwrapBxValue(fornecedorRaw || '')
        ).trim()
      ),
      PROPERTY_327: resolveFornecedorLabel(
        stripHtml(
          extractCatalogListDisplay(fornecedorRaw) || unwrapBxValue(fornecedorRaw || '')
        ).trim()
      )
    };

    S.SELECTED_PRODUCTS[id] = productData;
    window.SELECTED_PRODUCTS[id] = productData;
  } else {
    delete S.SELECTED_PRODUCTS[id];
    delete window.SELECTED_PRODUCTS[id];
  }

  if (typeof window.emitAppChange === 'function') window.emitAppChange('products');
}

/**
 * Tabela somente leitura no mesmo layout do passo 3 (produtos) — usada na revisão final.
 * @param {Array<{id:string,isService:boolean,ref:object}>} items
 */
window.buildReviewStep3ProductTableBlock = function (items, title, totalsLabel) {
  var totalBRL = 0;
  var bodyHtml = '';
  var S = window.AppState || {};
  var all = S.ALL_PRODUCTS || window.ALL_PRODUCTS || [];
  var currVal = 'BRL';

  function findCatalogRow(r) {
    var pid = r.PRODUCT_ID;
    var lineId = r.ID;
    for (var i = 0; i < all.length; i++) {
      var row = all[i];
      if (!row) continue;
      if (pid != null && pid !== '' && String(row.PRODUCT_ID) === String(pid)) return row;
      if (lineId != null && lineId !== '' && String(row.ID) === String(lineId)) return row;
    }
    return null;
  }

  var M = window.PRODUCTROW_FIELD_MAP || {};
  function getDisplaySku(prod, sel) {
    var v = stripHtml((sel && sel.SKU) || prod.SKU || pickFirst(prod, M.SKU) || prod.PRODUCT_XML_ID || prod.productXmlId || prod.xmlId || prod.XML_ID || prod.UF_SKU || prod.UF_CRM_SKU || prod.PROPERTY_319 || '').trim();
    return v || '—';
  }
  function getDisplayOrigin(prod, sel) {
    var v = stripHtml((sel && sel.ORIGIN) || prod.ORIGIN || pickFirst(prod, M.ORIGIN) || prod.ORIGEM || prod.UF_ORIGIN || prod.UF_ORIGEM || prod.UF_CRM_ORIGIN || prod.UF_CRM_ORIGEM || prod.PROPERTY_323 || '').trim();
    return v || '—';
  }
  function getDisplayFornecedor(prod, sel) {
    var raw =
      prod.FORNECEDOR_LABEL ||
      prod.PROPERTY_327 ||
      (sel && sel.FORNECEDOR_LABEL) ||
      (sel && sel.PROPERTY_327) ||
      pickFirst(prod, M.FORNECEDOR) ||
      (sel && pickFirst(sel, M.FORNECEDOR)) ||
      '';
    var fromObj = extractCatalogListDisplay(raw);
    var flat = stripHtml((fromObj || unwrapBxValue(raw) || '')).trim();
    var v = resolveFornecedorLabel(flat);
    return v || '—';
  }

  var escapeHtmlWithBreaks = function (str) {
    return escapeHtml(str).replace(/\n/g, '<br>');
  };

  (items || []).forEach(function (it) {
    var r = it.ref || {};
    var catalog = findCatalogRow(r);
    var p = catalog || {};
    var selected = r;

    var sku = getDisplaySku(p, selected);
    var part = getDisplayPartNumberForRow(p, selected);
    var displayNameRev = stripHtml((selected && selected.NAME) || p.NAME || '').trim();

    var descSource = Object.assign({}, p, selected);
    var descCatalog = '';
    if (typeof mergeProductDescriptionFromBitrix === 'function') {
      descCatalog = String(mergeProductDescriptionFromBitrix(descSource) || '').trim();
    }
    if (!descCatalog && typeof extractProductDescriptionDeep === 'function') {
      descCatalog = String(extractProductDescriptionDeep(descSource) || '').trim();
    }
    if (!descCatalog) {
      descCatalog = stripHtml(
        (p.DESCRIPTION && String(p.DESCRIPTION).trim()) ||
          (selected && selected.DESCRIPTION && String(selected.DESCRIPTION).trim()) ||
          ''
      ).trim();
    }
    descCatalog = stripDescriptionIfSameAsRefStrings(descCatalog, [part, sku, displayNameRev]);

    var ncm = stripHtml((selected && selected.NCM) || p.NCM || '').trim();
    var origem = getDisplayOrigin(p, selected);
    var fornecedorTxt = getDisplayFornecedor(p, selected);

    var qty = normalizeNumber(selected.QUANTITY) || 1;
    var custo = normalizeNumber(selected.COST != null ? selected.COST : p.COST) || 0;

    var fator = getDefaultFactor();
    var venda = custo * fator;
    if (selected) {
      if (selected.LOADED_FROM_VERSION && selected.SALE) {
        venda = normalizeNumber(selected.SALE);
        var savedFactor = normalizeNumber(selected.FACTOR);
        if (custo > 0) fator = venda / custo;
        else fator = (savedFactor > 0 ? savedFactor : getDefaultFactor());
        if (fator < getMinFactor()) fator = getMinFactor();
      } else {
        var fatorBase = normalizeNumber(selected.FACTOR);
        fator = (fatorBase > 0 ? fatorBase : getDefaultFactor());
        venda = custo * fator;
        if (selected.SALE) venda = normalizeNumber(selected.SALE);
      }
    }

    var ebRate = getEbRateByClient();
    var calc = calcLucroEMargem_fromCostSale(custo, venda, ebRate);
    var marginUsada = calc.margemPercent;
    var com = calcCommission_fromMarginSale(marginUsada, venda);
    var ratePercent = com.ratePercent;
    var commissionValue = com.commissionValue;

    var rowId = String(p.ID || r.ID || r.PRODUCT_ID || it.id || '').replace(/"/g, '');
    var loadedFromVersion = selected && selected.LOADED_FROM_VERSION === true;
    var isExpanded = loadedFromVersion;
    var toggleBtn = isExpanded ? '–' : '+';
    var detailsStyleAttr = isExpanded ? '' : ' style="display:none;"';
    totalBRL += venda * qty;

    bodyHtml +=
      '<tr class="product-row is-selected review-readonly">' +
      '<td class="col-toggle">' +
      '<button type="button" class="row-toggle" data-review-toggle-row="' + escapeHtml(rowId) + '" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' + toggleBtn + '</button>' +
      '</td>' +
      '<td class="col-desc col-desc--sku-pn">' +
      '<div class="prod-block">' +
      '<div class="prod-sku-pn" role="group" aria-label="SKU e Part number">' +
      '<div class="prod-sku-pn__col">' +
      '<div class="prod-sku-pn__label">SKU</div>' +
      '<div class="prod-sku-pn__value">' + escapeHtml(sku || '—') + '</div>' +
      '</div>' +
      '<div class="prod-sku-pn__col">' +
      '<div class="prod-sku-pn__label">Part number</div>' +
      '<div class="prod-sku-pn__value">' + escapeHtml(part || '—') + '</div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</td>' +
      '<td class="col-qtd"><span class="review-cell-value">' + escapeHtml(String(qty)) + '</span></td>' +
      '<td class="col-moeda">' + escapeHtml(currVal) + '</td>' +
      '<td class="col-custo"><span class="review-cell-value">' + escapeHtml(formatByCurrency(custo, currVal)) + '</span></td>' +
      '<td class="col-fator"><span class="review-cell-value">' + escapeHtml(fator.toFixed(3)) + '</span></td>' +
      '<td class="col-sale"><span class="review-cell-value">' + escapeHtml(formatByCurrency(venda, currVal)) + '</span></td>' +
      '<td class="col-margem"><span class="review-cell-value">' + escapeHtml(marginUsada.toFixed(2)) + '</span></td>' +
      '<td class="col-comissao"><span class="review-cell-value" title="Comissão ' + ratePercent.toFixed(1) + '%">' + escapeHtml(formatByCurrency(commissionValue, currVal)) + '</span></td>' +
      '</tr>' +
      '<tr class="details-row"' + detailsStyleAttr + ' data-review-details="' + escapeHtml(rowId) + '">' +
      '<td colspan="9">' +
      '<div class="details-panel details-panel--auto">' +
      '<div class="details-box details-box--sm">' +
      '<div class="details-label">SKU</div>' +
      '<div class="details-value">' + escapeHtml(sku || '—') + '</div>' +
      '</div>' +
      '<div class="details-box details-box--sm">' +
      '<div class="details-label">Part number</div>' +
      '<div class="details-value">' + escapeHtml(part || '—') + '</div>' +
      '</div>' +
      '<div class="details-box details-box--desc">' +
      '<div class="details-label">Descrição</div>' +
      '<div class="details-value">' + (descCatalog ? escapeHtmlWithBreaks(descCatalog) : '—') + '</div>' +
      '</div>' +
      '<div class="details-box details-box--sm">' +
      '<div class="details-label">NCM</div>' +
      '<div class="details-value">' + escapeHtml(ncm || '—') + '</div>' +
      '</div>' +
      '<div class="details-box details-box--sm">' +
      '<div class="details-label">Origem</div>' +
      '<div class="details-value">' + escapeHtml(origem || '—') + '</div>' +
      '</div>' +
      '<div class="details-box details-box--fornecedor">' +
      '<div class="details-label">Fornecedor</div>' +
      '<div class="details-value">' + escapeHtml(fornecedorTxt || '—') + '</div>' +
      '</div>' +
      '</div>' +
      '</td>' +
      '</tr>';
  });

  var thead =
    '<thead>' +
    '<tr>' +
    '<th class="col-toggle"></th>' +
    '<th class="col-desc col-desc--sku-pn"><div class="prod-sku-pn prod-sku-pn--thead" aria-hidden="true">' +
    '<span class="prod-sku-pn__th">SKU</span><span class="prod-sku-pn__th">Part number</span>' +
    '</div></th>' +
    '<th class="col-qtd">Qtd</th>' +
    '<th class="col-moeda">Moeda</th>' +
    '<th class="col-custo">Custo</th>' +
    '<th class="col-fator">Fator</th>' +
    '<th class="col-sale">Venda</th>' +
    '<th class="col-margem">Margem (%)</th>' +
    '<th class="col-comissao">Comissão</th>' +
    '</tr>' +
    '</thead>';

  var tbodyRows = bodyHtml ||
    ('<tr><td colspan="9" style="padding:10px;color:#777;">Nenhum item.</td></tr>');

  var moneyStr = formatByCurrency(Number(totalBRL) || 0, 'BRL');
  var footer = totalsLabel
    ? (
 '<div style="margin-top:10px;padding:10px 12px;background:#f5f6fb;border:1px solid #e2e6f3;border-radius:10px;' +
      'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-size:13px;">' +
      '<span style="font-weight:700;color:#111827;">' + escapeHtml(totalsLabel) + '</span>' +
      '<span style="color:#1e293b;font-weight:600;white-space:nowrap;">' + escapeHtml(moneyStr) + '</span>' +
      '</div>'
    )
    : '';

  var table =
    '<div class="review-step3-wrap" style="margin-top:14px;">' +
    '<div style="font-size:12px;font-weight:700;margin:8px 0;color:#111827;">' + escapeHtml(title || '') + '</div>' +
    '<div class="product-list-visual">' +
    '<div class="product-table-wrapper">' +
    '<table class="product-table">' +
    thead +
    '<tbody>' + tbodyRows + '</tbody>' +
    '</table></div></div>' +
    footer +
    '</div>';

  return { table: table, totalBRL: totalBRL };
};

window.renderStep3Products = function () {
  var S = window.AppState || {};
  var prods = (S.ALL_PRODUCTS && S.ALL_PRODUCTS.length) ? S.ALL_PRODUCTS : (window.ALL_PRODUCTS || []);
  if (prods.length) {
    var searchInp = document.getElementById("product-search");
    var q = searchInp ? searchInp.value : "";
    renderProductList(filterProductsBySearchQuery(prods, q));
  }
};

/**
 * Chamar após atualizar window.PRODUCT_LOGIC_CONFIG (ex.: outro separador grava o painel).
 * Recalcula comissão/EB na grelha do passo 3. A coluna "Margem (%)" vem de custo/venda/EB, não destas faixas.
 */
function refreshProductTableAfterConfigChange() {
  const step3 = document.getElementById('step-3');
  if (!step3 || (step3.classList && step3.classList.contains('step-hidden'))) return;
  const S = window.AppState;
  if (!S || !Array.isArray(S.ALL_PRODUCTS) || S.ALL_PRODUCTS.length === 0) return;
  const q = (document.getElementById('product-search') && document.getElementById('product-search').value) || '';
  renderProductList(filterProductsBySearchQuery(S.ALL_PRODUCTS, q));
  try {
    if (window.emitAppChange) window.emitAppChange('products');
  } catch (e) {}
}
window.refreshProductTableAfterConfigChange = refreshProductTableAfterConfigChange;