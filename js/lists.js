// js/lists.js

function loadListFields(cb){
  BX24.callMethod('lists.field.get',{ IBLOCK_TYPE_ID:'lists', IBLOCK_ID: LIST_ID }, function(res){
    if(res.error()){ 
      if(cb) cb(); 
      return; 
    }
    const fieldsObj = res.data();
    const map = {};
    const typeMap = {};
    const metaMap = {};

    for (const key in fieldsObj) {
      const f = fieldsObj[key];
      if (!f) continue;
      const fid = f.FIELD_ID || (f.ID != null && f.ID !== '' ? 'PROPERTY_' + String(f.ID) : null) ||
        (typeof key === 'string' && /^PROPERTY_\d+$/i.test(key) ? key : null);
      if (!fid) continue;

      map[fid] = fid;
      if (f.NAME) {
        map[f.NAME] = fid;
        map[normalizeVersionListFieldKey(f.NAME)] = fid;
      }
      const code = f.CODE || f.code || f.XML_ID || f.xmlId;
      if (code) {
        map[code] = fid;
        map[normalizeVersionListFieldKey(code)] = fid;
      }

      const tipo = f.TYPE || f.PROPERTY_TYPE || f.type || '';
      if (tipo) typeMap[fid] = String(tipo).toUpperCase();

      const multRaw = f.MULTIPLE != null ? f.MULTIPLE : f.multiple;
      metaMap[fid] = {
        multiple: String(multRaw || '').toUpperCase() === 'Y' || multRaw === true,
        userType: String(f.USER_TYPE || f.userType || '').toUpperCase(),
        propertyType: String(tipo || '').toUpperCase(),
        crmEntities: extractCrmEntitiesFromField(f),
      };
    }

    applyVersionListSemanticBindings(map, fieldsObj, typeMap);

    const hasLogical = function (logical) {
      return !!(map[logical] && typeof map[logical] === 'string');
    };
    if (!hasLogical('PROPOSTA_FILE') && !hasLogical('proposta_file')) {
      for (const key in fieldsObj) {
        const f = fieldsObj[key];
        if (!f) continue;
        const fid = f.FIELD_ID || (f.ID != null && f.ID !== '' ? 'PROPERTY_' + String(f.ID) : null);
        if (!fid) continue;
        const t = String(typeMap[fid] || '').toUpperCase();
        if (t !== 'F' && t !== 'DISK_FILE' && t.indexOf('FILE') === -1) continue;
        const blob = [
          normalizeVersionListFieldKey(f.NAME),
          normalizeVersionListFieldKey(f.CODE || f.code || ''),
        ].join(' ');
        if (blob.includes('PROPOSTA_FILE') || (blob.includes('PROPOSTA') && blob.includes('FILE'))) {
          map.PROPOSTA_FILE = fid;
          map.proposta_file = fid;
          break;
        }
      }
    }

    LIST_FIELD_CODES = map;
    window.LIST_FIELD_CODES = map;
    window.LIST_FIELD_TYPES = typeMap;
    window.LIST_FIELD_META = metaMap;

    if(cb) cb();
  });
}

