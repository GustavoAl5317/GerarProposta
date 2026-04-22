/**
 * Etapa «Versão» (step 0): alteração da próxima versão + lista + downloads PDF/DOCX.
 */
(function () {
  function ensureClientOptions() {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== 'object') {
      window.CLIENT_OPTIONS = {};
    }
    if (typeof window.CLIENT_OPTIONS.proposalAlteracao !== 'string') {
      window.CLIENT_OPTIONS.proposalAlteracao = '';
    }
  }

  function wireAlteracaoStep0() {
    var el = document.getElementById('proposal-alteracao-step0');
    if (!el || el.dataset.wiredAlteracao === '1') return;
    el.dataset.wiredAlteracao = '1';
    el.addEventListener('input', function () {
      ensureClientOptions();
      window.CLIENT_OPTIONS.proposalAlteracao = this.value || '';
    });
    el.addEventListener('blur', function () {
      document.dispatchEvent(new CustomEvent('app:changed', { detail: { source: 'versions-step' } }));
    });
  }

  function syncAlteracaoStep0FromOptions() {
    var ta = document.getElementById('proposal-alteracao-step0');
    if (!ta || ta === document.activeElement) return;
    ensureClientOptions();
    ta.value = window.CLIENT_OPTIONS.proposalAlteracao || '';
  }

  function selectedDealId() {
    var d = window.SELECTED_DEAL;
    return d && d.ID ? Number(d.ID) : null;
  }

  function renderEmpty(root, html) {
    root.innerHTML = html;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bindDownload(btn, rowId, type, fallbackName) {
    if (!btn || !rowId) return;
    btn.addEventListener('click', function () {
      if (typeof window.versionApiDownloadVersionFile !== 'function') return;
      window.versionApiDownloadVersionFile(rowId, type, fallbackName).catch(function (e) {
        if (typeof window.showToast === 'function') {
          window.showToast((e && e.message) || 'Falha no download', 'error');
        }
      });
    });
  }

  function renderCards(root, elements) {
    var list = Array.isArray(elements) ? elements : [];
    if (list.length === 0) {
      renderEmpty(
        root,
        '<div class="versions-step-empty"><div class="versions-step-empty__icon">📄</div>' +
          '<p>Ainda não há versões registradas para este negócio.</p>' +
          '<p class="hint" style="margin-top:8px;">Após <strong>gerar a proposta</strong> na etapa Revisão, os arquivos PDF e Word aparecerão aqui.</p></div>'
      );
      return;
    }

    var n = list.length;
    var frag =
      '<div class="versions-step-meta-bar' +
      (n > 5 ? ' versions-step-meta-bar--many' : '') +
      '" role="status">' +
      '<span class="versions-step-meta-bar__count"><strong>' +
      n +
      '</strong> ' +
      (n === 1 ? 'versão' : 'versões') +
      ' neste negócio</span>' +
      '<span class="versions-step-meta-bar__hint">Deslize para ver todas</span>' +
      '</div>';
    frag += '<div class="versions-step-scroll" role="region" aria-label="Lista de versões da proposta">';
    frag += '<div class="versions-step-grid">';
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var vid = el.ID != null ? Number(el.ID) : NaN;
      var vnum = escapeHtml(el.VERSAO || '—');
      var rawD = el.DATA != null && String(el.DATA) !== '' ? el.DATA : el.DATE_CREATE;
      var data =
        rawD != null && String(rawD) !== '' && typeof window.formatDateDisplayBr === 'function'
          ? escapeHtml(window.formatDateDisplayBr(String(rawD)))
          : escapeHtml(rawD != null && String(rawD) !== '' ? String(rawD) : '—');
      var autor = escapeHtml(el.AUTOR_NOME || el.AUTOR || '');
      var alt = escapeHtml(el.ALTERACAO || '');
      var hasPdf = !!el.__hasPdf;
      var hasDocx = !!el.__hasDocx;

      frag += '<article class="versions-card">';
      frag += '<div class="versions-card__head">';
      frag += '<span class="versions-card__badge">v' + vnum + '</span>';
      frag += '<div class="versions-card__meta">' + (data || '—') + '</div>';
      frag += '</div>';
      frag += '<div class="versions-card__body">';
      if (autor) {
        frag += '<div class="versions-card__label">Autor</div><div class="versions-card__value">' + autor + '</div>';
      }
      if (alt) {
        frag +=
          '<div class="versions-card__label" style="margin-top:0.45rem">Alteração</div><div class="versions-card__value versions-card__value--clamp" title="' +
          alt +
          '">' +
          alt +
          '</div>';
      }
      frag += '</div>';
      frag += '<div class="versions-card__actions">';
      frag +=
        '<button type="button" class="versions-card__btn versions-card__btn--pdf" data-v-act="pdf" data-v-id="' +
        vid +
        '" ' +
        (hasPdf ? '' : 'disabled') +
        ' title="' +
        (hasPdf ? 'Baixar PDF' : 'PDF ainda não gerado para esta versão') +
        '">PDF</button>';
      frag +=
        '<button type="button" class="versions-card__btn versions-card__btn--docx" data-v-act="docx" data-v-id="' +
        vid +
        '" ' +
        (hasDocx ? '' : 'disabled') +
        ' title="' +
        (hasDocx ? 'Baixar Word' : 'Word ainda não gerado para esta versão') +
        '">Word</button>';
      frag += '</div></article>';
    }
    frag += '</div></div>';
    frag +=
      '<p class="versions-step-hint">Os botões liberam após uma geração bem-sucedida no servidor (mesma sessão em que a versão foi criada).</p>';
    root.innerHTML = frag;

    function nameForCard(btn, ext) {
      var card = btn.closest('.versions-card');
      var badge = card && card.querySelector('.versions-card__badge');
      var v = badge ? String(badge.textContent || '').replace(/^v/i, '').trim() : '';
      var d = selectedDealId() || 0;
      return 'proposta-deal' + d + '-v' + v + '.' + ext;
    }

    root.querySelectorAll('.versions-card__btn[data-v-act="pdf"]:not([disabled])').forEach(function (b) {
      var id = Number(b.getAttribute('data-v-id'));
      bindDownload(b, id, 'pdf', nameForCard(b, 'pdf'));
    });
    root.querySelectorAll('.versions-card__btn[data-v-act="docx"]:not([disabled])').forEach(function (b) {
      var id = Number(b.getAttribute('data-v-id'));
      bindDownload(b, id, 'docx', nameForCard(b, 'docx'));
    });
  }

  // Só reage a mudança de negócio; outros app:changed (produtos, serviços, revisão) não devem refazer o fetch.
  document.addEventListener('app:changed', function (e) {
    var src = e && e.detail && e.detail.source;
    if (src !== 'deal') return;
    if (window.CURRENT_STEP !== 0) return;
    if (typeof window.renderVersionsStep === 'function') window.renderVersionsStep();
  });

  var _versionsFetchSeq = 0;

  window.renderVersionsStep = function renderVersionsStep() {
    wireAlteracaoStep0();
    syncAlteracaoStep0FromOptions();

    var root = document.getElementById('versions-step-root');
    if (!root) return;

    var id = selectedDealId();
    if (!id || id <= 0) {
      _versionsFetchSeq += 1;
      renderEmpty(
        root,
        '<div class="versions-step-empty"><div class="versions-step-empty__icon">📂</div>' +
          '<p>Selecione um <strong>negócio</strong> na lista à esquerda para ver o histórico de versões.</p></div>'
      );
      return;
    }

    var fetchId = ++_versionsFetchSeq;
    root.innerHTML =
      '<div class="versions-step-loading"><div class="versions-step-loading__orb"></div><p>Carregando versões…</p></div>';

    if (typeof window.versionApiFetchDealVersions !== 'function') {
      renderEmpty(
        root,
        '<div class="versions-step-error">Módulo de API de versões não disponível.</div>'
      );
      return;
    }

    window
      .versionApiFetchDealVersions(id)
      .then(function (elements) {
        if (fetchId !== _versionsFetchSeq) return;
        if (window.CURRENT_STEP !== 0) return;
        var r = document.getElementById('versions-step-root');
        if (!r || r !== root) return;
        renderCards(root, elements);
      })
      .catch(function (e) {
        if (fetchId !== _versionsFetchSeq) return;
        if (window.CURRENT_STEP !== 0) return;
        var r = document.getElementById('versions-step-root');
        if (!r || r !== root) return;
        renderEmpty(
          root,
          '<div class="versions-step-error">Não foi possível carregar as versões. ' +
            escapeHtml(e && e.message ? e.message : String(e)) +
            '</div>'
        );
      });
  };
})();
