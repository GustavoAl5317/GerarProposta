// js/steps/step3-review-table.js

// -----------------------------
// HELPER: LOCAL DE FATURAMENTO
// -----------------------------
/**
 * Texto do local de faturamento vindo do negócio (lista UF_CRM_1776194775 → CLIENT_OPTIONS).
 */
window.getDealLocalFaturamentoPlaceLabel = window.getDealLocalFaturamentoPlaceLabel || function getDealLocalFaturamentoPlaceLabel() {
  var co = window.CLIENT_OPTIONS || {};
  var disp = String(co.localFaturamentoDisplay || '').trim();
  if (disp) return disp;
  var uf = String(co.faturamentoUF || '').trim().toUpperCase();
  if (uf === 'ES') return 'Espírito Santo';
  if (uf === 'SP') return 'Barueri';
  return '';
};

// Local de faturamento: prioriza sempre o campo lista do negócio (UF_CRM_1776194775) para todas as linhas.
window.getBillingPlaceByType = window.getBillingPlaceByType || function getBillingPlaceByType(itemType) {
  var fromDeal =
    typeof window.getDealLocalFaturamentoPlaceLabel === 'function'
      ? window.getDealLocalFaturamentoPlaceLabel()
      : '';
  if (fromDeal) return fromDeal;

  const code = String(itemType || '').toUpperCase();
  if (code === 'SRV') return 'Interatell';
  if (code === 'ST') return 'Terceiros';
  return 'Brasil';
};

// Expor a função globalmente (já feito acima)
window.getAllSelectedItemsForFinalSpecs = function getAllSelectedItemsForFinalSpecs() {
  const S = window.AppState || {};
  const items = [];

  // Buscar produtos de ambos os lugares (AppState e variável global)
  const products = S.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || {};
  const servicesCat = S.SELECTED_SERVICES_CATALOG || window.SELECTED_SERVICES_CATALOG || {};
  const manual = S.MANUAL_SERVICES || window.MANUAL_SERVICES || [];

  // Adicionar produtos (HW/SW/LC/ST). SRV em products vai para serviços
  Object.keys(products).forEach(function(id){
    const prod = products[id];
    if (!prod) return;
    const typeCode = String(prod.ITEM_TYPE || 'HW').toUpperCase();
    const isSrv = typeCode === 'SRV';
    items.push({ id, isService: isSrv, ref: prod });
  });

  // Adicionar serviços do catálogo
  Object.keys(servicesCat).forEach(function(id){
    const s = servicesCat[id];
    if (s) {
      if (!s.ITEM_TYPE) s.ITEM_TYPE = 'SRV';
      if (!s.BILLING_PLACE && typeof getBillingPlaceByType === 'function') {
        s.BILLING_PLACE = getBillingPlaceByType(s.ITEM_TYPE);
      }
      items.push({ id: 'svc-' + id, isService:true, ref: s });
    }
  });

  // Adicionar serviços manuais
  manual.forEach(function(s, idx){
    if (s) {
      if (!s.ITEM_TYPE) s.ITEM_TYPE = 'SRV';
      if (!s.BILLING_PLACE && typeof getBillingPlaceByType === 'function') {
        s.BILLING_PLACE = getBillingPlaceByType(s.ITEM_TYPE);
      }
      items.push({ id: 'manual-' + idx, isService:true, ref: s });
    }
  });

  return items;
};

/** Descrição comercial: prioriza detailText/DETAIL_TEXT (catálogo), igual ao restante do app. */
function reviewDescriptionFromRef(r) {
  if (!r) return '';
  if (typeof window.mergeProductDescriptionFromBitrix === 'function') {
    var m = window.mergeProductDescriptionFromBitrix(r);
    if (m && String(m).trim()) {
      return typeof window.normalizeTextValue === 'function' ? window.normalizeTextValue(m) : String(m);
    }
  }
  if (typeof window.extractProductDescriptionDeep === 'function') {
    var d = window.extractProductDescriptionDeep(r);
    if (d && String(d).trim()) {
      return typeof window.normalizeTextValue === 'function' ? window.normalizeTextValue(d) : String(d);
    }
  }
  var fallback = r.NAME || r.DESCRIPTION || '';
  return typeof window.normalizeTextValue === 'function'
    ? window.normalizeTextValue(fallback)
    : String(fallback || '');
}

function fornecedorLabelForReviewItem(item) {
  const r = item && item.ref;
  if (!r) return '—';
  const isSrv =
    item.isService ||
    String(r.ITEM_TYPE || '').toUpperCase() === 'SRV';
  if (isSrv) {
    return window.SERVICO_INTERATELL_FORNECEDOR_LABEL || 'Serviço Interatell';
  }
  const raw = r.FORNECEDOR_LABEL || r.PROPERTY_327 || '';
  var flat =
    (typeof window.extractCatalogListDisplay === 'function'
      ? window.extractCatalogListDisplay(raw)
      : '') || '';
  if (!flat && typeof window.unwrapBxValue === 'function') {
    flat = String(window.unwrapBxValue(raw) || '').trim();
  }
  if (!flat) flat = String(raw || '').trim();
  if (typeof window.stripHtml === 'function') flat = window.stripHtml(flat);
  flat = String(flat || '').trim();
  const v =
    typeof window.resolveFornecedorLabel === 'function'
      ? window.resolveFornecedorLabel(flat)
      : flat;
  return (v && String(v).trim()) || '—';
}