/** Normaliza rótulo/código de campo de lista (acentos, espaços) */
function normalizeVersionListFieldKey(s) {
  return String(s || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .trim();
}

/**
 * Garante chaves semânticas (DEAL_ID, QUOTE_ID, VERSAO, …) mesmo quando o Bitrix
 * só traz NAME em português ("Negócio", "Proposta") ou CODE diferente de DEAL_ID.
 */
function applyVersionListSemanticBindings(map, fieldsObj, typeMap) {
  typeMap = typeMap || {};
  const isFileField = function (fid) {
    const t = String(typeMap[fid] || '').toUpperCase();
    return t === 'F' || t === 'DISK_FILE' || t.indexOf('FILE') !== -1;
  };

  const rows = [];
  for (const key in fieldsObj) {
    const f = fieldsObj[key];
    if (!f) continue;
    const fid = f.FIELD_ID || (f.ID != null && f.ID !== '' ? 'PROPERTY_' + String(f.ID) : null) ||
      (typeof key === 'string' && /^PROPERTY_\d+$/i.test(key) ? key : null);
    if (!fid) continue;
    const tokens = [
      normalizeVersionListFieldKey(f.NAME),
      normalizeVersionListFieldKey(f.CODE || f.code || ''),
      normalizeVersionListFieldKey(f.XML_ID || f.xmlId || ''),
      normalizeVersionListFieldKey(key),
    ].filter(Boolean);
    const blob = tokens.join(' ');
    rows.push({ f, fid, blob, nameNorm: normalizeVersionListFieldKey(f.NAME), isFile: isFileField(fid) });
  }

  const has = function (logical) {
    return !!(map[logical] && typeof map[logical] === 'string');
  };

  const pickFirst = function (predicate) {
    for (let i = 0; i < rows.length; i++) {
      if (predicate(rows[i])) return rows[i].fid;
    }
    return null;
  };

  if (!has('DEAL_ID') && !has('NEGOCIO_ID')) {
    // 1) pelo nome/código do campo
    let id = pickFirst(function (r) {
      if (r.isFile) return false;
      const b = r.blob;
      return /\bDEAL\b/.test(b) || b.includes('NEGOCIO') || b.includes('NEGOCIOS') || b.includes('ID_NEGOCIO');
    });
    // 2) fallback: campo ECrm que tenha DEAL nas entidades CRM vinculadas
    if (!id) {
      id = pickFirst(function (r) {
        if (r.isFile) return false;
        const ut = String(r.f.USER_TYPE || r.f.userType || '').toUpperCase();
        if (ut !== 'ECRM' && ut !== 'CRM') return false;
        const entities = extractCrmEntitiesFromField(r.f);
        return entities.some(function(e) { return String(e).toUpperCase().includes('DEAL'); });
      });
    }
    // 3) fallback: único campo ECrm que ainda não foi mapeado para outro papel
    if (!id) {
      id = pickFirst(function (r) {
        if (r.isFile) return false;
        const ut = String(r.f.USER_TYPE || r.f.userType || '').toUpperCase();
        return (ut === 'ECRM' || ut === 'CRM') && !has('QUOTE_ID') && r.fid !== map.QUOTE_ID;
      });
    }
    if (id) {
      map.DEAL_ID = id;
      map.NEGOCIO_ID = id;
      map.NEGOCIO = id;
      map.DEAL = id;
    }
  }

  if (!has('QUOTE_ID') && !has('QUOTE')) {
    // 1) pelo nome/código do campo
    let id = pickFirst(function (r) {
      if (r.isFile) return false;
      const b = r.blob;
      if (b.includes('ALTERACAO') || b.includes('DESCRICAO') || b.includes('MUDANCA')) return false;
      if (b.includes('PROPOSTA_FILE') || b.includes('ARQUIVO') || b.endsWith('_FILE')) return false;
      return b.includes('QUOTE') || b.includes('PROPOSTA') || b.includes('ORCAMENTO');
    });
    // 2) fallback: campo ECrm com QUOTE/OFFER nas entidades vinculadas
    if (!id) {
      id = pickFirst(function (r) {
        if (r.isFile) return false;
        const ut = String(r.f.USER_TYPE || r.f.userType || '').toUpperCase();
        if (ut !== 'ECRM' && ut !== 'CRM') return false;
        const entities = extractCrmEntitiesFromField(r.f);
        return entities.some(function(e) {
          const eu = String(e).toUpperCase();
          return eu.includes('QUOTE') || eu.includes('OFFER') || eu.includes('ESTIMATE');
        });
      });
    }
    if (id) {
      map.QUOTE_ID = id;
      map.QUOTE = id;
      map.PROPOSTA_ID = id;
      map.QUOTE_ID_VALUE = id;
    }
  }

  if (!has('VERSAO')) {
    const id = pickFirst(function (r) {
      if (r.isFile) return false;
      const b = r.blob;
      return b.includes('VERSAO') || b.includes('VERSION') || b.includes('REVISAO');
    });
    if (id) map.VERSAO = id;
  }

  if (!has('ALTERACAO')) {
    const id = pickFirst(function (r) {
      if (r.isFile) return false;
      const b = r.blob;
      return b.includes('ALTERACAO') || b.includes('ALTERATION') || (b.includes('DESCRICAO') && !b.includes('PRODUTO'));
    });
    if (id) map.ALTERACAO = id;
  }

  if (!has('AUTOR_NOME') && !has('AUTOR')) {
    const id = pickFirst(function (r) {
      if (r.isFile) return false;
      const b = r.blob;
      return (b.includes('AUTOR') || b.includes('AUTHOR')) && !b.includes('ALTERACAO');
    });
    if (id) {
      map.AUTOR_NOME = id;
      map.AUTOR = id;
    }
  }

  if (!has('DATA')) {
    let id = pickFirst(function (r) {
      if (r.isFile) return false;
      const n = r.nameNorm;
      return n === 'DATA' || n === 'DATE' || n === 'DATA_VERSAO' || n === 'DATA_ALTERACAO';
    });
    if (!id) {
      id = pickFirst(function (r) {
        if (r.isFile) return false;
        const b = r.blob;
        return /^DATA_|_DATA$/.test(b) && !b.includes('CREATE') && !b.includes('CADASTRO');
      });
    }
    if (id) map.DATA = id;
  }

  // Arquivo da proposta (lista 59): lógico proposta_file / PROPOSTA_FILE → PROPERTY_*
  if (!has('PROPOSTA_FILE') && !has('proposta_file')) {
    let id = pickFirst(function (r) {
      if (!r.isFile) return false;
      const b = r.blob;
      return (
        b.includes('PROPOSTA_FILE') ||
        (b.includes('PROPOSTA') && b.includes('FILE')) ||
        (b.includes('ARQUIVO') && b.includes('PROPOSTA')) ||
        b.includes('DOCUMENTO_PROPOSTA') ||
        b.includes('DOCX') ||
        (b.includes('ARQUIVO') && b.includes('VERSAO'))
      );
    });
    if (!id) {
      const fileRows = rows.filter(function (r) {
        return r.isFile;
      });
      if (fileRows.length === 1) id = fileRows[0].fid;
    }
    if (id) {
      map.PROPOSTA_FILE = id;
      map.proposta_file = id;
    }
  }

  // Nome exibido (além do NAME nativo do elemento), se existir propriedade "Nome"
  if (!has('NOME') && !has('nome')) {
    const id = pickFirst(function (r) {
      if (r.isFile) return false;
      const n = r.nameNorm;
      return n === 'NOME' || n === 'NOME_VERSAO' || n === 'TITULO' || n === 'TITULO_VERSAO';
    });
    if (id) {
      map.NOME = id;
      map.nome = id;
    }
  }
}

/** Entidades CRM habilitadas no SETTINGS.LIST do campo (lists.field.get). */
function extractCrmEntitiesFromField(f) {
  const st = f.SETTINGS || f.settings || {};
  const list = st.LIST;
  const out = [];
  if (list && typeof list === 'object' && !Array.isArray(list)) {
    for (const k of Object.keys(list)) {
      const on = list[k];
      if (on === 'Y' || on === true || on === 1 || on === '1') out.push(k);
    }
    if (out.length) return out;
  }
  if (Array.isArray(list)) return list.map(String);
  if (typeof st.ENTITY_TYPE === 'string') return [st.ENTITY_TYPE];
  return [];
}

/** Prefixo REST para vínculo CRM em listas (ECrm), ex.: D_8401, Q_783 */
function getCrmPrefixForListEntity(entityStr) {
  const u = String(entityStr || '').toUpperCase();
  if (u.indexOf('DEAL') >= 0) return 'D';
  if (u.indexOf('LEAD') >= 0) return 'L';
  if (u.indexOf('CONTACT') >= 0) return 'C';
  if (u.indexOf('COMPANY') >= 0) return 'CO';
  if (u.indexOf('QUOTE') >= 0 || u.indexOf('OFFER') >= 0 || u.indexOf('ESTIMATE') >= 0) return 'Q';
  return null;
}

/**
 * Ajusta FIELDS para lists.element.add/update: CRM com prefixo (D_/Q_/…),
 * campos múltiplos como array, datas como "YYYY-MM-DD 00:00:00" quando aplicável.
 * @param {Object} fields - objeto PROPERTY_* / NAME / DETAIL_TEXT
 * @param {Object} [roleByPropertyId] - ex.: { PROPERTY_293: 'deal', PROPERTY_295: 'quote' }
 */
window.formatVersionListFieldsForSave = function formatVersionListFieldsForSave(fields, roleByPropertyId, metaMapOverride) {
  const META = metaMapOverride || window.VERSION_LIST_FIELD_META || {};
  const roles = roleByPropertyId || {};
  const out = {};
  const passthroughTop = { NAME: 1, PREVIEW_TEXT: 1, DETAIL_TEXT: 1 };

  for (const key of Object.keys(fields)) {
    const val = fields[key];
    if (passthroughTop[key]) {
      out[key] = val;
      continue;
    }
    const meta = META[key];
    if (!meta) {
      out[key] = val;
      continue;
    }
    const userType = String(meta.userType || '').toUpperCase();
    const propType = String(meta.propertyType || '').toUpperCase();
    const isCrm =
      userType === 'ECRM' ||
      userType === 'CRM' ||
      (meta.crmEntities && meta.crmEntities.length > 0);
    let v = val;

    if (isCrm && val != null && val !== '') {
      let prefix = null;
      if (meta.crmEntities && meta.crmEntities.length) {
        prefix = getCrmPrefixForListEntity(meta.crmEntities[0]);
      }
      if (!prefix) {
        const role = roles[key];
        if (role === 'deal') prefix = 'D';
        else if (role === 'quote') prefix = 'Q';
      }
      if (prefix) {
        const idStr = String(val).replace(/^(D|L|C|CO|Q)_/i, '').trim();
        v = prefix + '_' + idStr;
      }
    }

    // Bitrix lista: tipo na API vem como S:DATE, S:DATETIME (não só userType DATE)
    const isDateUser = userType === 'DATE' || userType === 'DATETIME';
    const isDateProp =
      isDateUser ||
      propType === 'DATE' ||
      propType === 'DATETIME' ||
      propType.indexOf('DATE') !== -1 ||
      /^S:DATE/i.test(propType) ||
      /^S:DATETIME/i.test(propType);
    if (isDateProp && v != null && v !== '') {
      if (typeof v === 'string') {
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v = v + ' 00:00:00';
        else if (/^\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}/.test(v) && v.length < 20) {
          /* já tem hora */
        }
      }
    }

    // Campo número (N) na lista — enviar como Number (evita rejeição / leitura vazia)
    const isNumberProp =
      propType === 'N' ||
      propType === 'NUMBER' ||
      propType.endsWith(':N') ||
      /^S:INTEGER/i.test(propType);
    if (isNumberProp && v != null && v !== '' && typeof v !== 'object') {
      const n = Number(v);
      if (!isNaN(n)) v = n;
    }

    // HTML / texto rico (S:HTML) — REST do Bitrix costuma exigir objeto TEXT + TYPE
    const isHtmlProp =
      propType.indexOf('HTML') !== -1 ||
      userType.indexOf('HTML') !== -1 ||
      /^S:HTML/i.test(propType);
    if (isHtmlProp && typeof v === 'string' && v.trim() !== '') {
      v = { TEXT: v, TYPE: 'HTML' };
    }

    if (meta.multiple) {
      v = Array.isArray(v) ? v : [v];
    }

    out[key] = v;
  }
  return out;
};

