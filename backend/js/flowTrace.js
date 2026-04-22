/**
 * Rastreio de etapas da proposta no console do browser.
 * Desligar: window.PROPOSTA_FLOW_LOG = false
 */
(function () {
  'use strict';

  if (typeof window.PROPOSTA_FLOW_LOG === 'undefined') {
    window.PROPOSTA_FLOW_LOG = true;
  }

  function clip(s, n) {
    if (s == null) return '';
    var t = typeof s === 'string' ? s : JSON.stringify(s);
    n = n || 400;
    if (t.length <= n) return t;
    return t.slice(0, n) + '…';
  }

  window.propostaFlowLog = function (etapa, detalhe, extra) {
    if (window.PROPOSTA_FLOW_LOG === false) return;
    try {
      if (extra !== undefined) {
        console.info('[FLUXO:' + etapa + ']', detalhe, extra);
      } else {
        console.info('[FLUXO:' + etapa + ']', detalhe);
      }
    } catch (e) {}
  };

  /** Negócio / empresa: chaves e amostra (evita despejar objeto inteiro) */
  window.propostaFlowSnapshot = function (etapa, obj, opts) {
    if (window.PROPOSTA_FLOW_LOG === false) return;
    opts = opts || {};
    if (obj == null) {
      window.propostaFlowLog(etapa, { valor: null });
      return;
    }
    var maxK = opts.maxKeys != null ? opts.maxKeys : 40;
    var onlyUf = opts.onlyUF === true;
    if (typeof obj !== 'object' || Array.isArray(obj)) {
      window.propostaFlowLog(etapa, { tipo: typeof obj, amostra: clip(obj, 500) });
      return;
    }
    var keys = Object.keys(obj);
    var pick = opts.pick;
    var out = { _chaves_total: keys.length };
    if (pick && pick.length) {
      pick.forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(obj, k)) {
          var v = obj[k];
          if (v == null) out[k] = v;
          else if (typeof v === 'object') out[k] = Array.isArray(v) ? '[array:' + v.length + ']' : '{obj}';
          else out[k] = clip(v, opts.valMax || 150);
        }
      });
      window.propostaFlowLog(etapa, out);
      return;
    }
    var useKeys = onlyUf ? keys.filter(function (k) { return k.indexOf('UF_') === 0; }) : keys;
    useKeys.slice(0, maxK).forEach(function (k) {
      var v = obj[k];
      if (v == null) out[k] = v;
      else if (typeof v === 'object') out[k] = Array.isArray(v) ? '[array:' + v.length + ']' : '{obj}';
      else out[k] = clip(v, opts.valMax || 120);
    });
    if (useKeys.length > maxK) out._omitidas = useKeys.length - maxK;
    window.propostaFlowLog(etapa, out);
  };
})();
