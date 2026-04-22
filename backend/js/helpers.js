// js/helpers.js

/**
 * Normaliza valores vindos do Bitrix (PROPERTY_319, PROPERTY_323, etc).
 * O Bitrix retorna objetos no formato: { valueId: 165625, value: "2020010001" }
 * SKU correto = product.PROPERTY_319.value | Origem correta = product.PROPERTY_323.value
 */
function unwrapBitrixValue(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.value != null && String(v.value).trim() !== '') return String(v.value).trim();
    if (v.VALUE != null && String(v.VALUE).trim() !== '') return String(v.VALUE).trim();
    return '';
  }
  return String(v).trim();
}
window.unwrapBitrixValue = unwrapBitrixValue;

function normalizeNumber(v){
  if (v === null || v === undefined) return 0;

  let s = String(v).trim();
  if (!s) return 0;

  // remove tudo que não for dígito, ponto, vírgula ou sinal
  s = s.replace(/[^\d.,-]/g, '');

  const lastComma = s.lastIndexOf(',');
  const lastDot   = s.lastIndexOf('.');

  let decSep = null;

  // se tem os dois, o último que aparece é o separador decimal
  if (lastComma > -1 && lastDot > -1){
    decSep = lastComma > lastDot ? ',' : '.';
  } else if (lastComma > -1){
    decSep = ',';
  } else if (lastDot > -1){
    decSep = '.';
  }

  if (decSep){
    const thouSep = decSep === ',' ? '.' : ',';

    // remove separador de milhar
    s = s.replace(new RegExp('\\' + thouSep, 'g'), '');

    // troca separador decimal por ponto
    if (decSep === ',') s = s.replace(/,/g, '.');
  }

  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
}
function postJSON(url, data, cb){
  // BLOQUEAR chamadas à API do Hub para cliente (não deve mais ser usado)
  // Mas permitir para fornecedor (que usa GOV_CNPJ_BACKEND_URL)
  if (url && window.HUB_API_URL && url === window.HUB_API_URL) {
    
    
    
    if (cb) {
      cb("API do Hub bloqueada para cliente - use apenas dados do Bitrix");
    }
    return;
  }
  
  // Log detalhado se for uma chamada de CNPJ
  if (data && data.cnpj && (url.includes('cnpj-lookup') || url.includes('cnpj'))) {
    
    
    
    
    
    
    const cnpjClean = sanitizeCNPJ(data.cnpj);
    
    
    
    
  }
  
  const xhr=new XMLHttpRequest();
  xhr.open('POST', url, true);
  xhr.setRequestHeader('Content-Type','application/json;charset=UTF-8');
  
  // Adicionar header para ngrok (se for ngrok)
  if(url.includes('ngrok')) {
    xhr.setRequestHeader('ngrok-skip-browser-warning', 'true');
  }
  
  xhr.onreadystatechange=function(){
    if(xhr.readyState===4){
      if(xhr.status===0 || (xhr.status>=200 && xhr.status<300)){
        try{ 
          const response = xhr.responseText;
          if(!response || response.trim() === '') {
            cb('Resposta vazia do servidor');
            return;
          }
          cb(null, JSON.parse(response)); 
        }
        catch(e){ cb('Erro ao parsear JSON do backend: '+e.message+'. Resposta: '+xhr.responseText.substring(0,100)); }
      } else {
        // Tratamento específico para CORS
        if(xhr.status === 0) {
          cb('Erro de CORS: O servidor não permite requisições deste domínio. Verifique as configurações CORS do backend.');
        } else {
          cb('HTTP '+xhr.status+' ao chamar backend. Resposta: '+(xhr.responseText || 'Sem resposta'));
        }
      }
    }
  };
  xhr.onerror=function(){ 
    cb('Erro de rede ao chamar backend. Verifique se o servidor está acessível e as configurações CORS estão corretas.');
  };
  xhr.ontimeout=function(){
    cb('Timeout ao chamar backend. O servidor pode estar lento ou inacessível.');
  };
  xhr.timeout = 30000; // 30 segundos
  xhr.send(JSON.stringify(data));
}

function sanitizeCNPJ(val){
  return (val || '').replace(/\D/g, '');
}

function buildGroupOptions() {
  return '<option value="">—</option>';
}

function toPlainText(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).trim();

  if (typeof val === 'string') {
    var s = val.trim();
    if (!s) return '';
    if (s === '[object Object]') return '';
    if (s.startsWith('{') || s.startsWith('[')) {
      try {
        var parsed = JSON.parse(s);
        return toPlainText(parsed);
      } catch (e) {
        return cleanHtmlEntities(s);
      }
    }
    return cleanHtmlEntities(s);
  }

  if (Array.isArray(val)) {
    if (!val.length) return '';
    return toPlainText(val[0]);
  }

  if (typeof val === 'object') {
    var keys = ['value', 'VALUE', 'NAME', 'name', 'TEXT', 'text', 'DESCRIPTION', 'description', 'detailText', 'DETAIL_TEXT', 'previewText', 'PREVIEW_TEXT', 'PRODUCT_NAME', 'productName'];
    for (var k = 0; k < keys.length; k++) {
      var v = val[keys[k]];
      if (v !== undefined && v !== null && v !== '') {
        var out = toPlainText(v);
        if (out && out !== '[object Object]') return out;
      }
    }
    if (val.valueId !== undefined || val.VALUE_ID !== undefined) return '';
    try {
      var str = JSON.stringify(val);
      if (str === '{}' || str === '[]') return '';
      return str;
    } catch (e) {
      return '';
    }
  }

  return cleanHtmlEntities(String(val || '').trim());
}
window.toPlainText = toPlainText;