/**
 * Valor para FILTER em lists.element.get em campo CRM / múltiplo (alinha com formatVersionListFieldsForSave).
 */
window.versionListFilterValueForField = function versionListFilterValueForField(fieldId, rawId, role, metaMapOverride) {
  const META = metaMapOverride || window.VERSION_LIST_FIELD_META || {};
  const meta = META[fieldId];
  const num = Number(rawId);
  if (!meta) return num;
  const userType = String(meta.userType || "").toUpperCase();
  const isCrm =
    userType === "ECRM" ||
    userType === "CRM" ||
    (meta.crmEntities && meta.crmEntities.length > 0);
  if (!isCrm) return num;
  let prefix = null;
  if (meta.crmEntities && meta.crmEntities.length) {
    prefix = getCrmPrefixForListEntity(meta.crmEntities[0]);
  }
  if (!prefix) {
    if (role === "deal") prefix = "D";
    else if (role === "quote") prefix = "Q";
  }
  if (!prefix) return num;
  const idStr = String(rawId).replace(/^(D|L|C|CO|Q)_/i, "").trim();
  var v = prefix + "_" + idStr;
  if (meta.multiple) v = [v];
  return v;
};

// Carrega campos da lista de versionamento (ID: 59)
function loadVersionListFields(cb) {
  // Tenta pegar VERSION_LIST_ID de várias fontes
  const versionListId = (typeof VERSION_LIST_ID !== 'undefined' ? VERSION_LIST_ID : null) 
    || window.VERSION_LIST_ID 
    || 59;
  
  
  BX24.callMethod('lists.field.get', {
    IBLOCK_TYPE_ID: 'lists',
    IBLOCK_ID: versionListId
  }, function(res) {
    if(res.error()) {
      var fallback = window.VERSION_LIST_FIELD_CODES_FALLBACK;
      if (fallback && typeof fallback === 'object' && Object.keys(fallback).length > 0) {
        window.VERSION_LIST_FIELD_CODES = fallback;
      } else {
        window.VERSION_LIST_FIELD_CODES = {};
      }
      if(cb) cb();
      return;
    }
    
    const fieldsObj = res.data();
    const map = {};
    const typeMap = {}; // fieldId → tipo (ex: "F" para arquivo, "N" para número...)
    const metaMap = {}; // fieldId → { multiple, userType, propertyType, crmEntities }

    for(const key in fieldsObj) {
      const f = fieldsObj[key];
      if (!f) continue;
      const fid = f.FIELD_ID || (f.ID != null && f.ID !== '' ? 'PROPERTY_' + String(f.ID) : null) ||
        (typeof key === 'string' && /^PROPERTY_\d+$/i.test(key) ? key : null);
      if (!fid) continue;

      map[fid] = fid;

      if (f.NAME) {
        map[f.NAME] = fid;
        map[normalizeVersionListFieldKey(f.NAME)] = fid;
      }
      const code = f.CODE || f.code || f.XML_ID || f.xmlId;
      if (code) {
        map[code] = fid;
        map[normalizeVersionListFieldKey(code)] = fid;
      }

      const tipo = f.TYPE || f.PROPERTY_TYPE || f.type || '';
      if (tipo) typeMap[fid] = String(tipo).toUpperCase();

      const multRaw = f.MULTIPLE != null ? f.MULTIPLE : f.multiple;
      metaMap[fid] = {
        multiple: String(multRaw || '').toUpperCase() === 'Y' || multRaw === true,
        userType: String(f.USER_TYPE || f.userType || '').toUpperCase(),
        propertyType: String(tipo || '').toUpperCase(),
        crmEntities: extractCrmEntitiesFromField(f),
      };
    }

    applyVersionListSemanticBindings(map, fieldsObj, typeMap);

    if (Object.keys(map).length === 0 && window.VERSION_LIST_FIELD_CODES_FALLBACK && Object.keys(window.VERSION_LIST_FIELD_CODES_FALLBACK).length > 0) {
      window.VERSION_LIST_FIELD_CODES = window.VERSION_LIST_FIELD_CODES_FALLBACK;
    } else {
      window.VERSION_LIST_FIELD_CODES = map;
    }
    window.VERSION_LIST_FIELD_TYPES = typeMap;
    window.VERSION_LIST_FIELD_META = metaMap;

    // NÃO mesclar com LIST_FIELD_CODES — são listas diferentes (55 vs 59)
    // e os PROPERTY_IDs de cada lista são distintos.

    if(cb) cb();
  });
}

