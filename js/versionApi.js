// Cliente HTTP para versionamento em banco (API /api/versions).
// Ative com window.VERSION_STORAGE = 'database' e configure VERSION_API_BASE no config.js.

(function () {
  function isDatabase() {
    return String(window.VERSION_STORAGE || '').toLowerCase() === 'database';
  }

  function baseUrl() {
    const b = window.VERSION_API_BASE || '';
    return String(b).replace(/\/$/, '');
  }

  function headers() {
    const h = {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': '69420',
    };
    if (typeof window.VERSION_API_KEY === 'string' && window.VERSION_API_KEY) {
      h['X-API-Key'] = window.VERSION_API_KEY;
    }
    return h;
  }

  function mapRowToPseudoElement(row) {
    if (!row || typeof row !== 'object') return null;
    const id = row.id != null ? Number(row.id) : null;
    const q = row.quoteId != null ? Number(row.quoteId) : null;
    const disk = row.diskFileId != null && String(row.diskFileId).trim() !== '' ? String(row.diskFileId).trim() : null;
    const pdfP = row.pdfPath != null ? row.pdfPath : row.pdf_path;
    const docxP = row.docxPath != null ? row.docxPath : row.docx_path;
    const hasPdf = !!(pdfP != null && String(pdfP).trim() !== '');
    const hasDocx = !!(docxP != null && String(docxP).trim() !== '');
    return {
      ID: id,
      VERSAO: String(row.version != null ? row.version : ''),
      QUOTE_ID: q != null && !isNaN(q) && q > 0 ? q : '',
      ALTERACAO: row.alteracao != null ? String(row.alteracao) : '',
      AUTOR_NOME: row.autor != null ? String(row.autor) : '',
      DATA: row.createdAt != null ? String(row.createdAt) : '',
      DATE_CREATE: row.createdAt != null ? String(row.createdAt) : '',
      __diskFileId: disk,
      __fromVersionDatabase: true,
      __hasPdf: hasPdf,
      __hasDocx: hasDocx,
    };
  }

  function apiOriginFromVersionsBase() {
    const b = baseUrl();
    if (!b) return '';
    return String(b).replace(/\/api\/versions\/?$/i, '');
  }

  window.versionApiVersionFileUrl = function versionApiVersionFileUrl(rowId, type) {
    const o = apiOriginFromVersionsBase();
    const id = Number(rowId);
    const t = String(type || 'pdf').toLowerCase();
    if (!o || !Number.isFinite(id) || id <= 0) return '';
    if (t !== 'pdf' && t !== 'docx') return '';
    return o + '/api/versions/' + encodeURIComponent(String(id)) + '/file?type=' + encodeURIComponent(t);
  };

  window.versionApiDownloadVersionFile = function versionApiDownloadVersionFile(rowId, type, filename) {
    const url = window.versionApiVersionFileUrl(rowId, type);
    if (!url) return Promise.reject(new Error('URL de download inválida'));
    return fetch(url, { method: 'GET', headers: headers() }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          let msg = 'Download falhou (' + r.status + ')';
          try {
            const j = JSON.parse(t);
            if (j && j.error) msg = j.error;
          } catch (e) {}
          throw new Error(msg);
        });
      }
      return r.blob().then(function (blob) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename || 'proposta.' + String(type || 'pdf');
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(a.href);
      });
    });
  };

  window.versionStorageIsDatabase = isDatabase;

  /**
   * @param {number} dealId
   * @returns {Promise<object[]>} pseudo-elementos compatíveis com calculateNextVersion / buildProposalControlRows
   */
  window.versionApiFetchDealVersions = function versionApiFetchDealVersions(dealId) {
    const d = Number(dealId);
    if (!isDatabase() || !baseUrl() || !Number.isFinite(d) || d <= 0) {
      return Promise.resolve([]);
    }
    const url = baseUrl() + '?dealId=' + encodeURIComponent(String(d));
    return fetch(url, { method: 'GET', headers: headers() })
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) {
            throw new Error((j && j.error) || r.statusText || 'Erro ao buscar versões');
          }
          return j;
        });
      })
      .then(function (data) {
        const list = (data && data.versions) || [];
        return list.map(mapRowToPseudoElement).filter(Boolean);
      });
  };

  /**
   * Lista bruta (admin / sidebar) — GET sem dealId
   */
  window.versionApiFetchAllVersions = function versionApiFetchAllVersions(limit) {
    if (!isDatabase() || !baseUrl()) {
      return Promise.resolve([]);
    }
    const lim = limit != null ? Number(limit) : 2000;
    const url = baseUrl() + '?limit=' + encodeURIComponent(String(Number.isFinite(lim) ? lim : 2000));
    return fetch(url, { method: 'GET', headers: headers() })
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) throw new Error((j && j.error) || r.statusText || 'Erro ao listar versões');
          return j;
        });
      })
      .then(function (data) {
        return (data && data.versions) || [];
      });
  };

  /**
   * Mesmo formato que oc-automation getDealVersions (processed)
   */
  window.versionApiFetchDealVersionsAutomation = function versionApiFetchDealVersionsAutomation(dealId) {
    return window.versionApiFetchDealVersions(dealId).then(function (elements) {
      return (elements || []).map(function (el) {
        const q = el.QUOTE_ID != null && el.QUOTE_ID !== '' ? Number(el.QUOTE_ID) : null;
        return {
          elementId: el.ID,
          versao: el.VERSAO ? Number(el.VERSAO) : null,
          quoteId: q != null && !isNaN(q) && q > 0 ? q : null,
          raw: el,
        };
      });
    });
  };

  window.versionApiSaveVersion = function versionApiSaveVersion(payload) {
    if (!isDatabase() || !baseUrl()) {
      return Promise.reject(new Error('VERSION_API_BASE não configurado'));
    }
    const body = {
      dealId: Number(payload.dealId),
      quoteId: payload.quoteId != null && payload.quoteId !== '' ? Number(payload.quoteId) : null,
      version: Number(payload.versao != null ? payload.versao : payload.version),
      alteracao: payload.alteracao != null ? String(payload.alteracao) : '',
      autor: (payload.autorNome != null ? String(payload.autorNome) : payload.autor != null ? String(payload.autor) : '').trim(),
      diskFileId:
        payload.diskFileId != null && String(payload.diskFileId).trim() !== ''
          ? String(payload.diskFileId).trim()
          : null,
    };
    return fetch(baseUrl(), {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) {
          throw new Error((j && j.error) || r.statusText || 'Erro ao salvar versão');
        }
        return j.version || j;
      });
    });
  };

  window.versionApiPatchVersionDisk = function versionApiPatchVersionDisk(versionRowId, diskFileId) {
    if (!isDatabase() || !baseUrl()) {
      return Promise.reject(new Error('VERSION_API_BASE não configurado'));
    }
    const id = Number(versionRowId);
    if (!Number.isFinite(id) || id <= 0) {
      return Promise.reject(new Error('id inválido'));
    }
    return fetch(baseUrl() + '/' + id + '/disk', {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify({ diskFileId: String(diskFileId) }),
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || r.statusText || 'Erro ao anexar arquivo');
        return j.version || j;
      });
    });
  };
})();