function cleanHtmlEntities(s) {
  if (!s || typeof s !== 'string') return '';
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/g, ' ')
    .replace(/&#xA0;/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/g, "'")
    .trim();
}
window.cleanHtmlEntities = cleanHtmlEntities;

function normalizeTextValue(raw) {
  var out = toPlainText(raw);
  return out && out !== '[object Object]' ? out : '';
}
window.normalizeTextValue = normalizeTextValue;

function getProductGroups() {
  return [];
}

function refreshProductGroupsFromSelection() {}
window.refreshProductGroupsFromSelection = refreshProductGroupsFromSelection;
window.getProductGroups = getProductGroups;

function saveProductGroups() {
  return [];
}

function addNewGroupFromInput() {}
window.addNewGroupFromInput = addNewGroupFromInput;

function renderGroupChips() {
  const container = document.getElementById('group-chips');
  if (container) container.innerHTML = '';
}
window.renderGroupChips = renderGroupChips;

function renderGroupSummary() {
  const summary = document.getElementById('group-summary');
  if (summary) summary.innerText = '';
}
window.renderGroupSummary = renderGroupSummary;

// helper simples para setar texto
function setText(id, txt){
  var el = document.getElementById(id);
  if(!el) return;
  el.innerText = (txt && txt.toString().trim()!=='') ? txt : '—';
}

/** Ver index/js/helpers.js — ?debugprod=1 | localStorage.debugprod=1 | ?debugsearch=1 | localStorage.debugsearch=1 */
function debugProdLog(msg, data) {
  try {
    if (window.DEBUG_PROD !== true) {
      var q = (typeof location !== 'undefined' && location.search) ? location.search : '';
      if (q.indexOf('debugprod=1') !== -1) window.DEBUG_PROD = true;
      else if (typeof localStorage !== 'undefined' && localStorage.getItem('debugprod') === '1') window.DEBUG_PROD = true;
      if (q.indexOf('debugsearch=1') !== -1) window.DEBUG_PROD = true;
      else if (typeof localStorage !== 'undefined' && localStorage.getItem('debugsearch') === '1') window.DEBUG_PROD = true;
    }
  } catch (e) {}
  if (!window.DEBUG_PROD) return;
  var line = String(msg);
  if (data !== undefined) {
    try { line += ' ' + (typeof data === 'string' || typeof data === 'number' || typeof data === 'boolean' ? String(data) : JSON.stringify(data)); }
    catch (e2) { line += ' [não serializável]'; }
  }
  try { console.log('[PROD DEBUG]', line); } catch (e3) {}
  if (typeof document === 'undefined' || !document.body) return;
  var wrap = document.getElementById('prod-debug-panel');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'prod-debug-panel';
    wrap.style.cssText = 'position:fixed;bottom:0;left:0;right:0;max-height:32vh;z-index:2147483647;background:rgba(12,18,14,.97);color:#9bc99b;font:11px/1.35 monospace;border-top:2px solid #3d6b3d;';
    wrap.innerHTML = '<div style="padding:6px 10px;background:#152015;color:#d8eed8;font-weight:600;">Debug produtos — <code>?debugprod=1</code> · <code>?debugsearch=1</code> (busca) <button type="button" id="prod-debug-panel-clear" style="float:right;cursor:pointer;">Limpar</button></div><pre id="prod-debug-panel-pre" style="margin:0;padding:8px;max-height:26vh;overflow:auto;white-space:pre-wrap;word-break:break-word;"></pre>';
    document.body.appendChild(wrap);
    var b = document.getElementById('prod-debug-panel-clear');
    if (b) b.onclick = function () { var p = document.getElementById('prod-debug-panel-pre'); if (p) p.textContent = ''; };
  }
  var pre = document.getElementById('prod-debug-panel-pre');
  if (pre) { pre.textContent += line + '\n'; pre.parentElement.scrollTop = pre.parentElement.scrollHeight; }
}
window.debugProdLog = debugProdLog;
function prodDbg(msg, data) {
  if (typeof window.debugProdLog === 'function') window.debugProdLog(msg, data);
  else try { console.log('[PROD DEBUG]', msg, data); } catch (e) {}
}
window.prodDbg = prodDbg;

/**
 * Exibe data em dd/mm/aaaa (calendário em America/Sao_Paulo).
 * - Apenas "YYYY-MM-DD" (sem hora) = dia civil, sem deslocar -1 por UTC.
 * - Instantes ISO/UTC: formatados no fuso de São Paulo.
 * - "YYYY-MM-DD HH:mm:ss" vindo de servidor como UTC (ex.: toISOString sem Z): trata como UTC.
 */
function formatDateDisplayBr(input) {
  if (input == null) return "—";
  const s0 = String(input).trim();
  if (!s0) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s0)) {
    const p = s0.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s0)) {
    return s0;
  }
  let t;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s0)) {
    t = new Date(s0.replace(" ", "T") + "Z");
  } else {
    t = new Date(s0);
  }
  if (isNaN(t.getTime())) return s0;
  return t.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
window.formatDateDisplayBr = formatDateDisplayBr;