/**
 * Função de debug para inspecionar a lista completa
 * Use no console: window.debugLista()
 */
window.debugLista = function() {
  BX24.callMethod('lists.field.get', {
    IBLOCK_TYPE_ID: 'lists',
    IBLOCK_ID: LIST_ID
  }, function(res) {
    if (res.error()) return;
    BX24.callMethod('lists.element.get', {
      IBLOCK_TYPE_ID: 'lists',
      IBLOCK_ID: LIST_ID,
      ELEMENT_ID: 1
    }, function() {});
  });
};

function listarTemplates(){
  BX24.callMethod('crm.documentgenerator.template.list', {}, function(res){
    if(res.error()){ alert(res.error()); return; }
    const templates=res.data().templates||[];
    var msg = "Templates:\n\n";
    templates.forEach(function(t){
      msg += t.id+" - "+t.name+"\n";
    });
    alert(msg);
  });
}

// Função de debug para verificar campos da lista de versionamento
window.debugVersionList = function() {
  const versionListId = (typeof VERSION_LIST_ID !== 'undefined' ? VERSION_LIST_ID : null)
    || window.VERSION_LIST_ID
    || 59;

  BX24.callMethod('lists.field.get', {
    IBLOCK_TYPE_ID: 'lists',
    IBLOCK_ID: versionListId
  }, function(res) {
    if (res.error()) return;
  });
};