function formatValueForReview(value, currencyId) {
  var cur = (currencyId || 'BRL').toUpperCase();
  if (typeof window.formatByCurrency === 'function') {
    return window.formatByCurrency(value, cur);
  }
  var num = Number(value);
  if (isNaN(num)) return '—';
  if (cur === 'BRL') {
    return 'R$ ' + num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return cur + ' ' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderStep3ReviewTable(){
  const container = document.getElementById('final-specs-container');
  if (!container) return;

  const items = getAllSelectedItemsForFinalSpecs();

  if (!items.length) {
    container.innerHTML = '<p style="font-size:12px;color:#777;">Nenhum item selecionado em Produtos/Serviços.</p>';
    return;
  }

  let html = ''
    + '<div class="final-specs-wrapper" style="overflow-x:auto;">'
    +   '<table class="final-specs-table" style="width:100%;border-collapse:collapse;font-size:12px;">'
    +     '<thead>'
    +       '<tr style="background:#f5f6fb;">'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:left;">Descrição</th>'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:left;">Fornecedor</th>'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:right;">Qtd</th>'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:right;">Valor unit.</th>'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:right;">Total</th>'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:center;">Tipo</th>'
    +         '<th style="padding:6px 8px;border-bottom:1px solid #e2e6f3;text-align:left;">Local de Faturamento</th>'
    +       '</tr>'
    +     '</thead>'
    +     '<tbody>';

  items.forEach(function(item){
    const r = item.ref;
    if (!r.ITEM_TYPE) r.ITEM_TYPE = item.isService ? 'SRV' : 'HW';
    const itemTypeLabel = (typeof window.getItemTypeLabel === 'function')
      ? window.getItemTypeLabel(r.ITEM_TYPE || (item.isService ? 'SRV' : 'HW'))
      : (r.ITEM_TYPE || (item.isService ? 'SRV' : 'HW'));
    const billingPlace = getBillingPlaceByType(r.ITEM_TYPE);

    const desc = reviewDescriptionFromRef(r);
    const qty   = Number(r.QUANTITY || 1);
    const cur   = 'BRL';
    const unit  = Number(r.SALE || r.PRICE || 0);
    const total = unit * qty;
    const unitStr  = formatValueForReview(unit, cur);
    const totalStr = formatValueForReview(total, cur);
    const fornecedorStr = fornecedorLabelForReviewItem(item);

    html += ''
      + '<tr style="border-bottom:1px solid #f0f2f7;">'
      +   '<td style="padding:6px 8px;min-width:220px;">'+escapeHtmlRev(desc)+'</td>'
      +   '<td style="padding:6px 8px;min-width:120px;">'+escapeHtmlRev(fornecedorStr)+'</td>'
      +   '<td style="padding:6px 8px;text-align:right;">'+qty+'</td>'
      +   '<td style="padding:6px 8px;text-align:right;white-space:nowrap;">'+unitStr+'</td>'
      +   '<td style="padding:6px 8px;text-align:right;white-space:nowrap;">'+totalStr+'</td>'
      +   '<td style="padding:6px 8px;text-align:center;">'
      +     '<span style="display:inline-flex;align-items:center;padding:3px 8px;border:1px solid #dfe3f0;background:#f7f8fc;border-radius:999px;font-size:11.5px;">'
      +       escapeHtmlRev(itemTypeLabel)
      +     '</span>'
      +   '</td>'
      +   '<td style="padding:6px 8px;">'
      +     '<span style="display:inline-flex;align-items:center;padding:3px 8px;border:1px solid #dfe3f0;background:#f7f8fc;border-radius:999px;font-size:11.5px;">'
      +       escapeHtmlRev(billingPlace)
      +     '</span>'
      +   '</td>'
      + '</tr>';
  });

  html += '</tbody></table></div>';
  container.innerHTML = html;
}

function escapeHtmlRev(text) {
  if (text == null || text === '') return '';
  var s = String(text);
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// re-render automático quando produtos mudarem (debounce reduz reflow na tabela do passo 3)
var _step3ReviewDebounceTimer = null;
document.addEventListener('app:changed', function(e){
  if (e.detail && (e.detail.source === 'products' || e.detail.source === 'services' || e.detail.source === 'deal')) {
    clearTimeout(_step3ReviewDebounceTimer);
    _step3ReviewDebounceTimer = setTimeout(function(){
      _step3ReviewDebounceTimer = null;
      renderStep3ReviewTable();
    }, 150);
  }
});
