// js/services.js
(function () {
  // =========================
  // SAFE GLOBALS / DEFAULTS
  // =========================
  window.AppState = window.AppState || {};
  window.ALL_SERVICES = window.ALL_SERVICES || [];
  window.SELECTED_SERVICES_CATALOG = window.SELECTED_SERVICES_CATALOG || {};
  window.MANUAL_SERVICES = window.MANUAL_SERVICES || [];

  window.SERVICE_NEXT_START = window.SERVICE_NEXT_START || 0;
  window.SERVICE_SEARCH_TEXT = window.SERVICE_SEARCH_TEXT || '';

  // Usar as mesmas constantes de products.js (ou definir aqui se não estiverem globais)
  const DEFAULT_FACTOR_SVC = (typeof window.DEFAULT_FACTOR !== 'undefined') ? window.DEFAULT_FACTOR : 1.3;
  const MIN_FACTOR_SVC = (typeof window.MIN_FACTOR !== 'undefined') ? window.MIN_FACTOR : 1.3;

  function getServicoInteratellFornecedorLabel() {
    return window.SERVICO_INTERATELL_FORNECEDOR_LABEL || "Serviço Interatell";
  }

  // =========================
  // HELPERS
  // =========================
  /**
   * Helper robusto para verificar se um valor do Bitrix24 indica serviço.
   * Usa o helper global se disponível, senão implementa localmente.
   * @param {*} v - Valor do campo IS_SERVICE do Bitrix24
   * @returns {boolean} - true se for serviço, false caso contrário
   */
  function isTruthyServiceFlag(v) {
    // Usar helper global se disponível (do products.js)
    if (typeof window.isTruthyServiceFlag === 'function') {
      return window.isTruthyServiceFlag(v);
    }
    
    // Implementação local (fallback)
    if (v === null || v === undefined) return false;
    if (v === true) return true;
    
    if (typeof v === 'string' || typeof v === 'number') {
      const s = String(v).trim().toUpperCase();
      return s === 'Y' || s === 'TRUE' || s === '1';
    }
    
    if (Array.isArray(v)) {
      if (!v.length) return false;
      return isTruthyServiceFlag(v[0]);
    }
    
    if (typeof v === 'object') {
      if ('VALUE' in v) return isTruthyServiceFlag(v.VALUE);
      if ('value' in v) return isTruthyServiceFlag(v.value);
      return false;
    }
    
    return false;
  }
  
  // Manter isTrueBx para compatibilidade (mas usar isTruthyServiceFlag quando possível)
  function isTrueBx(v) {
    return isTruthyServiceFlag(v);
  }

  function getServiceEbRate() {
    if (typeof window.getEbRateByClient === 'function') {
      return window.getEbRateByClient();
    }
    const isIsento = !!(typeof window.CLIENT_OPTIONS === 'object' && window.CLIENT_OPTIONS && window.CLIENT_OPTIONS.isentoICMS);
    return isIsento ? 0.6 : 0.565;
  }

  function unwrapBxValueSvc(v) {
    // Usar função global se disponível (do products.js)
    if (typeof window.unwrapBxValue === 'function') return window.unwrapBxValue(v);

    // Implementação local (fallback) - mesma lógica do products.js
    if (v === null || v === undefined) return '';
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);

    if (Array.isArray(v)) {
      if (!v.length) return '';
      const first = v[0];
      if (first && typeof first === 'object') {
        // Prioridade: value (para ENUMs com {valueId, value})
        if ('value' in first) return String(first.value ?? '');
        if ('VALUE' in first) return String(first.VALUE ?? '');
        if ('valueId' in first) return String(first.valueId ?? '');
        if ('VALUE_ID' in first) return String(first.VALUE_ID ?? '');
        if ('NAME' in first) return String(first.NAME ?? '');
        if ('name' in first) return String(first.name ?? '');
      }
      return String(first ?? '');
    }

    if (typeof v === 'object') {
      // Prioridade: value (para ENUMs com {valueId, value})
      if ('value' in v) return String(v.value ?? '');
      if ('VALUE' in v) return String(v.VALUE ?? '');
      if ('valueId' in v) return String(v.valueId ?? '');
      if ('VALUE_ID' in v) return String(v.VALUE_ID ?? '');
      if ('NAME' in v) return String(v.NAME ?? '');
      if ('name' in v) return String(v.name ?? '');
    }
    return String(v);
  }

  function normalizeNumberSvc(v) {
    if (typeof window.normalizeNumber === 'function') return window.normalizeNumber(v);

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

  function formatByCurrencySvc(value, currencyId) {
    if (typeof window.formatByCurrency === 'function') return window.formatByCurrency(value, currencyId);

    const num = Number(value);
    const curr = (currencyId || 'BRL').toUpperCase();
    if (isNaN(num)) return curr === 'USD' ? '0.00' : '0,00';

    if (curr === 'USD') return num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return num.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function calcLucroEMargemSvc(cost, sale, ebRate) {
    if (typeof window.calcLucroEMargem_fromCostSale === 'function') {
      return window.calcLucroEMargem_fromCostSale(cost, sale, ebRate);
    }
    const costVal = Number(cost) || 0;
    const saleVal = Number(sale) || 0;
    const rate = (typeof ebRate === 'number' ? ebRate : 0.565);
    if (costVal <= 0 || saleVal <= 0) return { lucro: 0, empresaBruta: 0, empresaLiquida: 0, margemPercent: 0 };

    const lucro = saleVal - costVal;
    const empresaBruta = lucro * rate;
    const empresaLiquida = lucro - empresaBruta;
    const margemPercent = (empresaLiquida / saleVal) * 100;
    return { lucro, empresaBruta, empresaLiquida, margemPercent };
  }

  function getCommissionRateByMarginSvc(m) {
    if (typeof window.getCommissionRateByMargin === 'function') return window.getCommissionRateByMargin(m);

    const margem = Number(m) || 0;
    if (margem >= 10 && margem <= 12.99) return 0.7;
    if (margem >= 13 && margem <= 13.99) return 1.5;
    if (margem >= 14 && margem <= 14.99) return 2.1;
    if (margem >= 15 && margem <= 16.99) return 2.4;
    if (margem >= 17) return 2.7;
    return 0;
  }

  function calcCommissionSvc(margemPercent, saleVal) {
    if (typeof window.calcCommission_fromMarginSale === 'function') {
      return window.calcCommission_fromMarginSale(margemPercent, saleVal);
    }
    const ratePercent = getCommissionRateByMarginSvc(margemPercent);
    const sale = Number(saleVal) || 0;
    const commissionValue = sale * (ratePercent / 100);
    return { ratePercent, commissionValue };
  }

  function escapeHtmlSvc(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);

    const s = String(str ?? '');
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // =========================
  // LOAD SERVICES (from DEAL PRODUCTS)
  // =========================
  function loadServices(reset = true) {
    const container = document.getElementById('service-catalog-container');
    if (!container) {
      
      return;
    }

    const S = window.AppState || (window.AppState = {});
    const allProducts = (Array.isArray(S.ALL_PRODUCTS) && S.ALL_PRODUCTS.length)
      ? S.ALL_PRODUCTS
      : (Array.isArray(window.ALL_PRODUCTS) ? window.ALL_PRODUCTS : []);

    if (!allProducts || !allProducts.length) {
      container.innerHTML = '<div class="alert">Carregue primeiro os produtos do negócio (botão "Carregar produtos").</div>';
      return;
    }

    const serviceItems = (allProducts || []).filter(function (p) {
      // Determinar se é serviço pelo mesmo critério usado no grid de produtos
      if (typeof window.inferItemTypeFromProduct === 'function') {
        const code = window.inferItemTypeFromProduct(p);
        if (code !== 'SRV') return false;
      } else if (p.ITEM_TYPE && String(p.ITEM_TYPE).toUpperCase() !== 'SRV') {
        return false;
      }
      return true;
    });

    // Guardar para compatibilidade com outras partes do sistema
    window.ALL_SERVICES = serviceItems.slice();

    if (!serviceItems.length) {
      window.SELECTED_SERVICES_CATALOG = {};
      S.SELECTED_SERVICES_CATALOG = {};
      container.innerHTML = '<div class="hint">Nenhum serviço encontrado nas linhas de produto do negócio.</div>';
      if (typeof window.emitAppChange === 'function') window.emitAppChange('services');
      return;
    }

    if (reset) window.SERVICE_NEXT_START = 0;

    renderServiceCatalog(serviceItems);
  }

  // =========================
  // RENDER CATALOG
  // =========================
  function renderServiceCatalog(items) {
    const container = document.getElementById('service-catalog-container');
    if (!container) {
      
      return;
    }

    const S = window.AppState || (window.AppState = {});

    const onlyServices = Array.isArray(items) ? items : [];

    function stripCatalogText(v) {
      const raw = String(v ?? '');
      if (typeof window.stripHtml === 'function') return window.stripHtml(raw).trim();
      return raw.replace(/<[^>]+>/g, '').trim();
    }

    let html = ''
      + '<div class="product-list-visual">'
      + '<div class="product-table-wrapper">'
      + '<table class="product-table service-table">'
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

    onlyServices.forEach(function (s) {
      const currVal = 'BRL';

      const globalSel = window.SELECTED_SERVICES_CATALOG || {};
      const selected = (S.SELECTED_SERVICES_CATALOG || {})[s.ID] || globalSel[s.ID];
      const custo = selected ? normalizeNumberSvc(selected.COST) : 0;

      const fatorBase = selected ? normalizeNumberSvc(selected.FACTOR) : DEFAULT_FACTOR_SVC;
      const fator = (fatorBase > 0 ? fatorBase : DEFAULT_FACTOR_SVC);

      const venda = custo * fator;

      const ebRate = getServiceEbRate();
      const calc = calcLucroEMargemSvc(custo, venda, ebRate);
      const marginUsada = calc.margemPercent;

      const com = calcCommissionSvc(marginUsada, venda);
      const ratePercent = com.ratePercent;
      const commissionValue = com.commissionValue;

      const qty = selected ? normalizeNumberSvc(selected.QUANTITY) : normalizeNumberSvc(s.QUANTITY || 1);

      const svcSku = String(
        (selected && (selected.SKU || selected.PROPERTY_319)) || s.SKU || s.PROPERTY_319 || ''
      ).trim();
      const svcPart = typeof window.getDisplayPartNumberForRow === 'function'
        ? String(window.getDisplayPartNumberForRow(s, selected) || '').trim()
        : String((selected && selected.NAME) || s.NAME || '').trim();
      const displayNameForDesc = stripCatalogText((selected && selected.NAME) || s.NAME || '');
      const srcDescStep3 = Object.assign({}, s, selected || {});
      var descCatalog = '';
      if (typeof window.mergeProductDescriptionFromBitrix === 'function') {
        descCatalog = String(window.mergeProductDescriptionFromBitrix(srcDescStep3) || '').trim();
      }
      if (!descCatalog && typeof window.extractProductDescriptionDeep === 'function') {
        descCatalog = String(window.extractProductDescriptionDeep(srcDescStep3) || '').trim();
      }
      if (!descCatalog) {
        descCatalog = stripCatalogText(
          (selected && selected.DESCRIPTION && String(selected.DESCRIPTION).trim()) ||
            (s.DESCRIPTION && String(s.DESCRIPTION).trim()) ||
            ''
        );
      }
      if (typeof window.stripDescriptionIfSameAsRefStrings === 'function') {
        descCatalog = window.stripDescriptionIfSameAsRefStrings(descCatalog, [svcPart, svcSku, displayNameForDesc]);
      }
      const svcNcm = String(
        (selected && (selected.NCM || selected.PROPERTY_175)) || s.NCM || s.PROPERTY_175 || ''
      ).trim();
      const svcOrigin = String(
        (selected && (selected.ORIGIN || selected.PROPERTY_323)) || s.ORIGIN || s.PROPERTY_323 || ''
      ).trim();

      const svcFornecedorLabel = getServicoInteratellFornecedorLabel();

      const rowClass = 'product-row is-selected';

      html += ''
        + '<tr class="' + rowClass + '" data-svc-row="' + s.ID + '">'
        + '<td class="col-toggle"><button type="button" class="row-toggle" data-svc-toggle-row="' + s.ID + '" aria-expanded="false">+</button></td>'
        + '<td class="col-desc col-desc--sku-pn">'
        + '<div class="prod-block">'
        + '<div class="prod-sku-pn" role="group" aria-label="SKU e Part number">'
        + '<div class="prod-sku-pn__col">'
        + '<div class="prod-sku-pn__label">SKU</div>'
        + '<div class="prod-sku-pn__value">' + escapeHtmlSvc(svcSku || '—') + '</div>'
        + '</div>'
        + '<div class="prod-sku-pn__col">'
        + '<div class="prod-sku-pn__label">Part number</div>'
        + '<div class="prod-sku-pn__value">' + escapeHtmlSvc(svcPart || '—') + '</div>'
        + '</div>'
        + '</div>'
        + '</div>'
        + '</td>'
        + '<td class="col-qtd"><input class="prod-input" type="number" min="1" value="' + qty + '" data-svc-qty-for="' + s.ID + '"></td>'
        + '<td class="col-moeda">BRL<input type="hidden" data-svc-currency-for="' + s.ID + '" value="BRL"></td>'
        + '<td class="col-custo"><input class="prod-input" type="text" value="' + formatByCurrencySvc(custo, currVal) + '" data-svc-cost-for="' + s.ID + '"></td>'
        + '<td class="col-fator"><input class="prod-input" type="number" min="' + MIN_FACTOR_SVC + '" step="0.01" value="' + fator.toFixed(3) + '" data-svc-factor-for="' + s.ID + '"></td>'
        + '<td class="col-sale"><input class="prod-input" type="text" value="' + formatByCurrencySvc(venda, currVal) + '" data-svc-sale-for="' + s.ID + '"></td>'
        + '<td class="col-margem"><input class="prod-input" type="text" value="' + marginUsada.toFixed(2) + '" data-svc-margin-for="' + s.ID + '" data-svc-margin-val="' + marginUsada.toFixed(2) + '" readonly></td>'
        + '<td class="col-comissao"><input class="prod-input" type="text" value="' + formatByCurrencySvc(commissionValue, currVal) + '" title="Comissão ' + ratePercent.toFixed(1) + '%" data-svc-commission-for="' + s.ID + '" readonly></td>'
        + '</tr>'
        + '<tr class="details-row" data-svc-details="' + s.ID + '" style="display:none;">'
        + '<td colspan="9">'
        + '<div class="details-panel details-panel--auto">'
        + '<div class="details-box details-box--sm"><div class="details-label">SKU</div><div class="details-value">' + escapeHtmlSvc(svcSku || '—') + '</div></div>'
        + '<div class="details-box details-box--sm"><div class="details-label">Part number</div><div class="details-value">' + escapeHtmlSvc(svcPart || '—') + '</div></div>'
        + '<div class="details-box details-box--desc"><div class="details-label">Descrição</div><div class="details-value">' + (descCatalog ? escapeHtmlSvc(descCatalog).replace(/\n/g, '<br>') : '—') + '</div></div>'
        + '<div class="details-box details-box--sm"><div class="details-label">NCM</div><div class="details-value">' + escapeHtmlSvc(svcNcm || '—') + '</div></div>'
        + '<div class="details-box details-box--sm"><div class="details-label">Origem</div><div class="details-value">' + escapeHtmlSvc(svcOrigin || '—') + '</div></div>'
        + '<div class="details-box details-box--fornecedor"><div class="details-label">Fornecedor</div><div class="details-value">' + escapeHtmlSvc(svcFornecedorLabel) + '</div></div>'
        + '</div>'
        + '</td>'
        + '</tr>';
    });

    html += '</tbody></table></div></div>';
    container.innerHTML = html;

    // ---------- DROPDOWN TOGGLE ----------
    container.querySelectorAll('[data-svc-toggle-row]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = this.getAttribute('data-svc-toggle-row');
        const details = container.querySelector('[data-svc-details="' + id + '"]');
        if (!details) return;

        const isOpen = details.style.display !== 'none';
        details.style.display = isOpen ? 'none' : '';
        this.textContent = isOpen ? '+' : '–';
        this.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      });
    });

    // ---------- COST ----------
    container.querySelectorAll('[data-svc-cost-for]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const id = this.getAttribute('data-svc-cost-for');
        recalcServiceFromCostOrFactor(id);

        syncServiceCatalogRow(id, true);
      });

      inp.addEventListener('blur', function () {
        const id = this.getAttribute('data-svc-cost-for');
        const currSel = container.querySelector('[data-svc-currency-for="' + id + '"]');
        const currVal = currSel ? currSel.value : 'BRL';
        const num = normalizeNumberSvc(this.value);
        this.value = formatByCurrencySvc(num, currVal);
      });
    });

    // ---------- FACTOR ----------
    container.querySelectorAll('[data-svc-factor-for]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const id = this.getAttribute('data-svc-factor-for');
        recalcServiceFromCostOrFactor(id);

        syncServiceCatalogRow(id, true);
      });
    });

    // ---------- SALE ----------
    container.querySelectorAll('[data-svc-sale-for]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        const id = this.getAttribute('data-svc-sale-for');
        recalcServiceFromSale(id);

        syncServiceCatalogRow(id, true);
      });

      inp.addEventListener('blur', function () {
        const id = this.getAttribute('data-svc-sale-for');
        const currSel = container.querySelector('[data-svc-currency-for="' + id + '"]');
        const currVal = currSel ? currSel.value : 'BRL';
        const num = normalizeNumberSvc(this.value);
        this.value = formatByCurrencySvc(num, currVal);
      });
    });

    // ---------- QTY / CURRENCY ----------
    container.querySelectorAll('[data-svc-qty-for],[data-svc-currency-for]').forEach(function (inp) {
      const handler = function () {
        const id = this.getAttribute('data-svc-qty-for')
          || this.getAttribute('data-svc-currency-for');

        if (this.hasAttribute('data-svc-currency-for')) {
          const currVal = this.value;

          const costInput = container.querySelector('[data-svc-cost-for="' + id + '"]');
          const saleInput = container.querySelector('[data-svc-sale-for="' + id + '"]');
          const commInput = container.querySelector('[data-svc-commission-for="' + id + '"]');

          if (costInput) {
            const costNum = normalizeNumberSvc(costInput.value);
            costInput.value = formatByCurrencySvc(costNum, currVal);
          }
          if (saleInput) {
            const saleNum = normalizeNumberSvc(saleInput.value);
            saleInput.value = formatByCurrencySvc(saleNum, currVal);
          }
          if (commInput) {
            const commNum = normalizeNumberSvc(commInput.value);
            commInput.value = formatByCurrencySvc(commNum, currVal);
          }
        }

        recalcServiceFromCostOrFactor(id);

        syncServiceCatalogRow(id, true);
      };

      inp.addEventListener('input', handler);
      inp.addEventListener('change', handler);
    });

    if (!window.SELECTED_SERVICES_CATALOG) window.SELECTED_SERVICES_CATALOG = {};
    if (!S.SELECTED_SERVICES_CATALOG) S.SELECTED_SERVICES_CATALOG = {};
    const allowedSvc = new Set(onlyServices.map(function (s) { return String(s.ID); }));
    Object.keys(window.SELECTED_SERVICES_CATALOG).forEach(function (k) {
      if (!allowedSvc.has(String(k))) {
        delete window.SELECTED_SERVICES_CATALOG[k];
        if (S.SELECTED_SERVICES_CATALOG) delete S.SELECTED_SERVICES_CATALOG[k];
      }
    });
    onlyServices.forEach(function (s) {
      syncServiceCatalogRow(s.ID, true);
    });
  }

  // =========================
  // RECALCS
  // =========================
  function recalcServiceFromCostOrFactor(id) {
    const container = document.getElementById('service-catalog-container');
    if (!container) return;

    const costInput = container.querySelector('[data-svc-cost-for="' + id + '"]');
    const factorInput = container.querySelector('[data-svc-factor-for="' + id + '"]');
    if (!costInput || !factorInput) return;

    const costVal = normalizeNumberSvc(costInput.value);
    const factorVal = normalizeNumberSvc(factorInput.value || DEFAULT_FACTOR_SVC);

    const currSel = container.querySelector('[data-svc-currency-for="' + id + '"]');
    const currVal = currSel ? currSel.value : 'BRL';

    const saleVal = costVal * (factorVal || DEFAULT_FACTOR_SVC);

    const ebRate = getServiceEbRate();
    const calc = calcLucroEMargemSvc(costVal, saleVal, ebRate);
    const margem = calc.margemPercent;

    const com = calcCommissionSvc(margem, saleVal);
    const ratePercent = com.ratePercent;
    const commissionValue = com.commissionValue;

    const saleInput = container.querySelector('[data-svc-sale-for="' + id + '"]');
    const marginInput = container.querySelector('[data-svc-margin-for="' + id + '"]');
    const commissionInput = container.querySelector('[data-svc-commission-for="' + id + '"]');

    if (saleInput) saleInput.value = formatByCurrencySvc(saleVal, currVal);

    if (marginInput) {
      marginInput.dataset.svcMarginVal = margem.toFixed(2);
      marginInput.value = margem.toFixed(2);
    }

    if (commissionInput) {
      commissionInput.value = formatByCurrencySvc(commissionValue, currVal);
      commissionInput.title = 'Comissão ' + ratePercent.toFixed(1) + '%';
    }
  }

  function recalcServiceFromSale(id) {
    const container = document.getElementById('service-catalog-container');
    if (!container) return;

    const costInput = container.querySelector('[data-svc-cost-for="' + id + '"]');
    const saleInput = container.querySelector('[data-svc-sale-for="' + id + '"]');
    if (!costInput || !saleInput) return;

    const costVal = normalizeNumberSvc(costInput.value);
    const saleVal = normalizeNumberSvc(saleInput.value);

    const currSel = container.querySelector('[data-svc-currency-for="' + id + '"]');
    const currVal = currSel ? currSel.value : 'BRL';

    const ebRate = getServiceEbRate();
    const calc = calcLucroEMargemSvc(costVal, saleVal, ebRate);
    const margem = calc.margemPercent;

    const com = calcCommissionSvc(margem, saleVal);
    const ratePercent = com.ratePercent;
    const commissionValue = com.commissionValue;

    const marginInput = container.querySelector('[data-svc-margin-for="' + id + '"]');
    const commissionInput = container.querySelector('[data-svc-commission-for="' + id + '"]');

    saleInput.value = formatByCurrencySvc(saleVal, currVal);

    if (marginInput) {
      marginInput.dataset.svcMarginVal = margem.toFixed(2);
      marginInput.value = margem.toFixed(2);
    }

    if (commissionInput) {
      commissionInput.value = formatByCurrencySvc(commissionValue, currVal);
      commissionInput.title = 'Comissão ' + ratePercent.toFixed(1) + '%';
    }
  }

  // =========================
  // SYNC SELECTED
  // =========================
  function syncServiceCatalogRow(id, checked) {
    const container = document.getElementById('service-catalog-container');
    if (!container) return;

    const svc = (window.ALL_SERVICES || []).find(function (x) { return String(x.ID) === String(id); });
    if (!svc) return;

    const costInput = container.querySelector('[data-svc-cost-for="' + id + '"]');
    const factorInput = container.querySelector('[data-svc-factor-for="' + id + '"]');
    const saleInput = container.querySelector('[data-svc-sale-for="' + id + '"]');
    const marginInput = container.querySelector('[data-svc-margin-for="' + id + '"]');

    const costVal = costInput ? normalizeNumberSvc(costInput.value) : 0;
    const factorVal = factorInput ? normalizeNumberSvc(factorInput.value || DEFAULT_FACTOR_SVC) : DEFAULT_FACTOR_SVC;
    const saleVal = saleInput ? normalizeNumberSvc(saleInput.value) : (costVal * (factorVal || DEFAULT_FACTOR_SVC));

    let marginVal = '0';
    if (marginInput) marginVal = marginInput.value || marginInput.dataset.svcMarginVal || '0';

    const qtyEl = container.querySelector('[data-svc-qty-for="' + id + '"]');
    const qtyVal = normalizeNumberSvc(qtyEl ? qtyEl.value : '1');

    const currVal = 'BRL';

    const margemNum = Number(marginVal) || 0;
    const com = calcCommissionSvc(margemNum, saleVal);
    const ratePercent = com.ratePercent;
    const commissionValue = com.commissionValue;

    if (checked) {
      const cf = window.PRODUCT_CUSTOM_FIELDS || {};
      const serviceData = {
        ID: String(id),
        NAME: (typeof window.normalizeTextValue === 'function')
          ? window.normalizeTextValue(svc.NAME || svc.DESCRIPTION || '')
          : (svc.NAME || svc.DESCRIPTION || ''),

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

        EB_RATE: getServiceEbRate(),

        COMMISSION_RATE: ratePercent,
        COMMISSION: commissionValue,

        GROUP: '',
        ITEM_TYPE: 'SRV',

        // mesmos campos de produto (fallbacks para PROPERTY_319/PROPERTY_323 e UF_*)
        SKU: unwrapBxValueSvc(svc.SKU || (svc.PROPERTY_319) || (cf && cf.SKU && svc[cf.SKU]) || svc.PRODUCT_XML_ID || svc.productXmlId || svc.xmlId || svc.UF_SKU || svc.UF_CRM_SKU || ''),
        PARTNUMBER: unwrapBxValueSvc(svc.PARTNUMBER || ''),
        PARTNUMBER_TYPE: unwrapBxValueSvc(svc.PARTNUMBER_TYPE || ''),
        NCM: unwrapBxValueSvc(svc.NCM || (cf && cf.NCM && svc[cf.NCM]) || svc.UF_NCM || svc.UF_CRM_NCM || ''),
        ORIGIN: unwrapBxValueSvc(svc.ORIGIN || (cf && cf.ORIGIN && svc[cf.ORIGIN]) || svc.ORIGEM || svc.PROPERTY_323 || svc.UF_ORIGIN || svc.UF_ORIGEM || svc.UF_CRM_ORIGIN || svc.UF_CRM_ORIGEM || ''),

        FORNECEDOR_LABEL: getServicoInteratellFornecedorLabel(),
        PROPERTY_327: getServicoInteratellFornecedorLabel(),

        LOADED_FROM_VERSION: !!svc.LOADED_FROM_VERSION
      };

      window.SELECTED_SERVICES_CATALOG[id] = serviceData;

      if (!window.AppState.SELECTED_SERVICES_CATALOG) window.AppState.SELECTED_SERVICES_CATALOG = {};
      window.AppState.SELECTED_SERVICES_CATALOG[id] = serviceData;

    } else {
      delete window.SELECTED_SERVICES_CATALOG[id];

      if (window.AppState.SELECTED_SERVICES_CATALOG) {
        delete window.AppState.SELECTED_SERVICES_CATALOG[id];
      }
    }

    if (typeof window.emitAppChange === 'function') {
      window.emitAppChange('services');
    }
  }

  // =========================
  // MANUAL SERVICES
  // =========================
  function renderManualServiceRows() {
    const container = document.getElementById('service-rows');
    if (!container) return;

    if (!window.MANUAL_SERVICES.length) {
      container.innerHTML = '';
      const sum = document.getElementById('service-summary');
      if (sum) sum.innerText = '';
      return;
    }

    let html = '';
    window.MANUAL_SERVICES.forEach(function (s, idx) {
      const svcName = (typeof window.normalizeTextValue === 'function')
        ? window.normalizeTextValue(s.NAME || s.DESCRIPTION || '')
        : String(s.NAME || s.DESCRIPTION || '');
      html += ''
        + '<div class="service-row" data-manual-idx="' + idx + '">'
        + '<div>' + escapeHtmlSvc(svcName || '') + '</div>'
        + '<div>' + escapeHtmlSvc(getServicoInteratellFornecedorLabel()) + '</div>'
        + '<div>' + escapeHtmlSvc(s.QUANTITY || 1) + '</div>'
        + '<div>' + escapeHtmlSvc(Number(s.SALE || 0).toFixed(2)) + '</div>'
        + '<div>BRL</div>'
        + '</div>';
    });
    container.innerHTML = html;

    let totalBRL = 0;
    window.MANUAL_SERVICES.forEach(function (s) {
      const totalItem = (Number(s.SALE) || 0) * (Number(s.QUANTITY) || 1);
      totalBRL += totalItem;
    });

    const sum = document.getElementById('service-summary');
    if (sum) {
      sum.innerText = 'Total serviços manuais: BRL ' + totalBRL.toFixed(2);
    }
  }

  function addManualService() {
    const descEl = document.getElementById('new-svc-desc');
    const qtdEl = document.getElementById('new-svc-qtd');
    const priceEl = document.getElementById('new-svc-price');
    const desc = (descEl ? descEl.value : '').trim();
    const qtd = normalizeNumberSvc((qtdEl ? qtdEl.value : '1') || '1');
    const price = normalizeNumberSvc((priceEl ? priceEl.value : '0') || '0');
    const currency = 'BRL';

    if (!desc) { alert('Informe a descrição do serviço.'); return; }
    if (price <= 0) { alert('Informe um valor para o serviço.'); return; }

    const serviceData = {
      NAME: desc,
      GROUP: '',
      QUANTITY: qtd || 1,
      SALE: price,
      PRICE: price,
      CURRENCY_ID: currency,

      // mesmos campos numéricos dos produtos
      COST: 0,
      FACTOR: 1,
      MARGEM: '0',
      MARGIN: '0',
      MARGEM_ISENTO: '0',
      MARGEM_NAO_ISENTO: '0',

      EB_RATE: getServiceEbRate(),
      COMMISSION_RATE: 0,
      COMMISSION: 0,

      ITEM_TYPE: 'SRV',

      // mesmos campos de identificação dos produtos
      SKU: '',
      PARTNUMBER: '',
      PARTNUMBER_TYPE: '',
      NCM: '',
      ORIGIN: '',

      FORNECEDOR_LABEL: getServicoInteratellFornecedorLabel(),
      PROPERTY_327: getServicoInteratellFornecedorLabel()
    };

    window.MANUAL_SERVICES.push(serviceData);

    if (!window.AppState.MANUAL_SERVICES) window.AppState.MANUAL_SERVICES = [];
    window.AppState.MANUAL_SERVICES.push(serviceData);

    if (descEl) descEl.value = '';
    if (priceEl) priceEl.value = '';
    if (qtdEl) qtdEl.value = '1';

    renderManualServiceRows();

    if (typeof window.emitAppChange === 'function') {
      window.emitAppChange('services');
    }
  }

  /**
   * Tabela somente leitura no mesmo layout do passo 3 (serviços) — revisão final.
   */
  function buildReviewStep3ServiceTableBlock(items, title, totalsLabel) {
    var totalBRL = 0;
    var bodyHtml = '';
    var currVal = 'BRL';
    var S = window.AppState || {};
    var all = S.ALL_PRODUCTS || window.ALL_PRODUCTS || [];

    function findCatalogRowForService(r) {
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

    function stripCat(v) {
      var raw = String(v ?? '');
      if (typeof window.stripHtml === 'function') return window.stripHtml(raw).trim();
      return raw.replace(/<[^>]+>/g, '').trim();
    }

    (items || []).forEach(function (it) {
      var r = it.ref || {};
      var catalog = findCatalogRowForService(r);
      var p = catalog || {};
      var selected = r;

      var qty = normalizeNumberSvc(r.QUANTITY || 1);
      var custo = normalizeNumberSvc(r.COST);
      var fatorBase = normalizeNumberSvc(r.FACTOR);
      var fator = (fatorBase > 0 ? fatorBase : DEFAULT_FACTOR_SVC);
      var venda = normalizeNumberSvc(r.SALE);
      if (!venda && custo) venda = custo * fator;
      if (!venda) venda = custo * fator;

      var ebRate = getServiceEbRate();
      var calc = calcLucroEMargemSvc(custo, venda, ebRate);
      var marginUsada = calc.margemPercent;
      var com = calcCommissionSvc(marginUsada, venda);
      var ratePercent = com.ratePercent;
      var commissionValue = com.commissionValue;

      var svcSku = String(
        (selected && (selected.SKU || selected.PROPERTY_319)) || p.SKU || p.PROPERTY_319 || ''
      ).trim();
      var svcPart = typeof window.getDisplayPartNumberForRow === 'function'
        ? String(window.getDisplayPartNumberForRow(p, selected) || '').trim()
        : String((selected && selected.NAME) || p.NAME || '').trim();
      var displayNameRev = stripCat((selected && selected.NAME) || p.NAME || '');

      var descSource = Object.assign({}, p, selected);
      var descCatalog = '';
      if (typeof window.mergeProductDescriptionFromBitrix === 'function') {
        descCatalog = String(window.mergeProductDescriptionFromBitrix(descSource) || '').trim();
      }
      if (!descCatalog && typeof window.extractProductDescriptionDeep === 'function') {
        descCatalog = String(window.extractProductDescriptionDeep(descSource) || '').trim();
      }
      if (!descCatalog) {
        descCatalog = stripCat(
          (p.DESCRIPTION && String(p.DESCRIPTION).trim()) ||
            (selected && selected.DESCRIPTION && String(selected.DESCRIPTION).trim()) ||
            ''
        );
      }
      if (typeof window.stripDescriptionIfSameAsRefStrings === 'function') {
        descCatalog = window.stripDescriptionIfSameAsRefStrings(descCatalog, [svcPart, svcSku, displayNameRev]);
      }
      var svcNcm = String(
        (selected && (selected.NCM || selected.PROPERTY_175)) || p.NCM || p.PROPERTY_175 || ''
      ).trim();
      var svcOrigin = String(
        (selected && (selected.ORIGIN || selected.PROPERTY_323)) || p.ORIGIN || p.PROPERTY_323 || ''
      ).trim();
      var svcFornecedorLabel = getServicoInteratellFornecedorLabel();
      if (r.FORNECEDOR_LABEL && String(r.FORNECEDOR_LABEL).trim()) {
        svcFornecedorLabel = stripCat(r.FORNECEDOR_LABEL);
      }

      var rowId = String(it.id || r.ID || 'svc').replace(/"/g, '');
      var loadedFromVersion = r.LOADED_FROM_VERSION === true;
      var isExpanded = loadedFromVersion;
      var toggleBtn = isExpanded ? '–' : '+';
      var detailsStyleAttr = isExpanded ? '' : ' style="display:none;"';
      totalBRL += venda * qty;

      bodyHtml +=
        '<tr class="product-row is-selected review-readonly">' +
        '<td class="col-toggle">' +
        '<button type="button" class="row-toggle" data-review-svc-toggle-row="' + escapeHtmlSvc(rowId) + '" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' + toggleBtn + '</button>' +
        '</td>' +
        '<td class="col-desc col-desc--sku-pn">' +
        '<div class="prod-block">' +
        '<div class="prod-sku-pn" role="group" aria-label="SKU e Part number">' +
        '<div class="prod-sku-pn__col">' +
        '<div class="prod-sku-pn__label">SKU</div>' +
        '<div class="prod-sku-pn__value">' + escapeHtmlSvc(svcSku || '—') + '</div>' +
        '</div>' +
        '<div class="prod-sku-pn__col">' +
        '<div class="prod-sku-pn__label">Part number</div>' +
        '<div class="prod-sku-pn__value">' + escapeHtmlSvc(svcPart || '—') + '</div>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '</td>' +
        '<td class="col-qtd"><span class="review-cell-value">' + escapeHtmlSvc(String(qty)) + '</span></td>' +
        '<td class="col-moeda">' + escapeHtmlSvc(currVal) + '</td>' +
        '<td class="col-custo"><span class="review-cell-value">' + escapeHtmlSvc(formatByCurrencySvc(custo, currVal)) + '</span></td>' +
        '<td class="col-fator"><span class="review-cell-value">' + escapeHtmlSvc(fator.toFixed(3)) + '</span></td>' +
        '<td class="col-sale"><span class="review-cell-value">' + escapeHtmlSvc(formatByCurrencySvc(venda, currVal)) + '</span></td>' +
        '<td class="col-margem"><span class="review-cell-value">' + escapeHtmlSvc(marginUsada.toFixed(2)) + '</span></td>' +
        '<td class="col-comissao"><span class="review-cell-value" title="Comissão ' + ratePercent.toFixed(1) + '%">' + escapeHtmlSvc(formatByCurrencySvc(commissionValue, currVal)) + '</span></td>' +
        '</tr>' +
        '<tr class="details-row"' + detailsStyleAttr + ' data-review-svc-details="' + escapeHtmlSvc(rowId) + '">' +
        '<td colspan="9">' +
        '<div class="details-panel details-panel--auto">' +
        '<div class="details-box details-box--sm"><div class="details-label">SKU</div><div class="details-value">' + escapeHtmlSvc(svcSku || '—') + '</div></div>' +
        '<div class="details-box details-box--sm"><div class="details-label">Part number</div><div class="details-value">' + escapeHtmlSvc(svcPart || '—') + '</div></div>' +
        '<div class="details-box details-box--desc"><div class="details-label">Descrição</div><div class="details-value">' + (descCatalog ? escapeHtmlSvc(descCatalog).replace(/\n/g, '<br>') : '—') + '</div></div>' +
        '<div class="details-box details-box--sm"><div class="details-label">NCM</div><div class="details-value">' + escapeHtmlSvc(svcNcm || '—') + '</div></div>' +
        '<div class="details-box details-box--sm"><div class="details-label">Origem</div><div class="details-value">' + escapeHtmlSvc(svcOrigin || '—') + '</div></div>' +
        '<div class="details-box details-box--fornecedor"><div class="details-label">Fornecedor</div><div class="details-value">' + escapeHtmlSvc(svcFornecedorLabel) + '</div></div>' +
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

    var moneyStr = formatByCurrencySvc(Number(totalBRL) || 0, 'BRL');
    var footer = totalsLabel
      ? (
        '<div style="margin-top:10px;padding:10px 12px;background:#f5f6fb;border:1px solid #e2e6f3;border-radius:10px;' +
        'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-size:13px;">' +
        '<span style="font-weight:700;color:#111827;">' + escapeHtmlSvc(totalsLabel) + '</span>' +
        '<span style="color:#1e293b;font-weight:600;white-space:nowrap;">' + escapeHtmlSvc(moneyStr) + '</span>' +
        '</div>'
      )
      : '';

    var table =
      '<div class="review-step3-wrap review-step3-wrap--services" style="margin-top:14px;">' +
      '<div style="font-size:12px;font-weight:700;margin:8px 0;color:#111827;">' + escapeHtmlSvc(title || '') + '</div>' +
      '<div class="product-list-visual">' +
      '<div class="product-table-wrapper">' +
      '<table class="product-table service-table">' +
      thead +
      '<tbody>' + tbodyRows + '</tbody>' +
      '</table></div></div>' +
      footer +
      '</div>';

    return { table: table, totalBRL: totalBRL };
  }

  // =========================
  // EXPORTS
  // =========================
  window.buildReviewStep3ServiceTableBlock = buildReviewStep3ServiceTableBlock;
  window.loadServices = loadServices;
  window.renderServiceCatalog = renderServiceCatalog;
  window.syncServiceCatalogRow = syncServiceCatalogRow;

  window.renderManualServiceRows = renderManualServiceRows;
  window.addManualService = addManualService;

})();
