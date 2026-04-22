// js/steps/step5-final-review.js

(function () {
  // ----------------------------
  // HELPERS
  // ----------------------------
  function esc(s) {
    const v = String(s ?? '');
    return v
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /** href / atributos com URL (só & e ") */
  function escUrlAttr(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  }

  /** Código PROPERTY_* do arquivo da proposta (Drive / arquivo na lista) */
  function resolveVersionProposalFileFieldCode() {
    const VF =
      (typeof window.pickVersionListFieldCodesMap === 'function' && window.pickVersionListFieldCodesMap()) ||
      (typeof window.getMergedVersionListFieldCodes === 'function' && window.getMergedVersionListFieldCodes()) ||
      window.VERSION_LIST_FIELD_CODES ||
      {};
    const VT = window.VERSION_LIST_FIELD_TYPES || {};
    let FILE_FIELD = Object.keys(VT).find((k) => {
      const t = VT[k];
      return t === 'F' || t === 'DISK_FILE' || (typeof t === 'string' && t.indexOf('FILE') !== -1);
    });
    if (!FILE_FIELD) {
      const normKat = (k) =>
        k.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      FILE_FIELD =
        VF.PROPOSTA_FILE ||
        VF.DOCUMENTO ||
        VF.ARQUIVO ||
        VF.FILE ||
        VF.DOCX ||
        Object.keys(VF).find((k) => {
          const n = normKat(k);
          return (
            (n === 'PROPOSTA_FILE' ||
              n.indexOf('DOCUMENTO') !== -1 ||
              n.indexOf('ARQUIVO') !== -1 ||
              n === 'FILE' ||
              n.indexOf('DOCX') !== -1) &&
            typeof VF[k] === 'string'
          );
        });
    }
    return FILE_FIELD || null;
  }

  /**
   * Extrai URLs ou ID do Disk a partir do valor bruto do campo de arquivo da lista.
   * @returns {{ viewUrl: string|null, downloadUrl: string|null, diskId: string|null, name: string }|null}
   */
  function extractVersionProposalFileMeta(raw) {
    if (raw === undefined || raw === null || raw === false || raw === '') return null;

    const fromObject = (obj) => {
      if (!obj || typeof obj !== 'object') return null;
      const view =
        obj.SHOW_URL ||
        obj.showUrl ||
        obj.DETAIL_URL ||
        obj.detailUrl ||
        obj.PUBLIC_URL ||
        obj.publicUrl ||
        obj.url ||
        obj.URL ||
        null;
      const download =
        obj.DOWNLOAD_URL ||
        obj.downloadUrl ||
        obj.url ||
        obj.URL ||
        view;
      const name = obj.NAME || obj.name || obj.FILE_NAME || obj.fileName || '';
      const id = obj.ID != null ? obj.ID : obj.id;
      return {
        viewUrl: view || download || null,
        downloadUrl: download || view || null,
        name: name ? String(name) : '',
        diskId: id != null && id !== '' ? String(id) : null,
      };
    };

    if (typeof raw === 'number' && raw > 0) {
      return { viewUrl: null, downloadUrl: null, name: '', diskId: String(raw) };
    }
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      return { viewUrl: null, downloadUrl: null, name: '', diskId: raw.trim() };
    }

    if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i++) {
        const m = extractVersionProposalFileMeta(raw[i]);
        if (m && (m.viewUrl || m.downloadUrl || m.diskId)) return m;
      }
      return null;
    }

    if (typeof raw === 'object') {
      if (raw.VALUE !== undefined) return extractVersionProposalFileMeta(raw.VALUE);
      if (raw.value !== undefined) return extractVersionProposalFileMeta(raw.value);
      const m = fromObject(raw);
      if (m.viewUrl || m.downloadUrl) return m;
      if (m.diskId) return m;
      return null;
    }

    return null;
  }

  function renderVersionProposalFileCell(fileMeta) {
    const iconView =
      '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
    const iconDl =
      '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>';

    if (!fileMeta || (!fileMeta.viewUrl && !fileMeta.downloadUrl && !fileMeta.diskId)) {
      return `<span class="version-file-empty" title="Nenhum documento anexado">—</span>`;
    }

    if (fileMeta.viewUrl || fileMeta.downloadUrl) {
      const v = fileMeta.viewUrl || fileMeta.downloadUrl;
      const d = fileMeta.downloadUrl || fileMeta.viewUrl;
      return (
        `<div class="version-file-actions" onclick="event.stopPropagation()">` +
        `<a class="version-icon-btn" href="${escUrlAttr(v)}" target="_blank" rel="noopener noreferrer" title="Abrir documento" aria-label="Abrir documento">${iconView}</a>` +
        `<a class="version-icon-btn version-icon-btn--accent" href="${escUrlAttr(d)}" target="_blank" rel="noopener noreferrer" download title="Baixar arquivo" aria-label="Baixar arquivo">${iconDl}</a>` +
        `</div>`
      );
    }

    if (fileMeta.diskId) {
      const id = esc(fileMeta.diskId);
      return (
        `<div class="version-file-actions" onclick="event.stopPropagation()">` +
        `<button type="button" class="version-icon-btn version-file-disk" data-action="view" data-disk-id="${id}" title="Abrir documento" aria-label="Abrir documento">${iconView}</button>` +
        `<button type="button" class="version-icon-btn version-icon-btn--accent version-file-disk" data-action="download" data-disk-id="${id}" title="Baixar arquivo" aria-label="Baixar arquivo">${iconDl}</button>` +
        `</div>`
      );
    }

    return `<span class="version-file-empty">—</span>`;
  }

  function extractValue(value) {
    if (value === undefined || value === null) return "";
    if (typeof value === "object") {
      // Tentar várias propriedades comuns do Bitrix
      if (value.VALUE !== undefined && value.VALUE !== null) {
        const val = value.VALUE;
        // Se VALUE também for objeto, tentar extrair dele
        if (typeof val === "object" && val !== null) {
          if (val.VALUE !== undefined) return String(val.VALUE).trim();
          if (val.value !== undefined) return String(val.value).trim();
          if (val.ID !== undefined) return String(val.ID).trim();
          if (val.id !== undefined) return String(val.id).trim();
        }
        return String(val).trim();
      }
      if (value.value !== undefined && value.value !== null) {
        return String(value.value).trim();
      }
      if (value.TEXT !== undefined && value.TEXT !== null) {
        return String(value.TEXT).trim();
      }
      if (value.text !== undefined && value.text !== null) {
        return String(value.text).trim();
      }
      if (value.ID !== undefined && value.ID !== null) {
        return String(value.ID).trim();
      }
      if (value.id !== undefined && value.id !== null) {
        return String(value.id).trim();
      }
      // Se for array, pegar o primeiro elemento
      if (Array.isArray(value) && value.length > 0) {
        return extractValue(value[0]);
      }
      
      // Se o objeto tem apenas uma propriedade e ela é um número/string, usar ela
      const keys = Object.keys(value);
      if (keys.length === 1) {
        const singleKey = keys[0];
        const singleValue = value[singleKey];
        if (singleValue !== undefined && singleValue !== null) {
          // Se for número ou string válida, retornar
          if (typeof singleValue === 'number' || typeof singleValue === 'string') {
            return String(singleValue).trim();
          }
          // Se for objeto, tentar extrair recursivamente
          if (typeof singleValue === 'object') {
            return extractValue(singleValue);
          }
        }
      }
      
      // Tentar pegar qualquer propriedade que seja número ou string não vazia
      for (const key of keys) {
        const propValue = value[key];
        if (propValue !== undefined && propValue !== null) {
          if (typeof propValue === 'number' && propValue > 0) {
            return String(propValue).trim();
          }
          if (typeof propValue === 'string' && propValue.trim() !== '') {
            return propValue.trim();
          }
        }
      }
      
      // Se não encontrou nada, tentar converter o objeto para string (pode ser um número)
      const str = String(value);
      if (str !== "[object Object]") {
        return str.trim();
      }
      return "";
    }
    return String(value).trim();
  }

  function getCompanyTitleSafe() {
    if (window.COMPANY_DATA && window.COMPANY_DATA.TITLE) return window.COMPANY_DATA.TITLE;
    if (window.SELECTED_DEAL && window.SELECTED_DEAL.COMPANY_TITLE) return window.SELECTED_DEAL.COMPANY_TITLE;
    if (window.SELECTED_DEAL && window.SELECTED_DEAL.COMPANY_ID) return 'Empresa #' + window.SELECTED_DEAL.COMPANY_ID;
    return '—';
  }

  function getClientIE() {
    const CO = window.CLIENT_OPTIONS || {};
    if (CO.ie != null && String(CO.ie).trim() !== '') return String(CO.ie).trim();
    if (CO.IE != null && String(CO.IE).trim() !== '') return String(CO.IE).trim();

    // fallback: campo da empresa no CRM
    const CF = window.COMPANY_CUSTOM_FIELDS || {};
    if (window.COMPANY_DATA && CF.IE && window.COMPANY_DATA[CF.IE]) {
      const raw = window.COMPANY_DATA[CF.IE];
      if (typeof raw === 'string' || typeof raw === 'number') return String(raw).trim();
      if (raw && typeof raw === 'object' && 'VALUE' in raw) return String(raw.VALUE ?? '').trim();
      // Tentar acessar diretamente se for objeto complexo
      if (raw && typeof raw === 'object' && raw.value) return String(raw.value).trim();
    }
    return '';
  }

  function getClientCNPJ() {
    const CO = window.CLIENT_OPTIONS || {};
    if (CO.cnpj) return String(CO.cnpj).trim();
    if (CO.CNPJ) return String(CO.CNPJ).trim();

    const CF = window.COMPANY_CUSTOM_FIELDS || {};
    if (window.COMPANY_DATA && CF.CNPJ && window.COMPANY_DATA[CF.CNPJ]) {
      const raw = window.COMPANY_DATA[CF.CNPJ];
      if (typeof raw === 'string' || typeof raw === 'number') return String(raw).trim();
      if (raw && typeof raw === 'object' && 'VALUE' in raw) return String(raw.VALUE ?? '').trim();
      // Tentar acessar diretamente se for objeto complexo
      if (raw && typeof raw === 'object' && raw.value) return String(raw.value).trim();
    }
    return '';
  }

  /** Alinhado ao passo 2 (#cli-isento): IE vazia => isento; IE preenchida => não isento. */
  function isClientIsento() {
    const ie = getClientIE();
    return ie === '';
  }

  function ensureObjectiveState() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') window.CLIENT_OPTIONS = {};
    var po = window.CLIENT_OPTIONS.proposalObjective;
    if (po != null && po !== '' && typeof po !== 'string') {
      window.CLIENT_OPTIONS.proposalObjective = String(po).trim();
    } else if (po == null || typeof po !== 'string') {
      window.CLIENT_OPTIONS.proposalObjective = '';
    }
  }

  function ensurePagamentoState() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') window.CLIENT_OPTIONS = {};
    if (typeof window.CLIENT_OPTIONS.proposalPagamento !== 'string') {
      window.CLIENT_OPTIONS.proposalPagamento = '';
    }
  }

  function ensurePrazoEntregaState() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') window.CLIENT_OPTIONS = {};
    if (typeof window.CLIENT_OPTIONS.proposalPrazoEntrega !== 'number' && typeof window.CLIENT_OPTIONS.proposalPrazoEntrega !== 'string') {
      window.CLIENT_OPTIONS.proposalPrazoEntrega = '';
    }
  }

  function ensureAlteracaoState() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') window.CLIENT_OPTIONS = {};
    if (typeof window.CLIENT_OPTIONS.proposalAlteracao !== 'string') {
      window.CLIENT_OPTIONS.proposalAlteracao = '';
    }
  }

  function ensureCnpjFaturamentoState() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') window.CLIENT_OPTIONS = {};
    if (typeof window.CLIENT_OPTIONS.proposalCnpjFaturamento !== 'string') {
      window.CLIENT_OPTIONS.proposalCnpjFaturamento = '';
    }
  }

  function ensureCnpjEntregaState() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') window.CLIENT_OPTIONS = {};
    if (typeof window.CLIENT_OPTIONS.proposalCnpjEntrega !== 'string') {
      window.CLIENT_OPTIONS.proposalCnpjEntrega = '';
    }
  }

  function getAllItems() {
    // reutiliza sua função central
    if (typeof window.getAllSelectedItemsForFinalSpecs === 'function') {
      const items = window.getAllSelectedItemsForFinalSpecs() || [];
      if (items.length > 0) return items;
    }

    // fallback melhorado: busca em ambos os lugares
    const S = window.AppState || {};
    const products = S.SELECTED_PRODUCTS || window.SELECTED_PRODUCTS || {};
    const servicesCat = S.SELECTED_SERVICES_CATALOG || window.SELECTED_SERVICES_CATALOG || {};
    const manual = S.MANUAL_SERVICES || window.MANUAL_SERVICES || [];

    const out = [];
    Object.keys(products).forEach(id => {
      const prod = products[id];
      if (!prod) return;
      const typeCode = String(prod.ITEM_TYPE || 'HW').toUpperCase();
      out.push({ id, isService: typeCode === 'SRV', ref: prod });
    });
    Object.keys(servicesCat).forEach(id => {
      const s = servicesCat[id];
      if (s) {
        if (!s.ITEM_TYPE) s.ITEM_TYPE = 'SRV';
        out.push({ id: 'svc-' + id, isService:true, ref: s });
      }
    });
    manual.forEach((s, idx) => {
      if (s) {
        if (!s.ITEM_TYPE) s.ITEM_TYPE = 'SRV';
        out.push({ id: 'manual-' + idx, isService:true, ref: s });
      }
    });
    return out;
  }

  function formatMoney(v, cur) {
    if (typeof window.formatByCurrency === 'function') return window.formatByCurrency(v, cur);
    // fallback simples
    const n = Number(v) || 0;
    return (cur || 'BRL').toUpperCase() === 'USD'
      ? n.toFixed(2)
      : n.toFixed(2).replace('.', ',');
  }

  // ----------------------------
  // RENDER: CLIENT / FISCAL CARD
  // ----------------------------
  function renderClientFiscalBlock() {
    const companyName = getCompanyTitleSafe();
    const cnpj = getClientCNPJ() || '—';
    const ie = getClientIE();
    const ieTxt = ie ? ie : (isClientIsento() ? 'Isento' : '—');
    const isentoTxt = isClientIsento() ? 'Cliente é isento de ICMS' : 'Cliente não é isento';

    return `
      <div style="display:grid;gap:10px;margin-top:10px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="border:1px solid #e2e6f3;border-radius:12px;padding:10px 12px;background:#fff;">
            <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.02em;">Razão Social</div>
            <div style="font-size:13px;color:#111827;margin-top:6px;">${esc(companyName)}</div>
          </div>
          <div style="border:1px solid #e2e6f3;border-radius:12px;padding:10px 12px;background:#fff;">
            <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.02em;">CNPJ</div>
            <div style="font-size:13px;color:#111827;margin-top:6px;">${esc(cnpj)}</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="border:1px solid #e2e6f3;border-radius:12px;padding:10px 12px;background:#fff;">
            <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.02em;">IE</div>
            <div style="font-size:13px;color:#111827;margin-top:6px;">${esc(ieTxt)}</div>
          </div>
          <div style="border:1px solid #e2e6f3;border-radius:12px;padding:10px 12px;background:#fff;">
            <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.02em;">Isenção ICMS</div>
            <div style="font-size:13px;color:#111827;margin-top:6px;">${esc(isentoTxt)}</div>
          </div>
        </div>
      </div>
    `;
  }

  // ----------------------------
  // RENDER: OBJECTIVE FIELD
  // ----------------------------
  function renderObjectiveField() {
    ensureObjectiveState();
    const value = window.CLIENT_OPTIONS.proposalObjective || '';

    return `
      <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;color:#111827;display:flex;align-items:center;gap:6px;">
          <span>📋</span>
          <span>Objetivo da proposta</span>
        </div>
        <div style="border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font-size:13px;background:#f9fafb;min-height:60px;display:flex;align-items:flex-start;">
          <div id="proposal-objective" style="white-space:pre-wrap;">${esc(value || '—')}</div>
        </div>
        <div style="font-size:11px;color:#6b7280;margin-top:6px;">
          Texto trazido automaticamente do card do negócio (UF_CRM_1772730777).
        </div>
      </div>
    `;
  }

  function bindObjectiveField() {
    const el = document.getElementById('proposal-objective');
    if (!el) return;
    // Campo somente leitura agora; nenhum bind necessário
  }

  // ----------------------------
  // RENDER: FORMA DE PAGAMENTO FIELD
  // ----------------------------
  function renderPagamentoField() {
    ensurePagamentoState();
    const value = window.CLIENT_OPTIONS.proposalPagamento || '';

    return `
      <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;color:#111827;display:flex;align-items:center;gap:6px;">
          <span>💳</span>
          <span>Forma de pagamento <span style="color:#c62828;font-size:14px;">*</span></span>
        </div>
        <div id="wrap-proposal-pagamento" style="border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font-size:13px;background:#fff;">
          <input type="text" id="proposal-pagamento" autocomplete="off"
            style="width:100%;border:none;outline:none;background:transparent;font-size:13px;box-sizing:border-box;"
            placeholder="Ex.: 30/60/10 ou à vista"
            value="${esc(value)}" />
        </div>
        <div id="err-proposal-pagamento" class="field-error-msg" role="alert"></div>
        <div style="font-size:11px;color:#475569;margin-top:6px;">
          Valor sugerido pelo card do negócio (UF_CRM_1775846262); você pode ajustar.
        </div>
      </div>
    `;
  }

  // ----------------------------
  // RENDER: PRAZO DE ENTREGA FIELD
  // ----------------------------
  function renderPrazoEntregaField() {
    ensurePrazoEntregaState();
    const value = window.CLIENT_OPTIONS.proposalPrazoEntrega;
    const num = value !== undefined && value !== null && value !== '' ? String(value) : '';

    return `
      <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;color:#111827;display:flex;align-items:center;gap:6px;">
          <span>📅</span>
          <span>Prazo de entrega (dias) <span style="color:#c62828;font-size:14px;">*</span></span>
        </div>
        <div id="wrap-proposal-prazo" style="border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font-size:13px;background:#fff;max-width:220px;display:flex;align-items:center;gap:8px;">
          <input type="number" min="1" step="1" id="proposal-prazo-entrega" inputmode="numeric"
            style="width:100%;border:none;outline:none;background:transparent;font-size:13px;box-sizing:border-box;min-width:0;"
            placeholder="Ex.: 30"
            value="${esc(num)}" />
          <span style="font-size:12px;color:#64748b;white-space:nowrap;">dias</span>
        </div>
        <div id="err-proposal-prazo" class="field-error-msg" role="alert"></div>
        <div style="font-size:11px;color:#475569;margin-top:6px;">
          Valor sugerido pelo card do negócio (UF_CRM_1775846443); ajuste se necessário.
        </div>
      </div>
    `;
  }

  function bindPrazoEntregaField() {
    const el = document.getElementById('proposal-prazo-entrega');
    if (!el) return;
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);
    newEl.addEventListener('input', function () {
      ensurePrazoEntregaState();
      const raw = String(this.value || '').trim();
      const n = Number(raw.replace(',', '.'));
      window.CLIENT_OPTIONS.proposalPrazoEntrega = raw === '' ? '' : (isNaN(n) ? raw : n);
      this.style.borderColor = '';
      var w = document.getElementById('wrap-proposal-prazo');
      var er = document.getElementById('err-proposal-prazo');
      if (w) w.classList.remove('proposal-field-wrap--error');
      if (er) {
        er.classList.remove('is-visible');
        er.textContent = '';
      }
    });
    newEl.addEventListener('blur', function () {
      if (typeof window.emitAppChange === 'function') {
        window.emitAppChange('review');
      } else {
        document.dispatchEvent(new CustomEvent('app:changed', { detail: { source: 'review' } }));
      }
    });
  }

  function bindPagamentoField() {
    const el = document.getElementById('proposal-pagamento');
    if (!el) return;

    // Remover listeners anteriores para evitar duplicação
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);

    newEl.addEventListener('input', function () {
      ensurePagamentoState();
      window.CLIENT_OPTIONS.proposalPagamento = this.value || '';
      this.style.borderColor = '';
      var w = document.getElementById('wrap-proposal-pagamento');
      var er = document.getElementById('err-proposal-pagamento');
      if (w) w.classList.remove('proposal-field-wrap--error');
      if (er) {
        er.classList.remove('is-visible');
        er.textContent = '';
      }
    });

    newEl.addEventListener('blur', function () {
      // Só disparar evento quando sair do campo
      if (typeof window.emitAppChange === 'function') {
        window.emitAppChange('review');
      } else {
        document.dispatchEvent(new CustomEvent('app:changed', { detail: { source: 'review' } }));
      }
    });
  }

  // ----------------------------
  // RENDER: CNPJ FATURAMENTO FIELD
  // ----------------------------
  function renderCnpjFaturamentoField() {
    ensureCnpjFaturamentoState();
    const value = window.CLIENT_OPTIONS.proposalCnpjFaturamento || '';

    return `
      <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;color:#111827;display:flex;align-items:center;gap:6px;">
          <span>🏢</span>
          <span>CNPJ de Faturamento <span style="color:#c62828;font-size:14px;">*</span></span>
        </div>
        <input type="text" id="proposal-cnpj-faturamento"
          style="width:100%;max-width:300px;border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font-size:13px;outline:none;box-sizing:border-box;background:#fff;transition:border-color 0.15s ease,box-shadow 0.15s ease;"
          placeholder="00.000.000/0000-00"
          value="${esc(value)}"
          required
          onfocus="this.style.borderColor='#1565d8';this.style.boxShadow='0 0 0 3px rgba(21,101,216,0.1)';"
          onblur="this.style.borderColor='#d1d5db';this.style.boxShadow='none';"
        />
        <div style="font-size:11px;color:#6b7280;margin-top:6px;">
          Este campo é obrigatório e será usado na proposta.
        </div>
      </div>
    `;
  }

  function bindCnpjFaturamentoField() {
    const el = document.getElementById('proposal-cnpj-faturamento');
    if (!el) return;

    // Remover listeners anteriores para evitar duplicação
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);

    newEl.addEventListener('input', function () {
      ensureCnpjFaturamentoState();
      window.CLIENT_OPTIONS.proposalCnpjFaturamento = this.value || '';
      // Remove classe de erro se houver
      this.style.borderColor = '#e2e6f3';
    });

    newEl.addEventListener('blur', function () {
      if (typeof window.emitAppChange === 'function') {
        window.emitAppChange('review');
      } else {
        document.dispatchEvent(new CustomEvent('app:changed', { detail: { source: 'review' } }));
      }
    });
  }

  // ----------------------------
  // RENDER: CNPJ ENTREGA FIELD
  // ----------------------------
  function renderCnpjEntregaField() {
    ensureCnpjEntregaState();
    const value = window.CLIENT_OPTIONS.proposalCnpjEntrega || '';

    return `
      <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;color:#111827;display:flex;align-items:center;gap:6px;">
          <span>🚚</span>
          <span>CNPJ de Entrega <span style="color:#c62828;font-size:14px;">*</span></span>
        </div>
        <input type="text" id="proposal-cnpj-entrega"
          style="width:100%;max-width:300px;border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font-size:13px;outline:none;box-sizing:border-box;background:#fff;transition:border-color 0.15s ease,box-shadow 0.15s ease;"
          placeholder="00.000.000/0000-00"
          value="${esc(value)}"
          required
          onfocus="this.style.borderColor='#1565d8';this.style.boxShadow='0 0 0 3px rgba(21,101,216,0.1)';"
          onblur="this.style.borderColor='#d1d5db';this.style.boxShadow='none';"
        />
        <div style="font-size:11px;color:#6b7280;margin-top:6px;">
          Este campo é obrigatório e será usado na proposta.
        </div>
      </div>
    `;
  }

  function bindCnpjEntregaField() {
    const el = document.getElementById('proposal-cnpj-entrega');
    if (!el) return;

    // Remover listeners anteriores para evitar duplicação
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);

    newEl.addEventListener('input', function () {
      ensureCnpjEntregaState();
      window.CLIENT_OPTIONS.proposalCnpjEntrega = this.value || '';
      // Remove classe de erro se houver
      this.style.borderColor = '#e2e6f3';
    });

    newEl.addEventListener('blur', function () {
      if (typeof window.emitAppChange === 'function') {
        window.emitAppChange('review');
      } else {
        document.dispatchEvent(new CustomEvent('app:changed', { detail: { source: 'review' } }));
      }
    });
  }

  // ----------------------------
  // RENDER: ALTERAÇÃO FIELD (CONTROLE DE PROPOSTA)
  // ----------------------------
  function renderAlteracaoField() {
    ensureAlteracaoState();
    const value = window.CLIENT_OPTIONS.proposalAlteracao || '';

    return `
      <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;color:#111827;display:flex;align-items:center;gap:6px;">
          <span>📝</span>
          <span>Alteração desta versão</span>
        </div>
        <textarea id="proposal-alteracao"
          style="width:100%;max-width:100%;min-height:80px;max-height:180px;border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font-size:13px;outline:none;resize:vertical;box-sizing:border-box;font-family:inherit;background:#fff;transition:border-color 0.15s ease,box-shadow 0.15s ease;"
          placeholder="Descreva as alterações desta versão da proposta (ex: Ajuste de valores, Inclusão de novos produtos, Correção de informações fiscais, etc.)"
          onfocus="this.style.borderColor='#1565d8';this.style.boxShadow='0 0 0 3px rgba(21,101,216,0.1)';"
          onblur="this.style.borderColor='#d1d5db';this.style.boxShadow='none';"
        >${esc(value)}</textarea>
        <div style="font-size:11px;color:#6b7280;margin-top:6px;">
          O mesmo texto pode ser editado na etapa <strong>Versão</strong>. Ele entra no <strong>documento</strong> (tabela de versionamento) e na nova linha do controle de versões. Se vazio, é usada a data da geração como descrição padrão.
        </div>
      </div>
    `;
  }

  function bindAlteracaoField() {
    const el = document.getElementById('proposal-alteracao');
    if (!el) return;

    // Remover listeners anteriores para evitar duplicação
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);

    newEl.addEventListener('input', function () {
      ensureAlteracaoState();
      window.CLIENT_OPTIONS.proposalAlteracao = this.value || '';
      var t0 = document.getElementById('proposal-alteracao-step0');
      if (t0 && document.activeElement !== t0) t0.value = this.value || '';
      // Não disparar re-render durante digitação para evitar perda de foco
    });

    newEl.addEventListener('blur', function () {
      // Só disparar evento quando sair do campo
      if (typeof window.emitAppChange === 'function') {
        window.emitAppChange('review');
      } else {
        document.dispatchEvent(new CustomEvent('app:changed', { detail: { source: 'review' } }));
      }
    });
  }

  // ----------------------------
  // RENDER: TABLES (PRODUCTS / SERVICES)
  // ----------------------------
  function formatTotalsFooterBlock(label, totalBRL) {
    const brlNum = Number(totalBRL) || 0;
    const parts = [];
    parts.push('<span style="white-space:nowrap;">BRL ' + esc(formatMoney(brlNum, 'BRL')) + '</span>');
    return (
      '<div style="margin-top:10px;padding:10px 12px;background:#f5f6fb;border:1px solid #e2e6f3;border-radius:10px;' +
      'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-size:13px;">' +
      '<span style="font-weight:700;color:#111827;">' + esc(label) + '</span>' +
      '<span style="display:flex;flex-wrap:wrap;gap:14px;color:#1e293b;font-weight:600;">' + parts.join('') + '</span>' +
      '</div>'
    );
  }

  /** Expandir/recolher detalhes nas tabelas estilo passo 3 (revisão). */
  function bindReviewStep3RowToggles(scopeEl) {
    if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;

    function findRowByDataAttr(attr, id) {
      var rows = scopeEl.querySelectorAll('[' + attr + ']');
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].getAttribute(attr) === id) return rows[i];
      }
      return null;
    }

    scopeEl.querySelectorAll('[data-review-toggle-row]').forEach(function (btn) {
      var id = btn.getAttribute('data-review-toggle-row');
      if (id == null) return;
      var details = findRowByDataAttr('data-review-details', id);
      if (details && btn.getAttribute('aria-expanded') === 'true') details.style.display = '';

      btn.addEventListener('click', function () {
        var d = findRowByDataAttr('data-review-details', id);
        if (!d) return;
        var isOpen = d.style.display !== 'none';
        d.style.display = isOpen ? 'none' : '';
        btn.textContent = isOpen ? '+' : '–';
        btn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      });
    });

    scopeEl.querySelectorAll('[data-review-svc-toggle-row]').forEach(function (btn) {
      var id = btn.getAttribute('data-review-svc-toggle-row');
      if (id == null) return;
      var details = findRowByDataAttr('data-review-svc-details', id);
      if (details && btn.getAttribute('aria-expanded') === 'true') details.style.display = '';

      btn.addEventListener('click', function () {
        var d = findRowByDataAttr('data-review-svc-details', id);
        if (!d) return;
        var isOpen = d.style.display !== 'none';
        d.style.display = isOpen ? 'none' : '';
        btn.textContent = isOpen ? '+' : '–';
        btn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      });
    });
  }

  function openSelectedDealCard() {
    const deal = window.SELECTED_DEAL || (typeof SELECTED_DEAL !== 'undefined' ? SELECTED_DEAL : null);
    const id = deal && (deal.ID || deal.id);
    if (!id) {
      alert('Nenhum negócio selecionado.');
      return;
    }
    const path = '/crm/deal/details/' + String(id) + '/';
    try {
      if (typeof BX24 !== 'undefined' && typeof BX24.openPath === 'function') {
        BX24.openPath(path);
        return;
      }
    } catch (e) {
      
    }
    try {
      if (typeof BX !== 'undefined' && BX.SidePanel && BX.SidePanel.Instance && typeof BX.SidePanel.Instance.open === 'function') {
        BX.SidePanel.Instance.open(path);
        return;
      }
    } catch (e2) {
      
    }
    const origin = window.location && window.location.origin ? window.location.origin : '';
    if (origin) window.open(origin + path, '_blank');
    else alert('Abra o negócio #' + id + ' manualmente no Bitrix24.');
  }
  window.openSelectedDealCard = openSelectedDealCard;

  function buildItemsTable(items, title, totalsLabel) {
    let totalBRL = 0;

    let rows = '';

    items.forEach(function (it) {
      const r = it.ref || {};
      const qty  = Number(r.QUANTITY || 1);
      const unit = Number(r.SALE || r.PRICE || 0);
      const total = unit * qty;
      const cur = 'BRL';

      totalBRL += total;

      // itemType: usar label legível (Hardware, Software, Serviço, etc.)
      const typeCode = r.ITEM_TYPE || (it.isService ? 'SRV' : 'HW');
      const itemTypeLabel = (typeof window.getItemTypeLabel === 'function')
        ? window.getItemTypeLabel(typeCode)
        : typeCode;

      rows += `
        <tr style="border-bottom:1px solid #eef1f7;">
          <td style="padding:8px;min-width:260px;">${esc(r.NAME || r.DESCRIPTION || '-')}</td>
          <td style="padding:8px;text-align:center;">
            <span style="padding:2px 8px;border-radius:999px;border:1px solid #dfe3f0;background:#f7f8fc;">
              ${esc(itemTypeLabel)}
            </span>
          </td>
          <td style="padding:8px;text-align:right;">${qty}</td>
          <td style="padding:8px;text-align:right;white-space:nowrap;">${esc(cur)} ${esc(formatMoney(unit, cur))}</td>
          <td style="padding:8px;text-align:right;white-space:nowrap;">${esc(cur)} ${esc(formatMoney(total, cur))}</td>
        </tr>
      `;
    });

    const table = `
      <div style="margin-top:14px;">
        <div style="font-size:12px;font-weight:700;margin:8px 0;color:#111827;">${esc(title)}</div>
        <div style="border:1px solid #e2e6f3;border-radius:12px;overflow:hidden;background:#fff;">
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#f5f6fb;">
                <th style="padding:8px;text-align:left;">Item</th>
                <th style="padding:8px;text-align:center;">Tipo</th>
                <th style="padding:8px;text-align:right;">Qtd</th>
                <th style="padding:8px;text-align:right;">Unit</th>
                <th style="padding:8px;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${rows || `<tr><td colspan="5" style="padding:10px;color:#777;">Nenhum item.</td></tr>`}
            </tbody>
          </table>
        </div>
        ${totalsLabel ? formatTotalsFooterBlock(totalsLabel, totalBRL) : ''}
      </div>
    `;

    return { table, totalBRL };
  }

  /** Total BRL da proposta (itens selecionados), mesmo critério do passo 3 / revisão. */
  function computeReviewProposalTotalBRL() {
    const items = getAllItems();
    if (!items.length) return null;
    const products = items.filter(x => !x.isService);
    const services = items.filter(x => !!x.isService);
    const prodBlock = (typeof window.buildReviewStep3ProductTableBlock === 'function')
      ? window.buildReviewStep3ProductTableBlock(products, 'Produtos', 'Total de Produtos')
      : buildItemsTable(products, 'Produtos', 'Total de Produtos');
    const svcBlock = (typeof window.buildReviewStep3ServiceTableBlock === 'function')
      ? window.buildReviewStep3ServiceTableBlock(services, 'Serviços', 'Total de Serviços')
      : buildItemsTable(services, 'Serviços', 'Total de Serviços');
    return prodBlock.totalBRL + svcBlock.totalBRL;
  }

  function setReviewTotalBrlDisplays(totalBRL) {
    const elDealVal = document.getElementById('rev-deal-value');
    const elBRL = document.getElementById('rev-total-brl');
    const txt = totalBRL == null ? '—' : formatMoney(totalBRL, 'BRL');
    if (elDealVal) elDealVal.textContent = txt;
    if (elBRL) elBRL.textContent = txt;
  }

  window.syncReviewProposalTotalDisplays = function syncReviewProposalTotalDisplays() {
    setReviewTotalBrlDisplays(computeReviewProposalTotalBRL());
  };

  // ----------------------------
  // UPDATE STATIC FIELDS
  // ----------------------------
  function updateStaticFields() {
    // Garante que os dados do cliente estejam atualizados antes de preencher os campos
    if (window.COMPANY_DATA && typeof window.prefillClientOptionsFromCompany === 'function') {
      window.prefillClientOptionsFromCompany(window.COMPANY_DATA);
    }

    // Preenche campos do Negócio
    const deal = window.SELECTED_DEAL || SELECTED_DEAL;
    const dealTxt = deal
      ? ('#' + deal.ID + ' — ' + (deal.TITLE || '-'))
      : '—';

    const elDeal = document.getElementById('rev-deal');

    if (elDeal) elDeal.textContent = dealTxt;

    // Preenche campos estáticos do HTML (Cliente / Fiscal)
    const companyName = getCompanyTitleSafe();
    const isentoTxt = isClientIsento() ? 'Sim' : 'Não';

    const elCliente = document.getElementById('rev-cliente');
    const elIsencao = document.getElementById('rev-isencao');

    if (elCliente) elCliente.textContent = companyName;
    if (elIsencao) elIsencao.textContent = isentoTxt;
  }

  // ----------------------------
  // MAIN RENDER
  // ----------------------------
  window.renderStep5FinalReview = function renderStep5FinalReview() {
    const container = document.getElementById('final-specs-review');
    if (!container) return;

    const wrapObjective = document.getElementById('proposal-objective-wrap');
    const items = getAllItems();

    // Atualiza campos estáticos do HTML
    updateStaticFields();

    // separa produtos e serviços
    const products = items.filter(x => !x.isService);
    const services = items.filter(x => !!x.isService);

    // objetivo
    if (wrapObjective) {
      wrapObjective.innerHTML = renderObjectiveField();
      bindObjectiveField();
    }

    // forma de pagamento
    const wrapPagamento = document.getElementById('proposal-pagamento-wrap');
    if (wrapPagamento) {
      wrapPagamento.innerHTML = renderPagamentoField();
      bindPagamentoField();
    }

    // prazo de entrega
    const wrapPrazoEntrega = document.getElementById('proposal-prazo-entrega-wrap');
    if (wrapPrazoEntrega) {
      wrapPrazoEntrega.innerHTML = renderPrazoEntregaField();
      bindPrazoEntregaField();
    }

    // alteração (controle de proposta)
    const wrapAlteracao = document.getElementById('proposal-alteracao-wrap');
    if (wrapAlteracao) {
      wrapAlteracao.innerHTML = renderAlteracaoField();
      bindAlteracaoField();
    }

    if (!items.length) {
      container.innerHTML = '<p style="font-size:12px;color:#777;">Nenhum item selecionado.</p>';
      setReviewTotalBrlDisplays(null);
      return;
    }

    // Mesmo layout do passo 3 (tabela produtos/serviços), somente leitura
    const prodBlock = (typeof window.buildReviewStep3ProductTableBlock === 'function')
      ? window.buildReviewStep3ProductTableBlock(products, 'Produtos', 'Total de Produtos')
      : buildItemsTable(products, 'Produtos', 'Total de Produtos');
    const svcBlock = (typeof window.buildReviewStep3ServiceTableBlock === 'function')
      ? window.buildReviewStep3ServiceTableBlock(services, 'Serviços', 'Total de Serviços')
      : buildItemsTable(services, 'Serviços', 'Total de Serviços');

    const totalBRL = prodBlock.totalBRL + svcBlock.totalBRL;

    let html = `
      <div style="margin-top:6px;">
        ${prodBlock.table}
        ${svcBlock.table}
      </div>
    `;

    container.innerHTML = html;
    bindReviewStep3RowToggles(container);

    setReviewTotalBrlDisplays(totalBRL);
  };

  // Cria alias para manter compatibilidade com código que chama renderFinalSpecsReview
  window.renderFinalSpecsReview = window.renderStep5FinalReview;

  // ----------------------------
  // RENDER: STEP 2 - CNPJs (FATURAMENTO E ENTREGA)
  // ----------------------------
  window.renderStep2Cnpjs = function renderStep2Cnpjs() {
    const wrapCnpjFaturamento = document.getElementById('proposal-cnpj-faturamento-wrap');
    const wrapCnpjEntrega = document.getElementById('proposal-cnpj-entrega-wrap');

    if (wrapCnpjFaturamento) {
      wrapCnpjFaturamento.innerHTML = renderCnpjFaturamentoField();
      bindCnpjFaturamentoField();
    }

    if (wrapCnpjEntrega) {
      wrapCnpjEntrega.innerHTML = renderCnpjEntregaField();
      bindCnpjEntregaField();
    }
  };

  // ----------------------------
  // RENDER: STEP 4 - PRAZOS
  // ----------------------------
  window.renderStep4Prazos = function renderStep4Prazos() {
    const wrapPagamento = document.getElementById('proposal-pagamento-wrap');
    const wrapPrazoEntrega = document.getElementById('proposal-prazo-entrega-wrap');

    if (wrapPagamento) {
      wrapPagamento.innerHTML = renderPagamentoField();
      bindPagamentoField();
    }

    if (wrapPrazoEntrega) {
      wrapPrazoEntrega.innerHTML = renderPrazoEntregaField();
      bindPrazoEntregaField();
    }
  };

  // ----------------------------
  // DEBUG: Verificar campos carregados
  // ----------------------------
  window.debugVersoes = function debugVersoes() {
    if (typeof window.debugVersionList === 'function') {
      window.debugVersionList();
    }
  };

  // ----------------------------
  // RENDER: STEP 5 - VERSÃO
  // ----------------------------
  window.renderStep5Versao = async function renderStep5Versao() {
    const versionsContainer = document.getElementById('versions-container');
    const wrapAlteracao = document.getElementById('proposal-alteracao-wrap');

    // Buscar e exibir versões existentes PRIMEIRO
    if (versionsContainer) {
      const deal = window.SELECTED_DEAL || SELECTED_DEAL;
      if (!deal || !deal.ID) {
        versionsContainer.innerHTML = 
          '<div class="empty-state-box">' +
          '<p>Selecione um negócio na lista à esquerda para ver as versões disponíveis.</p>' +
          '</div>';
        
        // Não renderizar campo de alteração se não houver negócio selecionado
        if (wrapAlteracao) {
          wrapAlteracao.innerHTML = '';
        }
        // Não redirecionar - apenas mostrar mensagem e permitir que o usuário continue
        return;
      }

      versionsContainer.innerHTML = '<p style="font-size:12px;color:#666;">Carregando versões...</p>';

      try {
        // Garantir que os campos da lista de versionamento estejam carregados
        if (typeof loadVersionListFields === 'function') {
          await new Promise((resolve) => {
            loadVersionListFields(() => {
              
              resolve();
            });
          });
        }

        // Mapa da lista 59: {} é truthy em JS — não usar || após merge vazio (perdia VERSION_LIST_FIELD_CODES)
        const F = typeof window.pickVersionListFieldCodesMap === 'function'
          ? window.pickVersionListFieldCodesMap()
          : ((typeof window.getMergedVersionListFieldCodes === 'function' && window.getMergedVersionListFieldCodes()) ||
            Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {}));
        const DEAL_ID_FIELD = typeof window.resolveVersionListDealFieldId === 'function'
          ? window.resolveVersionListDealFieldId(F)
          : (F["DEAL_ID"] || F["NEGOCIO_ID"] || F["NEGOCIO"] || F["DEAL"]);
        
        
        
        

        if (!DEAL_ID_FIELD) {
          
          versionsContainer.innerHTML = '<p style="font-size:12px;color:#ff9800;">Carregando campos da lista...</p>';
          
          // Tentar carregar novamente
          if (typeof loadVersionListFields === 'function') {
            await new Promise((resolve) => {
              loadVersionListFields(() => {
                const F2 = typeof window.pickVersionListFieldCodesMap === 'function'
                  ? window.pickVersionListFieldCodesMap()
                  : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {});
                
                resolve();
              });
            });
          }
        }

        const FFinal = typeof window.pickVersionListFieldCodesMap === 'function'
          ? window.pickVersionListFieldCodesMap()
          : Object.assign({}, window.VERSION_LIST_FIELD_CODES_FALLBACK || {}, window.VERSION_LIST_FIELD_CODES || {});
        const DEAL_ID_FINAL = typeof window.resolveVersionListDealFieldId === 'function'
          ? window.resolveVersionListDealFieldId(FFinal)
          : (FFinal["DEAL_ID"] || FFinal["NEGOCIO_ID"] || FFinal["NEGOCIO"] || FFinal["DEAL"]);

        if (!DEAL_ID_FINAL) {
          // Sem DEAL_ID_FIELD mapeado — tenta buscar TODOS os elementos da lista
          // e filtrar localmente por deal ID (fallback robusto)
          
          versionsContainer.innerHTML = '<p style="font-size:12px;color:#666;">Carregando versões (modo fallback)...</p>';
          const vListId = window.VERSION_LIST_ID || 59;
          try {
            const fallbackElements = await new Promise(function(resolve) {
              BX24.callMethod('lists.element.get', {
                IBLOCK_TYPE_ID: 'lists',
                IBLOCK_ID: vListId
              }, function(res) {
                if (res.error()) { resolve([]); return; }
                const d = res.data();
                const parsed = typeof window.parseListsElementGetData === 'function'
                  ? window.parseListsElementGetData(d)
                  : (Array.isArray(d) ? d : Object.values(d || {}));
                resolve(parsed);
              });
            });
            const dealIdNum = Number(deal.ID);
            const filtered = fallbackElements.filter(function (el) {
              if (typeof window.elementVersionListRowMatchesDeal === 'function') {
                return window.elementVersionListRowMatchesDeal(el, null, dealIdNum);
              }
              return Object.values(el).some(function (v) {
                if (v === null || v === undefined) return false;
                const s = String(v).replace(/^[A-Z]_/, '');
                return Number(s) === dealIdNum;
              });
            });
            
            if (filtered.length > 0 && typeof buildProposalControlRows === 'function') {
              const rows = await buildProposalControlRows(filtered);
              if (rows.length > 0) {
                // Atualiza DEAL_ID nas linhas e continua com o render normal
                versionsContainer.innerHTML = '';
                // redireciona para o bloco de render abaixo reutilizando a variável
                window._versaoFallbackRows = rows;
              }
            }
          } catch(e) {  }

          // Se o fallback não encontrou nada, mostra diagnóstico com botão de config
          if (!window._versaoFallbackRows || window._versaoFallbackRows.length === 0) {
            versionsContainer.innerHTML = `
              <div style="padding:16px;background:#fff8e1;border-radius:10px;border:1px solid #ffc107;">
                <p style="font-size:13px;color:#8a6d00;margin:0;font-weight:600;">Campo de Negócio não detectado na lista ${vListId}</p>
                <p style="font-size:12px;color:#6b5e00;margin-top:8px;margin-bottom:0;">
                  Execute <code>window.debugVersionList()</code> no console do navegador para ver os campos da lista e copie o resultado em <strong>VERSION_LIST_FIELD_CODES_FALLBACK</strong> no <code>config.js</code>.
                </p>
                <button type="button" onclick="window.debugVersionList && window.debugVersionList()" style="margin-top:10px;padding:6px 14px;background:#1565d8;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:12px;">
                  Diagnosticar no console
                </button>
              </div>
            `;
            if (wrapAlteracao) {
              wrapAlteracao.innerHTML = renderAlteracaoField();
              bindAlteracaoField();
            }
            return;
          }
        }

        // Buscar versões usando a função existente (ou usar fallback já calculado)
        if (typeof getAllVersionsFromList === 'function') {
          
          const elements = await getAllVersionsFromList(deal.ID);
          
          
          if (typeof buildProposalControlRows === 'function') {
            // Usa rows do fallback (quando DEAL_ID_FIELD não foi detectado) ou recalcula
            const rows = (window._versaoFallbackRows && window._versaoFallbackRows.length > 0 && elements.length === 0)
              ? window._versaoFallbackRows
              : await buildProposalControlRows(elements);
            window._versaoFallbackRows = null;
            
            
            if (rows.length === 0) {
              versionsContainer.innerHTML = `
                <div style="padding:16px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
                  <p style="font-size:13px;color:#6b7280;margin:0;">Nenhuma versão encontrada para este negócio.</p>
                  <p style="font-size:11px;color:#9ca3af;margin-top:6px;margin-bottom:0;">Esta será a primeira versão da proposta. Você pode continuar preenchendo os dados do zero.</p>
                </div>
              `;
              
              // Renderizar campo de alteração apenas se não houver versões
              if (wrapAlteracao) {
                wrapAlteracao.innerHTML = renderAlteracaoField();
                bindAlteracaoField();
              }
            } else {
              // Documento e QUOTE_ID vêm em cada row (buildProposalControlRows), pois o mapa
              // versão→elemento quebrava quando VERSAO era inferida após ordenação.
              let tableRows = '';
              rows.forEach((row) => {
                const quoteIdValue = row._quoteIdStr || '';
                const fileMeta = extractVersionProposalFileMeta(row._fileRaw);
                if (quoteIdValue) {
                  
                }
                
                // Se não tiver QUOTE_ID, ainda permite clicar mas mostra aviso
                const hasQuoteId = quoteIdValue && quoteIdValue !== '0' && quoteIdValue !== '';
                const rowClass = hasQuoteId ? 'version-row' : 'version-row-no-data';
                const rowStyle = hasQuoteId 
                  ? 'border-bottom:1px solid #eef1f7;cursor:pointer;transition:background-color 0.2s;'
                  : 'border-bottom:1px solid #eef1f7;cursor:pointer;transition:background-color 0.2s;opacity:0.7;';
                
                tableRows += `
                  <tr class="${rowClass}" data-quote-id="${quoteIdValue || ''}" data-version="${esc(row.VERSAO || '')}" style="${rowStyle}" 
                      onmouseover="this.style.backgroundColor='#f0f7ff';" 
                      onmouseout="this.style.backgroundColor='';">
                    <td style="padding:8px;text-align:center;font-weight:600;color:#1565d8;">${esc(row.VERSAO || '—')}</td>
                    <td style="padding:8px;text-align:center;">${esc(row.DATA || '—')}</td>
                    <td style="padding:8px;">${esc(row.AUTOR || '—')}</td>
                    <td style="padding:8px;">${esc(row.ALTERACAO || '—')}${!hasQuoteId ? ' <span style="color:#999;font-size:10px;">(sem dados para carregar)</span>' : ''}</td>
                    <td class="version-file-cell" style="padding:8px;text-align:center;vertical-align:middle;width:1%;white-space:nowrap;">${renderVersionProposalFileCell(fileMeta)}</td>
                  </tr>
                `;
              });

              versionsContainer.innerHTML = `
                <div style="margin-bottom:16px;">
                  <p style="font-size:13px;color:#6b7280;margin-bottom:12px;">Clique em uma versão abaixo para carregar os dados ou continue sem selecionar para começar do zero:</p>
                </div>
                <div style="border:1px solid #e2e6f3;border-radius:12px;overflow:hidden;background:#fff;">
                  <table style="width:100%;border-collapse:collapse;font-size:12px;">
                    <thead>
                      <tr style="background:#f5f6fb;">
                        <th style="padding:8px;text-align:center;border-bottom:1px solid #e2e6f3;">Versão</th>
                        <th style="padding:8px;text-align:center;border-bottom:1px solid #e2e6f3;">Data</th>
                        <th style="padding:8px;text-align:left;border-bottom:1px solid #e2e6f3;">Autor</th>
                        <th style="padding:8px;text-align:left;border-bottom:1px solid #e2e6f3;">Alteração</th>
                        <th style="padding:8px;text-align:center;border-bottom:1px solid #e2e6f3;width:1%;white-space:nowrap;">Documento</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${tableRows}
                    </tbody>
                  </table>
                </div>
              `;
              
              // Adicionar event listeners para as linhas de versão
              setTimeout(() => {
                const versionRows = versionsContainer.querySelectorAll('.version-row, .version-row-no-data');
                versionRows.forEach(row => {
                  row.addEventListener('click', function() {
                    const quoteId = this.getAttribute('data-quote-id');
                    const version = this.getAttribute('data-version');
                    const deal = window.SELECTED_DEAL || SELECTED_DEAL;
                    
                    // Destacar linha selecionada
                    versionRows.forEach(r => {
                      r.style.backgroundColor = '';
                      r.style.borderLeft = '';
                    });
                    this.style.backgroundColor = '#e3f2fd';
                    this.style.borderLeft = '3px solid #1565d8';
                    
                    // Verificar se tem QUOTE_ID válido
                    const hasValidQuoteId = quoteId && quoteId !== '' && quoteId !== '0' && !isNaN(Number(quoteId));

                    const doLoad = (qId) => {
                      if (typeof window.loadVersionData === 'function') {
                        window.loadVersionData(deal.ID, Number(qId));
                      } else if (typeof loadVersionData === 'function') {
                        loadVersionData(deal.ID, Number(qId));
                      }
                    };

                    if (hasValidQuoteId && deal && deal.ID) {
                      
                      doLoad(quoteId);

                    } else if (deal && deal.ID) {
                      // Versão salva sem vínculo com proposta (quoteId não registrado na época).
                      // Busca a proposta mais recente do negócio como fallback.
                      const statusBar = document.getElementById('status-bar');
                      if (statusBar) statusBar.innerText = 'Buscando proposta mais recente do negócio...';

                      BX24.callMethod(
                        'crm.quote.list',
                        {
                          order:  { ID: 'DESC' },
                          filter: { DEAL_ID: deal.ID },
                          select: ['ID', 'DEAL_ID', 'TITLE'],
                          start: 0
                        },
                        function (res) {
                          if (res.error()) {
                            if (statusBar) statusBar.innerText = 'Erro ao buscar proposta: ' + res.error();
                            return;
                          }
                          const quotes = res.data() || [];
                          if (!quotes.length) {
                            if (statusBar) statusBar.innerText = 'Nenhuma proposta encontrada para este negócio.';
                            return;
                          }
                          const latestQuote = quotes[0];
                          
                          if (statusBar) statusBar.innerText = 'Carregando proposta #' + latestQuote.ID + '...';
                          doLoad(latestQuote.ID);
                        }
                      );
                    }
                  });
                });

                versionsContainer.querySelectorAll('.version-file-disk').forEach((btn) => {
                  btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const id = btn.getAttribute('data-disk-id');
                    const action = btn.getAttribute('data-action') || 'view';
                    if (!id || typeof BX24 === 'undefined' || !BX24.callMethod) return;
                    BX24.callMethod('disk.file.get', { id: id }, function (res) {
                      if (res.error()) {
                        
                        return;
                      }
                      const d = res.data() || {};
                      const openUrl =
                        action === 'download'
                          ? d.DOWNLOAD_URL || d.downloadUrl || d.url || d.URL
                          : d.DETAIL_URL ||
                            d.detailUrl ||
                            d.SHOW_URL ||
                            d.showUrl ||
                            d.DOWNLOAD_URL ||
                            d.downloadUrl ||
                            d.url ||
                            d.URL;
                      if (openUrl) window.open(openUrl, '_blank');
                    });
                  });
                });
              }, 100);
              
              // Renderizar campo de alteração
              if (wrapAlteracao) {
                wrapAlteracao.innerHTML = renderAlteracaoField();
                bindAlteracaoField();
              }
            }
          } else {
            versionsContainer.innerHTML = '<p style="font-size:12px;color:#c62828;">Erro: função buildProposalControlRows não encontrada.</p>';
          }
        } else {
          versionsContainer.innerHTML = '<p style="font-size:12px;color:#c62828;">Erro: função getAllVersionsFromList não encontrada.</p>';
        }
      } catch (error) {
        
        versionsContainer.innerHTML = `
          <div style="padding:16px;background:#fee;border-radius:10px;border:1px solid #fcc;">
            <p style="font-size:13px;color:#c62828;margin:0;font-weight:600;">Erro ao carregar versões</p>
            <p style="font-size:11px;color:#c62828;margin-top:6px;margin-bottom:0;">${esc(String(error))}</p>
            <p style="font-size:11px;color:#666;margin-top:8px;margin-bottom:0;">Verifique o console para mais detalhes.</p>
          </div>
        `;
      }
    }
  };

  // ----------------------------
  // RENDER: STEP 6 - PROPOSTA
  // ----------------------------
  // Renderizar objetivo no Step 1 (Negócio)
  window.renderStep1Objetivo = function renderStep1Objetivo() {
    const wrapObjective = document.getElementById('proposal-objective-wrap-step1');
    if (!wrapObjective) return;
    
    wrapObjective.innerHTML = renderObjectiveField();
    bindObjectiveField();
  };
  
  window.renderStep6Proposta = function renderStep6Proposta() {
    const container = document.getElementById('final-specs-review');
    // Objetivo agora está no Step 1, não renderiza mais aqui
    const items = getAllItems();

    // Atualiza campos estáticos do HTML
    updateStaticFields();

    // Atualiza campos de prazos (somente visualização)
    const CO = window.CLIENT_OPTIONS || {};
    const elPagamento = document.getElementById('rev-pagamento');
    const elPrazoEntrega = document.getElementById('rev-prazo-entrega');
    const elCnpjFaturamento = document.getElementById('rev-cnpj-faturamento');
    const elCnpjEntrega = document.getElementById('rev-cnpj-entrega');
    
    if (elPagamento) {
      elPagamento.textContent = CO.proposalPagamento || '—';
    }
    if (elPrazoEntrega) {
      const prazo = CO.proposalPrazoEntrega;
      if (prazo !== undefined && prazo !== null && prazo !== '') {
        elPrazoEntrega.textContent = `${prazo} dia${Number(prazo) !== 1 ? 's' : ''}`;
      } else {
        elPrazoEntrega.textContent = '—';
      }
    }
    // CNPJ Faturamento e Entrega: exibir CNPJ do cliente (não há mais campos no formulário)
    const companyCnpj = (function getCompanyCnpjForReview() {
      const company = window.COMPANY_DATA;
      if (!company) return '';
      const CF = window.COMPANY_CUSTOM_FIELDS || {};
      if (CF.CNPJ && company[CF.CNPJ]) {
        const cnpj = company[CF.CNPJ];
        return typeof cnpj === 'string' ? cnpj : (cnpj?.VALUE || cnpj?.value || '');
      }
      return '';
    })();
    const cnpjDisplay = companyCnpj ? String(companyCnpj).trim() : '—';
    if (elCnpjFaturamento) elCnpjFaturamento.textContent = cnpjDisplay;
    if (elCnpjEntrega) elCnpjEntrega.textContent = cnpjDisplay;

    // Alteração / observações (revisão): mesmo bloco editável da etapa Versão
    const wrapAlteracao = document.getElementById('proposal-alteracao-wrap');
    if (wrapAlteracao) {
      ensureAlteracaoState();
      const t0 = document.getElementById('proposal-alteracao-step0');
      if (t0 && !(String(window.CLIENT_OPTIONS.proposalAlteracao || '').trim()) && t0.value) {
        window.CLIENT_OPTIONS.proposalAlteracao = t0.value;
      }
      wrapAlteracao.innerHTML = renderAlteracaoField();
      bindAlteracaoField();
    }

    // separa produtos e serviços
    const products = items.filter(x => !x.isService);
    const services = items.filter(x => !!x.isService);

    // objetivo agora está no Step 1, não renderiza mais aqui

    if (!items.length) {
      if (container) {
        container.innerHTML = '<p style="font-size:12px;color:#777;">Nenhum item selecionado.</p>';
      }
      setReviewTotalBrlDisplays(null);
      return;
    }

    // Mesmo layout do passo 3 (tabela produtos/serviços), somente leitura
    if (container) {
      const prodBlock = (typeof window.buildReviewStep3ProductTableBlock === 'function')
        ? window.buildReviewStep3ProductTableBlock(products, 'Produtos', 'Total de Produtos')
        : buildItemsTable(products, 'Produtos', 'Total de Produtos');
      const svcBlock = (typeof window.buildReviewStep3ServiceTableBlock === 'function')
        ? window.buildReviewStep3ServiceTableBlock(services, 'Serviços', 'Total de Serviços')
        : buildItemsTable(services, 'Serviços', 'Total de Serviços');

      const totalBRL = prodBlock.totalBRL + svcBlock.totalBRL;

      let html = `
        <div style="margin-top:6px;">
          ${prodBlock.table}
          ${svcBlock.table}
        </div>
      `;

      container.innerHTML = html;
      bindReviewStep3RowToggles(container);

      setReviewTotalBrlDisplays(totalBRL);
    }
  };

  // ----------------------------
  // AUTO RE-RENDER
  // ----------------------------
  document.addEventListener('app:changed', function (e) {
    const src = e?.detail?.source;
    if (src === 'deal' && typeof window.renderStep1Objetivo === 'function') {
      window.renderStep1Objetivo();
    }
    if (src === 'deal' || src === 'client') {
      if (typeof window.preencherResumoClienteFromEntities === 'function') {
        window.preencherResumoClienteFromEntities(window.COMPANY_DATA, window.CONTACT_DATA);
      }
    }
    // Não re-renderizar se o evento vier de 'review' durante digitação (evita perda de foco)
    // Só re-renderizar se vier de outras fontes ou se for explicitamente solicitado
    if (src === 'products' || src === 'services' || src === 'client' || src === 'deal') {
      if (typeof window.renderStep6Proposta === 'function') {
        window.renderStep6Proposta();
      } else if (typeof window.renderStep5FinalReview === 'function') {
      window.renderStep5FinalReview();
      }
    }
    // Se for 'review', só re-renderizar se não houver campos em foco
    if (src === 'review') {
      const activeEl = document.activeElement;
      const isInputFocused = activeEl && (
        activeEl.id === 'proposal-objective' ||
        activeEl.id === 'proposal-pagamento' ||
        activeEl.id === 'proposal-prazo-entrega' ||
        activeEl.id === 'proposal-alteracao'
      );
      if (!isInputFocused) {
        if (typeof window.renderStep6Proposta === 'function') {
          window.renderStep6Proposta();
        } else if (typeof window.renderStep5FinalReview === 'function') {
        window.renderStep5FinalReview();
        }
      }
    }
  });

})();