/**
 * Valor aceito como chave em FIELDS/FILTER da lista (PROPERTY_n ou campo padrão do elemento).
 */
window.isValidVersionListFieldId = function isValidVersionListFieldId(v) {
  if (v == null || typeof v !== "string") return false;
  if (/^PROPERTY_\d+$/i.test(v)) return true;
  var u = v.toUpperCase();
  return (
    u === "NAME" ||
    u === "DETAIL_TEXT" ||
    u === "PREVIEW_TEXT" ||
    u === "PREVIEW_PICTURE" ||
    u === "DETAIL_PICTURE"
  );
};

/**
 * FIELD_ID do vínculo com o negócio na lista de versão (só PROPERTY_n; ignora strings quebradas tipo "PROPERTY_").
 */
window.resolveVersionListDealFieldId = function resolveVersionListDealFieldId(F) {
  F = F || {};
  var keys = ["DEAL_ID", "NEGOCIO_ID", "NEGOCIO", "DEAL"];
  for (var i = 0; i < keys.length; i++) {
    var x = F[keys[i]];
    if (x && typeof x === "string" && /^PROPERTY_\d+$/i.test(x)) return x;
  }
  return null;
};

/**
 * Mapa utilizável no front: nunca priorizar `{}` vazio em vez de VERSION_LIST_FIELD_CODES;
 * remove referências PROPERTY_ inválidas vindas de fallback com typo.
 */
