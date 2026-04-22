'use strict';

const ENABLED = process.env.PROPOSTA_FLOW_LOG !== 'false';

function clip(str, max) {
  const s = str == null ? '' : String(str);
  if (s.length <= max) return s;
  return s.slice(0, max) + '…';
}

function flowLog(etapa, detalhe) {
  if (!ENABLED) return;
  if (detalhe !== undefined && detalhe !== null && typeof detalhe === 'object' && !Array.isArray(detalhe)) {
    console.log('[FLUXO:' + etapa + ']', JSON.stringify(detalhe));
  } else {
    console.log('[FLUXO:' + etapa + ']', detalhe);
  }
}

/** Resumo de entidade Bitrix: ID, título, IDs relacionados + amostra de UF_* */
function summarizeCrmEntity(ent, maxUf) {
  if (!ent || typeof ent !== 'object') return { vazio: true };
  const keys = Object.keys(ent);
  const ufKeys = keys.filter((k) => k.startsWith('UF_'));
  const out = {
    _totalKeys: keys.length,
    ID: ent.ID,
    TITLE: ent.TITLE != null ? clip(ent.TITLE, 80) : ent.TITLE,
    COMPANY_ID: ent.COMPANY_ID,
    CONTACT_ID: ent.CONTACT_ID,
    ASSIGNED_BY_ID: ent.ASSIGNED_BY_ID,
  };
  const n = maxUf != null ? maxUf : 30;
  ufKeys.slice(0, n).forEach((k) => {
    const v = ent[k];
    if (v == null) out[k] = v;
    else if (typeof v === 'object') out[k] = Array.isArray(v) ? '[array:' + v.length + ']' : '{obj}';
    else out[k] = clip(v, 120);
  });
  if (ufKeys.length > n) out._UF_omitidas = ufKeys.length - n;
  return out;
}

/** Objeto template/payload: chaves + amostra de escalares */
function summarizeTemplateData(data, maxKeys) {
  if (!data || typeof data !== 'object') return { vazio: true };
  const keys = Object.keys(data);
  const lim = maxKeys != null ? maxKeys : 45;
  const sample = { _keys: keys.length };
  for (let i = 0; i < Math.min(keys.length, lim); i++) {
    const k = keys[i];
    const v = data[k];
    if (k === 'products' || k === 'services' || k === 'versioning') {
      sample[k] = Array.isArray(v) ? '[n=' + v.length + ']' : String(v);
      continue;
    }
    if (v == null) sample[k] = v;
    else if (typeof v === 'object') sample[k] = Array.isArray(v) ? '[array:' + v.length + ']' : '{obj}';
    else sample[k] = clip(v, 150);
  }
  if (keys.length > lim) sample._maisChaves = keys.length - lim;
  return sample;
}

module.exports = { flowLog, summarizeCrmEntity, summarizeTemplateData, ENABLED };