window.pickVersionListFieldCodesMap = function pickVersionListFieldCodesMap() {
  var fb = window.VERSION_LIST_FIELD_CODES_FALLBACK || {};
  var ver = window.VERSION_LIST_FIELD_CODES || {};
  var merged =
    typeof window.getMergedVersionListFieldCodes === "function"
      ? window.getMergedVersionListFieldCodes()
      : null;
  var base =
    merged && typeof merged === "object" && Object.keys(merged).length > 0
      ? merged
      : Object.assign({}, fb, ver);
  if (!Object.keys(base).length) base = Object.assign({}, ver, fb);
  return base;
};

/**
 * Mapa só da lista de versão: FALLBACK (config) + VERSION_LIST_FIELD_CODES (API).
 * Não mescla LIST_FIELD_CODES (outra lista, ex. produtos) — isso sobrescrevia DEAL_ID/QUOTE_ID errados.
 */
window.getMergedVersionListFieldCodes = function getMergedVersionListFieldCodes() {
  var fb = window.VERSION_LIST_FIELD_CODES_FALLBACK || {};
  var ver = window.VERSION_LIST_FIELD_CODES || {};
  var out = Object.assign({}, fb, ver);
  Object.keys(out).forEach(function (key) {
    var v = out[key];
    if (typeof v !== "string") return;
    if (v.indexOf("PROPERTY_") === 0 && !/^PROPERTY_\d+$/i.test(v)) {
      if (ver[key] && /^PROPERTY_\d+$/i.test(String(ver[key]))) out[key] = ver[key];
      else delete out[key];
    }
  });
  return out;
};
