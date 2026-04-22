// js/deals.js

// Cache para evitar chamadas duplicadas da API
window.LAST_SENT_CNPJ_BY_DEAL = window.LAST_SENT_CNPJ_BY_DEAL || {};

// IDs do negócio e empresa selecionados (para uso quando Step Cliente for exibido)
window.SELECTED_DEAL_ID = window.SELECTED_DEAL_ID || null;
window.SELECTED_COMPANY_ID = window.SELECTED_COMPANY_ID || null;

/** Campo do negócio com IE — alinhado ao config.js (segunda requisição deal.get). */
if (typeof window.DEAL_CLIENT_IE_UF === "undefined") {
  window.DEAL_CLIENT_IE_UF = "UF_CRM_1776177788";
}

/** Lista no negócio: local de faturamento (ex.: Barueri x Espírito Santo) → `CLIENT_OPTIONS.faturamentoUF` para CNPJ na proposta. */
if (typeof window.DEAL_UF_LOCAL_FATURAMENTO === "undefined") {
  window.DEAL_UF_LOCAL_FATURAMENTO = "UF_CRM_1776194775";
}

/**
 * Converte o rótulo da lista de local de faturamento em UF usada em docs.js (SP → Barueri, demais → ES).
 */
function mapLocalFaturamentoListLabelToFaturamentoUF(label) {
  if (label == null || label === "") return null;
  var t = String(label).trim();
  var u = t
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (u.indexOf("BARUERI") !== -1) return "SP";
  if (u === "SP" || u.indexOf("SAO PAULO") !== -1) return "SP";
  if (u.indexOf("ESPIRITO") !== -1) return "ES";
  if (u === "ES") return "ES";
  return null;
}

/**
 * Lê o campo lista do negócio (UF_CRM_1776194775) e define CLIENT_OPTIONS.faturamentoUF.
 */
window.applyLocalFaturamentoUfFromDeal = function applyLocalFaturamentoUfFromDeal(deal) {
  var FIELD = window.DEAL_UF_LOCAL_FATURAMENTO || "UF_CRM_1776194775";
  if (!deal || typeof deal !== "object") return;
  var raw = deal[FIELD];
  if (raw === undefined || raw === null || raw === "") return;

  var syncLabel = "";
  if (typeof raw === "object" && !Array.isArray(raw)) {
    syncLabel = String(
      raw.VALUE ||
        raw.value ||
        raw.TEXT ||
        raw.text ||
        raw.FORMATTED_VALUE ||
        ""
    ).trim();
  }

  var enumId =
    typeof raw === "object" && !Array.isArray(raw)
      ? raw.VALUE_ID ??
        raw.valueId ??
        raw.ID ??
        raw.id ??
        raw.VALUE ??
        raw.value ??
        raw
      : raw;

  function setLocalFaturamentoDisplay(label, mappedUf) {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== "object") {
      window.CLIENT_OPTIONS = {};
    }
    var t = String(label || "").trim();
    if (t && !/^\d+$/.test(t) && t !== "[object Object]") {
      window.CLIENT_OPTIONS.localFaturamentoDisplay = t;
    } else if (mappedUf === "ES") {
      window.CLIENT_OPTIONS.localFaturamentoDisplay = "Espírito Santo";
    } else if (mappedUf === "SP") {
      window.CLIENT_OPTIONS.localFaturamentoDisplay = "Barueri";
    }
  }

  var mappedSync = mapLocalFaturamentoListLabelToFaturamentoUF(syncLabel);
  if (mappedSync) {
    if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== "object") {
      window.CLIENT_OPTIONS = {};
    }
    window.CLIENT_OPTIONS.faturamentoUF = mappedSync;
    setLocalFaturamentoDisplay(syncLabel, mappedSync);
  }

  if (typeof window.traduzirEnumParaTexto === "function") {
    window.traduzirEnumParaTexto(enumId, FIELD, function (label) {
      var m = mapLocalFaturamentoListLabelToFaturamentoUF(label || syncLabel);
      if (m) {
        if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== "object") {
          window.CLIENT_OPTIONS = {};
        }
        window.CLIENT_OPTIONS.faturamentoUF = m;
        setLocalFaturamentoDisplay(label || syncLabel, m);
      }
      if (typeof window.emitAppChange === "function") {
        window.emitAppChange("deal");
      } else {
        document.dispatchEvent(new CustomEvent("app:changed", { detail: { source: "deal" } }));
      }
    });
  }
};

function extractDealUserFieldScalar(raw) {
  if (raw === undefined || raw === null || raw === "") return "";
  if (typeof window.unwrapBxValue === "function") {
    var u = String(window.unwrapBxValue(raw) || "").trim();
    if (u && u !== "[object Object]") return u;
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    var v =
      raw.VALUE ??
      raw.value ??
      raw.FORMATTED_VALUE ??
      raw.formattedValue ??
      raw.TEXT ??
      raw.text;
    if (v !== undefined && v !== null && v !== "") return String(v).trim();
    v = raw.ID ?? raw.id ?? raw.VALUE_ID ?? raw.valueId;
    if (v !== undefined && v !== null && v !== "") return String(v).trim();
    return "";
  }
  if (Array.isArray(raw)) {
    if (!raw.length) return "";
    return extractDealUserFieldScalar(raw[0]);
  }
  return String(raw).trim();
}
window.extractDealUserFieldScalar = extractDealUserFieldScalar;

/** ID numérico de enum/lista no retorno crm.deal.get (ex.: { VALUE_ID: "12" } sem VALUE). */
function dealUserFieldEnumId(raw) {
  if (raw === undefined || raw === null || raw === "") return "";
  if (typeof raw === "number" && Number.isFinite(raw)) return String(Math.trunc(raw));
  if (typeof raw === "string") {
    var ts = raw.trim();
    return /^\d+$/.test(ts) ? ts : "";
  }
  if (Array.isArray(raw)) {
    if (!raw.length) return "";
    return dealUserFieldEnumId(raw[0]);
  }
  if (typeof raw === "object") {
    var id = raw.VALUE_ID ?? raw.valueId ?? raw.ID ?? raw.id;
    if (id !== undefined && id !== null && id !== "") {
      var sid = String(id).trim();
      if (/^\d+$/.test(sid)) return sid;
    }
  }
  return "";
}
window.dealUserFieldEnumId = dealUserFieldEnumId;

/**
 * Resolve IE a partir de UF do negócio: texto livre, enum (lista) ou — só se o valor for o COMPANY_ID do card —
 * busca a IE em crm.company.get.
 *
 * Evita tratar IE numérica (só dígitos) como ID de empresa aleatório: isso gerava company.get errado e “sumia” a IE.
 */
function resolveClienteIEFromDealUF(rawIeDeal, callback) {
  var fieldCode =
    (window.DEAL_CLIENT_IE_UF && String(window.DEAL_CLIENT_IE_UF).trim()) || "";
  var s = extractDealUserFieldScalar(rawIeDeal);
  if (!s) {
    var enumIdOnly = dealUserFieldEnumId(rawIeDeal);
    if (
      enumIdOnly &&
      fieldCode &&
      typeof window.traduzirEnumParaTexto === "function"
    ) {
      window.traduzirEnumParaTexto(enumIdOnly, fieldCode, function (txt) {
        var t = String(txt || "").trim();
        callback(t && t !== enumIdOnly ? t : enumIdOnly);
      });
      return;
    }
    callback("");
    return;
  }
  if (!/^\d+$/.test(s)) {
    callback(s);
    return;
  }
  var numId = Number(s);
  if (!numId || numId <= 0) {
    callback(s);
    return;
  }

  var dealCompanyId =
    window.SELECTED_DEAL && window.SELECTED_DEAL.COMPANY_ID != null
      ? Number(window.SELECTED_DEAL.COMPANY_ID)
      : 0;

  var tryCompanyIe = function () {
    if (typeof BX24 === "undefined" || !BX24.callMethod) {
      callback(s);
      return;
    }
    var CF = window.COMPANY_CUSTOM_FIELDS || {};
    var sel = ["ID", "TITLE"];
    if (CF.IE) sel.push(CF.IE);
    BX24.callMethod(
      "crm.company.get",
      { id: numId, select: sel },
      function (res) {
        if (res.error()) {
          callback(s);
          return;
        }
        var co = res.data();
        var ie = "";
        if (CF.IE && co && co[CF.IE] !== undefined && co[CF.IE] !== null) {
          ie = extractDealUserFieldScalar(co[CF.IE]);
        }
        callback(ie || s);
      }
    );
  };

  // Só interpreta como “ID da empresa ligada ao negócio” quando bate com COMPANY_ID.
  if (dealCompanyId && numId === dealCompanyId) {
    if (typeof window.traduzirEnumParaTexto === "function" && fieldCode) {
      window.traduzirEnumParaTexto(numId, fieldCode, function (txt) {
        var t = String(txt || "").trim();
        if (t && t !== String(numId)) {
          callback(t);
          return;
        }
        tryCompanyIe();
      });
    } else {
      tryCompanyIe();
    }
    return;
  }

  // Número no card mas não é o COMPANY_ID: típico de IE só com dígitos ou ID de item de lista.
  if (typeof window.traduzirEnumParaTexto === "function" && fieldCode) {
    window.traduzirEnumParaTexto(numId, fieldCode, function (txt) {
      var t = String(txt || "").trim();
      if (t && t !== String(numId)) {
        callback(t);
        return;
      }
      callback(s);
    });
  } else {
    callback(s);
  }
}
window.resolveClienteIEFromDealUF = resolveClienteIEFromDealUF;

// Carrega o usuário atual se ainda não estiver disponível
function ensureCurrentUser(cb) {
  if (window.CURRENT_USER && window.CURRENT_USER.ID) {
    cb(window.CURRENT_USER);
    return;
  }

  BX24.callMethod("user.current", {
    // Solicitar campos do departamento para verificar se é Engenharia
    select: ["ID", "NAME", "LAST_NAME", "EMAIL", "UF_DEPARTMENT"]
  }, function (res) {
    if (res.error()) {
      cb(null);
      return;
    }
    window.CURRENT_USER = res.data();
    cb(window.CURRENT_USER);
  });
}

/**
 * Verifica se o usuário pertence ao departamento de Engenharia
 * @param {Object} user - Objeto do usuário com UF_DEPARTMENT
 * @param {Function} callback - Callback com resultado (true/false)
 */
function isUserFromEngenharia(user, callback) {
  // ID do departamento de Engenharia (pode vir do config.js ou usar valor padrão)
  const ENGENHARIA_DEPARTMENT_ID = window.ENGENHARIA_DEPARTMENT_ID || 5;
  
  if (!user) {
    callback(false);
    return;
  }

  // Se não tem departamento, não é Engenharia
  if (!user.UF_DEPARTMENT) {
    callback(false);
    return;
  }

  const departmentIds = Array.isArray(user.UF_DEPARTMENT) 
    ? user.UF_DEPARTMENT 
    : [user.UF_DEPARTMENT];

  if (departmentIds.length === 0) {
    callback(false);
    return;
  }

  // Verificar se algum dos departamentos do usuário é o ID 5 (Engenharia)
  const isEngenharia = departmentIds.some(function(deptId) {
    const deptIdNum = Number(deptId);
    return deptIdNum === ENGENHARIA_DEPARTMENT_ID;
  });

  callback(isEngenharia);
}

/**
 * ENTITY_ID usado em crm.status.list para etapas de negócio (funil padrão vs funis com CATEGORY_ID).
 */
function dealCategoryToStatusEntityId(categoryId) {
  var c = categoryId == null || categoryId === "" ? 0 : Number(categoryId);
  if (isNaN(c) || c === 0) return "DEAL_STAGE";
  return "DEAL_STAGE_" + c;
}

/**
 * Busca nomes das etapas (NAME) para cada funil presente em categoryIds; callback recebe
 * mapa chave "CATEGORY|STAGE_ID" -> nome legível.
 */
function fetchDealStageNameMap(categoryIds, callback) {
  var map = {};
  var ids = [];
  (categoryIds || []).forEach(function (c) {
    var n = c == null || c === "" ? 0 : Number(c);
    if (isNaN(n)) n = 0;
    if (ids.indexOf(n) < 0) ids.push(n);
  });
  if (ids.length === 0) {
    if (typeof callback === "function") callback(map);
    return;
  }
  var left = ids.length;
  ids.forEach(function (cat) {
    var entityId = dealCategoryToStatusEntityId(cat);
    BX24.callMethod(
      "crm.status.list",
      { filter: { ENTITY_ID: entityId }, order: { SORT: "ASC" } },
      function (res) {
        if (!res.error()) {
          var rows = res.data() || [];
          for (var i = 0; i < rows.length; i++) {
            var s = rows[i];
            var sid = s.STATUS_ID != null ? String(s.STATUS_ID) : s.status_id != null ? String(s.status_id) : "";
            if (sid === "") continue;
            var name = s.NAME != null && String(s.NAME).trim() !== "" ? String(s.NAME).trim() : sid;
            map[String(cat) + "|" + sid] = name;
          }
        }
        left -= 1;
        if (left <= 0 && typeof callback === "function") callback(map);
      }
    );
  });
}

function dealStageNameFromMap(map, deal) {
  var cat = deal.CATEGORY_ID != null && deal.CATEGORY_ID !== "" ? Number(deal.CATEGORY_ID) : 0;
  if (isNaN(cat)) cat = 0;
  var sid = deal.STAGE_ID != null && deal.STAGE_ID !== "" ? String(deal.STAGE_ID) : "";
  if (!sid) return "—";
  var k = String(cat) + "|" + sid;
  if (map[k]) return map[k];
  if (cat !== 0 && map["0|" + sid]) return map["0|" + sid];
  return sid;
}

function escDealListHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Definir e expor loadDeals imediatamente
window.loadDeals = function loadDeals(filterText) {
  const dealListEl = document.getElementById("deal-list");
  if (!dealListEl) {
    return;
  }

  dealListEl.innerHTML =
    '<div class="skeleton-list" role="status" aria-label="Carregando negócios">' +
    '<div class="skeleton-line"></div>'.repeat(5) +
    "</div>";

  ensureCurrentUser(function (user) {
    // Verificar se o usuário é de Engenharia
    isUserFromEngenharia(user, function(isEngenharia) {
      const filter = {};

      // ✅ Se for Engenharia, ver TODOS os negócios (sem filtro de responsável)
      // ✅ Se não for Engenharia, ver apenas seus negócios
      if (!isEngenharia) {
        const uid = user && user.ID ? Number(user.ID) : null;
        if (uid) filter["=ASSIGNED_BY_ID"] = uid;
      } else {
      }

      // filtro por título
      if (filterText && filterText.trim() !== "")
        filter["%TITLE"] = filterText.trim();

      // ✅ Se for Engenharia, ver TODAS as etapas (sem filtro de etapa)
      // ✅ Se não for Engenharia, ver apenas etapas específicas
      if (!isEngenharia) {
        filter["=STAGE_ID"] = ["PREPAYMENT_INVOICE", "EXECUTING"];
      } else {
      }

      BX24.callMethod(
        "crm.deal.list",
        {
          filter,
          order: { DATE_CREATE: "DESC" },
          select: [
            "ID",
            "TITLE",
            "OPPORTUNITY",
            "CURRENCY_ID",
            "CONTACT_ID",
            "COMPANY_ID",
            "STAGE_ID",
            "CATEGORY_ID",
          ],
        },
        function (res) {
        if (res.error()) {
          dealListEl.innerHTML =
            "Erro ao carregar negócios: " + res.error();
          return;
        }

        const deals = res.data() || [];
        
        if (!deals.length) {
          const message = isEngenharia
            ? "Nenhum negócio encontrado."
            : "Nenhum negócio encontrado nessas etapas.";
          dealListEl.innerHTML =
            '<div class="empty-state-box" role="status">' +
            '<div class="empty-state-box__icon" aria-hidden="true">📂</div>' +
            "<p>" +
            message +
            "</p>" +
            '<p class="hint hint-enhanced" style="margin-top:8px;">Ajuste o filtro de título ou verifique a etapa do funil.</p>' +
            "</div>";
          return;
        }

        var catSet = {};
        deals.forEach(function (d) {
          var c = d.CATEGORY_ID != null && d.CATEGORY_ID !== "" ? Number(d.CATEGORY_ID) : 0;
          if (isNaN(c)) c = 0;
          catSet[c] = true;
        });
        var categoryIds = Object.keys(catSet);

        fetchDealStageNameMap(categoryIds, function (stageNameMap) {
          var html = "";
          deals.forEach(function (d) {
            var stageLabel = escDealListHtml(dealStageNameFromMap(stageNameMap, d));
            html +=
              '<div class="deal-item" data-id="' +
              d.ID +
              '">' +
              '<div class="deal-title">#' +
              d.ID +
              " - " +
              escDealListHtml(d.TITLE || "(sem título)") +
              "</div>" +
              '<div class="deal-meta">Etapa: ' +
              stageLabel +
              "</div>" +
              "</div>";
          });

          dealListEl.innerHTML = html;

          dealListEl.querySelectorAll(".deal-item").forEach(function (el) {
            el.addEventListener("click", function () {
              const id = this.getAttribute("data-id");
              if (id) {
                dealListEl
                  .querySelectorAll(".deal-item")
                  .forEach((e) => e.classList.remove("active"));
                this.classList.add("active");
                selectDeal(id);
              }
            });
          });
        });
      }
    );
    });
  });
};

function selectDeal(dealId) {
  const statusBar = document.getElementById("status-bar");
  if (statusBar) statusBar.innerText = "Carregando negócio #" + dealId + "...";

  if (typeof window.resetWizardStepperProgress === "function") {
    window.resetWizardStepperProgress();
  }

  // ✅ FIX: define o Deal ID global IMEDIATAMENTE (antes de qualquer callback)
window.DEAL_ID = String(dealId);

window.AppState = window.AppState || {};
window.AppState.DEAL_ID = String(dealId);

// também garante o seu padrão atual
window.SELECTED_DEAL_ID = Number(dealId);


  var ieUfOpt =
    (window.DEAL_CLIENT_IE_UF && String(window.DEAL_CLIENT_IE_UF).trim()) || "";
  var dealSelect = [
    "ID",
    "TITLE",
    "OPPORTUNITY",
    "CURRENCY_ID",
    "CONTACT_ID",
    "COMPANY_ID",
    "STAGE_ID",
    "CATEGORY_ID",
    "ASSIGNED_BY_ID",
    "UF_CRM_1765550733",
    "UF_CRM_1769020771",
    "UF_CRM_1770230711",
    "UF_CRM_1772730777",
    "UF_CRM_1775846262",
    "UF_CRM_1775846443",
    "UF_CRM_1776194775",
    "UF_CRM_1776833761",
  ];
  if (ieUfOpt && dealSelect.indexOf(ieUfOpt) < 0) {
    dealSelect.push(ieUfOpt);
  }

  BX24.callMethod(
    "crm.deal.get",
    {
      id: dealId,
      select: dealSelect,
    },
    function (res) {
      if (res.error()) {
        if (statusBar)
          statusBar.innerText = "Erro ao carregar negócio: " + res.error();
        return;
      }

      window.SELECTED_DEAL = res.data();

      if (typeof window.propostaFlowSnapshot === "function") {
        window.propostaFlowSnapshot("negocio:crm.deal.get", window.SELECTED_DEAL, {
          pick: [
            "ID",
            "TITLE",
            "COMPANY_ID",
            "CONTACT_ID",
            "OPPORTUNITY",
            "CURRENCY_ID",
            "ASSIGNED_BY_ID",
            "UF_CRM_1769020771",
            "UF_CRM_1770230711",
            "UF_CRM_1772730777",
            "UF_CRM_1765550733",
          ],
          valMax: 200,
        });
        var _ufIe = window.DEAL_CLIENT_IE_UF && String(window.DEAL_CLIENT_IE_UF).trim();
        if (_ufIe && window.SELECTED_DEAL) {
          window.propostaFlowLog("negocio:campo_IE_no_deal", {
            uf: _ufIe,
            valorBruto: window.SELECTED_DEAL[_ufIe],
          });
        }
      }

      const dealTitle = document.getElementById("deal-title");
      const dealIdEl = document.getElementById("deal-id");
      const dealOpp = document.getElementById("deal-opportunity");

      if (dealTitle) dealTitle.innerText = window.SELECTED_DEAL.TITLE || "-";
      if (dealIdEl) dealIdEl.innerText = window.SELECTED_DEAL.ID || "-";
      if (dealOpp) {
        dealOpp.innerText =
          (window.SELECTED_DEAL.OPPORTUNITY || 0) +
          " " +
          (window.SELECTED_DEAL.CURRENCY_ID || "");
      }

      if (statusBar) statusBar.innerText = "Negócio carregado.";

      // Limpar cache de CNPJ quando seleciona um novo negócio
      // Isso garante que ao voltar para um negócio, os dados sejam buscados novamente
      const cacheKey = String(dealId);
      if (window.LAST_SENT_CNPJ_BY_DEAL[cacheKey]) {
        delete window.LAST_SENT_CNPJ_BY_DEAL[cacheKey];
      }

      if (typeof window.resetClientEntities === "function") {
        window.resetClientEntities();
      } else {
        window.COMPANY_DATA = null;
        window.CONTACT_DATA = null;
        window.CLIENT_OPTIONS = {
          faturamentoUF: "SP",
          isentoICMS: false,
          hasProducts: true,
          hasServices: true,
        };
      }

      const dealCompany = document.getElementById("deal-company");
      if (dealCompany) {
        dealCompany.innerText = window.SELECTED_DEAL.COMPANY_ID
          ? "ID " + window.SELECTED_DEAL.COMPANY_ID
          : "—";
      }

      function startCompanyContactAndFinish() {
        let pending = 0;

        if (window.SELECTED_DEAL.COMPANY_ID) {
          pending++;
          window.SELECTED_DEAL_ID = Number(dealId);
          window.SELECTED_COMPANY_ID = Number(window.SELECTED_DEAL.COMPANY_ID);

          fetchCompanyDataFull(
            window.SELECTED_DEAL.COMPANY_ID,
            window.SELECTED_DEAL.CONTACT_ID,
            function (companyData, contactData) {
              if (companyData) window.COMPANY_DATA = companyData;
              if (contactData) window.CONTACT_DATA = contactData;
              if (--pending <= 0) afterDealEntitiesLoaded();
            }
          );
        }

        if (window.SELECTED_DEAL.CONTACT_ID && !window.SELECTED_DEAL.COMPANY_ID) {
          pending++;
          BX24.callMethod("crm.contact.get", {
            id: window.SELECTED_DEAL.CONTACT_ID,
            select: ["ID", "NAME", "LAST_NAME", "SECOND_NAME", "PHONE", "EMAIL", "POST"]
          }, function (ctRes) {
            if (!ctRes.error()) window.CONTACT_DATA = ctRes.data();
            if (--pending <= 0) afterDealEntitiesLoaded();
          });
        }

        if (pending === 0) {
          afterDealEntitiesLoaded();
        }

        if (typeof window.loadProducts === "function") {
          window.loadProducts(true);
        } else if (typeof loadProducts === "function") {
          loadProducts(true);
        }
      }

      startCompanyContactAndFinish();
    }
  );
}

/**
 * Função chamada quando o usuário entra no Step Cliente
 * Usa APENAS dados do Bitrix (não consulta API externa)
 */
function onEnterStepCliente() {

  // Validar se temos os IDs necessários
  const dealId = window.SELECTED_DEAL_ID;
  const companyId = window.SELECTED_COMPANY_ID;

  if (!dealId || !companyId) {
    return;
  }


  // Usar APENAS dados do Bitrix - não consultar API externa
  atualizarStepClienteComDadosBitrix();
}


/**
 * Busca dados completos da empresa: company.get + requisite.list + address.list + company.contact.items.get + contact.get
 * Popula: companyName (razão), companyDocument (CNPJ), companyAddress, companyContact
 *
 * @param {number} companyId - ID da empresa (COMPANY_ID do deal)
 * @param {number} preferredContactId - ID do contato preferido (CONTACT_ID do deal, opcional)
 * @param {function} callback - Callback(companyData, contactData) quando concluído
 */
function fetchCompanyDataFull(companyId, preferredContactId, callback) {
  if (!companyId) {
    if (callback) callback(null, null);
    return;
  }

  const CF = window.COMPANY_CUSTOM_FIELDS || {};

  // 1) crm.company.get — sem `select`: no Bitrix, lista restrita costuma omitir UFs; sem select vêm todos os campos + personalizados.
  BX24.callMethod("crm.company.get", {
    id: Number(companyId),
  }, function (cRes) {
    if (cRes.error()) {
      if (callback) callback(null, null);
      return;
    }
    const company = cRes.data();
    const result = { ...company };

    // 2) crm.requisite.list (ENTITY_TYPE_ID=4, ENTITY_ID=companyId) - CNPJ e razão social
    BX24.callMethod("crm.requisite.list", {
      filter: { ENTITY_TYPE_ID: 4, ENTITY_ID: companyId },
      select: ["ID", "RQ_VAT_ID", "RQ_COMPANY_NAME"]
    }, function (rqRes) {
      const requisites = !rqRes.error() ? (rqRes.data() || []) : [];
      const req = requisites[0];
      if (req) {
        const cnpjRaw = req.RQ_VAT_ID;
        if (cnpjRaw) {
          const cnpjClean = String(cnpjRaw).replace(/\D/g, "");
          if (cnpjClean.length === 14 && CF.CNPJ) {
            result[CF.CNPJ] = cnpjClean;
          }
        }
        if (req.RQ_COMPANY_NAME) {
          result.TITLE = result.TITLE || req.RQ_COMPANY_NAME;
        }
      }

      // 3) crm.address.list - endereço (ENTITY_TYPE_ID=4 = Company, ENTITY_ID=companyId)
      BX24.callMethod("crm.address.list", {
        filter: { ENTITY_TYPE_ID: 4, ENTITY_ID: companyId },
        select: ["ADDRESS_1", "ADDRESS_2", "CITY", "REGION", "POSTAL_CODE", "PROVINCE", "COUNTRY"]
      }, function (addrRes) {
        const addresses = !addrRes.error() ? (addrRes.data() || []) : [];
        const addr = addresses[0];
        if (addr) {
          const parts = [addr.ADDRESS_1, addr.ADDRESS_2, addr.CITY, addr.REGION].filter(Boolean);
          result.ADDRESS = addr.ADDRESS_1 || result.ADDRESS;
          result.ADDRESS_CITY = addr.CITY || result.ADDRESS_CITY;
          result.ADDRESS_REGION = addr.REGION || result.ADDRESS_REGION;
          result.ADDRESS_POSTAL_CODE = addr.POSTAL_CODE || result.ADDRESS_POSTAL_CODE;
          result.ADDRESS_PROVINCE = addr.PROVINCE || result.ADDRESS_PROVINCE;
          result.CompanyAddressFull = parts.join(" - ");
        } else {
          const fallback = [result.ADDRESS, result.ADDRESS_CITY, result.ADDRESS_REGION].filter(Boolean);
          result.CompanyAddressFull = fallback.join(" - ") || "";
        }

        // 4) crm.company.contact.items.get + crm.contact.get
        BX24.callMethod("crm.company.contact.items.get", { id: Number(companyId) }, function (itemsRes) {
          let contactIds = [];
          if (!itemsRes.error()) {
            const data = itemsRes.data();
            const items = data?.result || [];
            contactIds = items.map(function (it) { return it.CONTACT_ID; }).filter(Boolean);
          }
          if (preferredContactId && contactIds.indexOf(Number(preferredContactId)) >= 0) {
            contactIds = [Number(preferredContactId)].concat(contactIds.filter(function (id) { return id !== Number(preferredContactId); }));
          }
          const contactIdToFetch = contactIds[0];

          if (!contactIdToFetch) {
            window.COMPANY_DATA = result;
            if (typeof window.prefillClientOptionsFromCompany === "function") {
              window.prefillClientOptionsFromCompany(result);
            }
            if (callback) callback(result, null);
            return;
          }

          BX24.callMethod("crm.contact.get", {
            id: contactIdToFetch,
            select: ["ID", "NAME", "LAST_NAME", "SECOND_NAME", "PHONE", "EMAIL", "POST"]
          }, function (ctRes) {
            const contact = !ctRes.error() ? ctRes.data() : null;
            const contactName = contact ? [contact.NAME, contact.LAST_NAME].filter(Boolean).join(" ").trim() : "";
            result.CompanyContactName = contactName;

            window.COMPANY_DATA = result;
            if (contact) window.CONTACT_DATA = contact;
            if (typeof window.prefillClientOptionsFromCompany === "function") {
              window.prefillClientOptionsFromCompany(result);
            }
            if (callback) callback(result, contact);
          });
        });
      });
    });
  });
}

/**
 * Busca CNPJ da empresa via Requisites (RQ_VAT_ID)
 * @deprecated Use fetchCompanyDataFull para fluxo completo
 */
function fetchCompanyCNPJFromRequisite(companyId, dealId, callback) {
  if (!companyId) {
    if (callback) callback(null);
    return;
  }
  BX24.callMethod("crm.requisite.list", {
    filter: { ENTITY_TYPE_ID: 4, ENTITY_ID: companyId },
    select: ["ID", "RQ_VAT_ID", "RQ_COMPANY_NAME"]
  }, function (res) {
    if (res.error()) {
      if (callback) callback(null);
      return;
    }
    const requisites = res.data() || [];
    for (let i = 0; i < requisites.length; i++) {
      const vatId = requisites[i].RQ_VAT_ID;
      if (vatId) {
        const cnpjClean = String(vatId).replace(/\D/g, "");
        if (cnpjClean.length === 14) {
          if (window.COMPANY_DATA && window.COMPANY_CUSTOM_FIELDS?.CNPJ) {
            window.COMPANY_DATA[window.COMPANY_CUSTOM_FIELDS.CNPJ] = cnpjClean;
          }
          if (callback) callback(cnpjClean);
          return;
        }
      }
    }
    if (callback) callback(null);
  });
}

/**
 * Extrai IE do payload do Hub (json completo ou json.result)
 * Regras:
 * 1) prioridade: inscricoes_estaduais.ie_uf_origem
 * 2) senão: alguma outras_ies com ativado === '1'
 * 3) senão: vazio (isento)
 */
/**
 * DESABILITADA: Esta função não deve mais ser usada.
 * Agora usamos APENAS dados do Bitrix através de atualizarStepClienteComDadosBitrix()
 * 
 * @deprecated Use atualizarStepClienteComDadosBitrix() em vez desta função
 * @param {string} cnpj - CNPJ normalizado (14 dígitos)
 * @param {number} dealId - ID do negócio (para cache)
 */
function atualizarStepClienteComAPIHub(cnpj, dealId) {
  
  // Não fazer nenhuma chamada à API - usar apenas dados do Bitrix
  atualizarStepClienteComDadosBitrix();
  return;
}

/**
 * Atualiza Step Cliente com dados do Bitrix (fallback)
 */
function atualizarStepClienteComDadosBitrix() {
  if (window.COMPANY_DATA && typeof window.preencherCadastroEmpresaFromBitrix === "function") {
    window.preencherCadastroEmpresaFromBitrix(window.COMPANY_DATA);
  } else if (window.COMPANY_DATA && typeof preencherCadastroEmpresaFromBitrix === "function") {
    preencherCadastroEmpresaFromBitrix(window.COMPANY_DATA);
  }

  // Mesmo no fallback, tenta atualizar os campos de exibição do Step Cliente
  atualizarStepClienteExibicao();
}

/**
 * Atualiza campos de exibição do Step Cliente (cli-*)
 * Fonte única: window.COMPANY_DATA + window.CONTACT_DATA (step1-deal-client.js)
 */
function atualizarStepClienteExibicao() {
  if (
    typeof window.preencherResumoClienteFromEntities === "function" &&
    window.COMPANY_DATA
  ) {
    window.preencherResumoClienteFromEntities(
      window.COMPANY_DATA,
      window.CONTACT_DATA
    );
  } else {
  }
}

/**
 * Preenche formulário de cadastro (campos cad-*) com retry para aguardar DOM aparecer
 * @param {object} data - Dados (Hub) para preencher campos de cadastro
 */
function preencherFormularioCadastroComRetry(data) {
  if (!data) return;

  let tentativas = 0;
  const maxTentativas = 10;
  const intervalo = 150; // ms

  function tentarPreencher() {
    tentativas++;

    const primeiroCampo =
      document.getElementById("cad-cnpj") || document.getElementById("cad-razao");

    if (primeiroCampo) {
      preencherFormularioCadastroSeDisponivel(data);
      return;
    }


    if (tentativas < maxTentativas) {
      setTimeout(tentarPreencher, intervalo);
    } else {
      const stepCliente = document.getElementById("step-2");
      if (stepCliente) {
        const todosIds = Array.from(stepCliente.querySelectorAll("[id]")).map(
          (el) => el.id
        );
      }
    }
  }

  tentarPreencher();
}

/**
 * Preenche formulário de cadastro (campos cad-*) se os campos estiverem disponíveis no DOM
 * @param {object} data - Dados (Hub) para preencher campos de cadastro
 */
function preencherFormularioCadastroSeDisponivel(data) {
  if (!data) return;

  // Formatar CNPJ para exibição
  let cnpjFormatado = data.cnpj || "";
  if (cnpjFormatado && cnpjFormatado.length === 14 && /^\d+$/.test(cnpjFormatado)) {
    cnpjFormatado = cnpjFormatado.replace(
      /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
      "$1.$2.$3/$4-$5"
    );
  }

  // IE e CNPJ devem vir da COMPANY_DATA (fonte única), não de data.ie ou data.cnpj da API
  let ieFromCompany = "";
  if (window.COMPANY_CUSTOM_FIELDS?.IE && window.COMPANY_DATA) {
    const ieField = window.COMPANY_DATA[window.COMPANY_CUSTOM_FIELDS.IE];
    if (ieField) {
      if (typeof ieField === 'string' || typeof ieField === 'number') {
        ieFromCompany = String(ieField).trim();
      } else if (typeof ieField === 'object') {
        if ('VALUE' in ieField) {
          ieFromCompany = String(ieField.VALUE || '').trim();
        } else if ('value' in ieField) {
          ieFromCompany = String(ieField.value || '').trim();
        } else if (Array.isArray(ieField) && ieField.length > 0) {
          const first = ieField[0];
          if (typeof first === 'string' || typeof first === 'number') {
            ieFromCompany = String(first).trim();
          } else if (typeof first === 'object' && ('VALUE' in first || 'value' in first)) {
            ieFromCompany = String(first.VALUE || first.value || '').trim();
          }
        }
      }
    }
  }

  // CNPJ do Bitrix
  let cnpjFromCompany = "";
  if (window.COMPANY_CUSTOM_FIELDS?.CNPJ && window.COMPANY_DATA) {
    const cnpjField = window.COMPANY_DATA[window.COMPANY_CUSTOM_FIELDS.CNPJ];
    if (cnpjField) {
      if (typeof cnpjField === 'string' || typeof cnpjField === 'number') {
        cnpjFromCompany = String(cnpjField).replace(/\D/g, '');
      } else if (typeof cnpjField === 'object') {
        if ('VALUE' in cnpjField) {
          cnpjFromCompany = String(cnpjField.VALUE || '').replace(/\D/g, '');
        } else if ('value' in cnpjField) {
          cnpjFromCompany = String(cnpjField.value || '').replace(/\D/g, '');
        } else if (Array.isArray(cnpjField) && cnpjField.length > 0) {
          const first = cnpjField[0];
          if (typeof first === 'string' || typeof first === 'number') {
            cnpjFromCompany = String(first).replace(/\D/g, '');
          } else if (typeof first === 'object' && ('VALUE' in first || 'value' in first)) {
            cnpjFromCompany = String(first.VALUE || first.value || '').replace(/\D/g, '');
          }
        }
      }
    }
  }

  if (window.DEBUG_CLIENTE_IE_LOGS !== false) {
    try {
      console.info('[CLIENTE_IE] parâmetros da empresa (Bitrix → cadastro)', {
        dealCompanyId: window.COMPANY_DATA && window.COMPANY_DATA.ID,
        campoIE: window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.IE,
        valorBrutoCampo:
          window.COMPANY_DATA && window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.IE
            ? window.COMPANY_DATA[window.COMPANY_CUSTOM_FIELDS.IE]
            : undefined,
        ieResolvidoParaFormulario: ieFromCompany || '(vazio)',
      });
    } catch (e) {}
  }

  // Substituir IE e CNPJ no data antes de passar para a função
  const dataComBitrix = { ...data };
  if (ieFromCompany) {
    dataComBitrix.ie = ieFromCompany;
  } else {
    dataComBitrix.ie = '';
  }
  if (cnpjFromCompany && cnpjFromCompany.length === 14) {
    dataComBitrix.cnpj = cnpjFromCompany;
    // Atualizar também o cnpjFormatado
    cnpjFormatado = cnpjFromCompany.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }

  // Se você tiver função pronta, usa ela (passa data com IE e CNPJ do Bitrix)
  if (typeof window.preencherCadastroEmpresaFromGov === "function") {
    window.preencherCadastroEmpresaFromGov(dataComBitrix);
    return;
  } else if (typeof preencherCadastroEmpresaFromGov === "function") {
    preencherCadastroEmpresaFromGov(dataComBitrix);
    return;
  }

  // Fallback: preencher campos manualmente
  const campos = {
    "cad-cnpj": cnpjFormatado || "",
    "cad-razao": data.razao_social || data.nome || "",
    "cad-fantasia": data.nome_fantasia || data.fantasia || "",
    "cad-cep": data.cep || "",
    "cad-logradouro": data.logradouro || "",
    "cad-numero": data.numero || "",
    "cad-bairro": data.bairro || "",
    "cad-cidade": data.municipio || data.cidade || "",
    "cad-uf": (data.uf || "").toUpperCase(),
    "cad-ie": ieFromCompany || "",
  };

  let atualizados = 0;
  for (const [id, valor] of Object.entries(campos)) {
    const el = document.getElementById(id);
    if (el) {
      el.value = valor;
      atualizados++;
    }
  }

  if (atualizados > 0) {

    // Atualizar visibilidade IE se a função existir
    if (typeof atualizarVisibilidadeIE === "function") {
      atualizarVisibilidadeIE();
    } else if (typeof window.atualizarVisibilidadeIE === "function") {
      window.atualizarVisibilidadeIE();
    }

    // Atualizar status se existir
    const statusEl = document.getElementById("cadastro-status");
    if (statusEl) {
      statusEl.style.color = "#1e9407ff";
      statusEl.innerText = "Dados atualizados automaticamente via API";
    }
  }
}

// Expor funções globalmente para uso no wizard.js
window.preencherFormularioCadastroSeDisponivel = preencherFormularioCadastroSeDisponivel;
window.onEnterStepCliente = onEnterStepCliente;

/**
 * (Opcional) Mantida apenas por compatibilidade.
 * Agora a IE vem do Hub quando entra no Step Cliente.
 */
function verificarIEAutomaticamente() {
  // DESATIVADO: IE agora vem exclusivamente do Hub (onEnterStepCliente)
  return;
}

function afterDealEntitiesLoaded() {
  // Garante que CLIENT_OPTIONS existe
  if (!window.CLIENT_OPTIONS || typeof window.CLIENT_OPTIONS !== "object") {
    window.CLIENT_OPTIONS = {
      faturamentoUF: "SP",
      isentoICMS: false,
      hasProducts: true,
      hasServices: true,
    };
  }

  // Objetivo, forma de pagamento e prazo de entrega
  if (window.SELECTED_DEAL) {
    const d = window.SELECTED_DEAL;

    // Objetivo (campo texto no negócio — pode vir string, número ou objeto Bitrix)
    const rawObjetivo = d.UF_CRM_1772730777;
    if (rawObjetivo !== undefined && rawObjetivo !== null && rawObjetivo !== '') {
      var objTxt = '';
      if (typeof rawObjetivo === 'object' && !Array.isArray(rawObjetivo)) {
        var ov = rawObjetivo.VALUE ?? rawObjetivo.value ?? rawObjetivo.TEXT ?? rawObjetivo.text;
        if (ov !== undefined && ov !== null && ov !== '') objTxt = String(ov).trim();
      } else {
        objTxt = String(rawObjetivo).trim();
      }
      if (objTxt) window.CLIENT_OPTIONS.proposalObjective = objTxt;
    }

    // Prazo de entrega — UF_CRM_1775846443 (valor direto, em dias)
    const rawPrazo = d.UF_CRM_1775846443;
    if (rawPrazo !== undefined && rawPrazo !== null && rawPrazo !== '') {
      const prazoVal = typeof rawPrazo === 'object' && (rawPrazo.VALUE || rawPrazo.value)
        ? (rawPrazo.VALUE || rawPrazo.value)
        : rawPrazo;
      const prazoNum = Number(prazoVal);
      if (!isNaN(prazoNum)) {
        window.CLIENT_OPTIONS.proposalPrazoEntrega = prazoNum;
      } else {
        // Se não for número, guarda como texto mesmo
        window.CLIENT_OPTIONS.proposalPrazoEntrega = String(prazoVal).trim();
      }
    }

    // Forma de pagamento — UF_CRM_1775846262 (campo lista: resolver ID → label)
    const rawPagamentoId = d.UF_CRM_1775846262;
    if (rawPagamentoId !== undefined && rawPagamentoId !== null && rawPagamentoId !== '') {
      const pagamentoId = typeof rawPagamentoId === 'object'
        ? (rawPagamentoId.ID || rawPagamentoId.id || rawPagamentoId.VALUE || rawPagamentoId.value || rawPagamentoId)
        : rawPagamentoId;

      if (typeof window.traduzirEnumParaTexto === 'function') {
        // Resolve o label da lista de forma assíncrona (antes do usuário chegar à tela de revisão)
        window.traduzirEnumParaTexto(pagamentoId, 'UF_CRM_1775846262', function (label) {
          window.CLIENT_OPTIONS.proposalPagamento = label || String(pagamentoId);
        });
      } else {
        // Fallback: usa o ID direto (traduzirEnumParaTexto ainda não foi carregado)
        window.CLIENT_OPTIONS.proposalPagamento = String(pagamentoId);
      }
    }

    // Fornecedor / distribuidor (lista no negócio) — UF_CRM_1770230711 ou legado UF_CRM_1769020771
    const useFornecedorNovo =
      d.UF_CRM_1770230711 !== undefined && d.UF_CRM_1770230711 !== null;
    const fornecedorField = useFornecedorNovo ? d.UF_CRM_1770230711 : d.UF_CRM_1769020771;
    const fornecedorFieldCode = useFornecedorNovo ? "UF_CRM_1770230711" : "UF_CRM_1769020771";
    if (fornecedorField !== undefined && fornecedorField !== null && fornecedorField !== "") {
      const enumIds = [];
      if (typeof fornecedorField === "string" || typeof fornecedorField === "number") {
        enumIds.push(fornecedorField);
      } else if (Array.isArray(fornecedorField)) {
        fornecedorField.forEach(function (item) {
          if (typeof item === "string" || typeof item === "number") {
            enumIds.push(item);
          } else if (item && typeof item === "object") {
            const idVal = item.ID || item.id || item.VALUE || item.value;
            if (idVal !== undefined && idVal !== null) enumIds.push(idVal);
          }
        });
      } else if (fornecedorField && typeof fornecedorField === "object") {
        const idVal =
          fornecedorField.ID ||
          fornecedorField.id ||
          fornecedorField.VALUE ||
          fornecedorField.value;
        if (idVal !== undefined && idVal !== null) enumIds.push(idVal);
      }
      if (enumIds.length && typeof window.traduzirEnumParaTexto === "function") {
        const textos = [];
        let remaining = enumIds.length;
        enumIds.forEach(function (enumId, idx) {
          window.traduzirEnumParaTexto(enumId, fornecedorFieldCode, function (txt) {
            textos[idx] = txt;
            remaining -= 1;
            if (remaining <= 0) {
              window.CLIENT_OPTIONS.proposalSupplierLabel = textos.filter(Boolean).join(" / ");
            }
          });
        });
      } else if (enumIds.length) {
        window.CLIENT_OPTIONS.proposalSupplierLabel = enumIds.map(String).join(" / ");
      }
    }
  }

  // Atualiza dados do cliente a partir da empresa
  if (typeof window.prefillClientOptionsFromCompany === "function" && window.COMPANY_DATA) {
    window.prefillClientOptionsFromCompany(window.COMPANY_DATA);
  }

  // Local de faturamento (lista no negócio): sobrescreve faturamentoUF p/ regra CNPJ Barueri x ES
  if (typeof window.applyLocalFaturamentoUfFromDeal === "function" && window.SELECTED_DEAL) {
    window.applyLocalFaturamentoUfFromDeal(window.SELECTED_DEAL);
  }

  // Atualiza resumo do cliente no step 2
  if (typeof window.preencherResumoClienteFromEntities === "function") {
    window.preencherResumoClienteFromEntities(window.COMPANY_DATA, window.CONTACT_DATA);
  }

  // IE: cadastro da empresa tem prioridade; o UF no negócio só complementa se a empresa não tiver IE (evita conflito enum/ID x texto).
  var ieUf = (window.DEAL_CLIENT_IE_UF && String(window.DEAL_CLIENT_IE_UF).trim()) || "";
  if (window.SELECTED_DEAL && ieUf) {
    var rawIeDeal = window.SELECTED_DEAL[ieUf];
    resolveClienteIEFromDealUF(rawIeDeal, function (ieResolved) {
      var ieFromDeal = ieResolved != null ? String(ieResolved).trim() : "";
      var ieFromCompany = "";
      if (window.COMPANY_DATA && typeof window.getIE === "function") {
        ieFromCompany = String(window.getIE(window.COMPANY_DATA) || "").trim();
      }
      var merged = ieFromCompany || ieFromDeal;
      if (merged) {
        window.CLIENT_OPTIONS.IE = merged;
        window.CLIENT_OPTIONS.ie = merged;
      }
      var co = window.COMPANY_DATA;
      var ct = window.CONTACT_DATA;
      if (typeof window.preencherResumoClienteFromEntities === "function") {
        setTimeout(function () {
          window.preencherResumoClienteFromEntities(co, ct);
        }, 0);
      }
    });
  }

  // Preenche formulário de cadastro (se existir) com Bitrix (antes do Hub)
  if (window.COMPANY_DATA && typeof window.preencherCadastroEmpresaFromBitrix === "function") {
    window.preencherCadastroEmpresaFromBitrix(window.COMPANY_DATA);
  }

  // Emite evento de mudança
  if (typeof window.emitAppChange === "function") {
    window.emitAppChange("deal");
  } else {
    document.dispatchEvent(new CustomEvent("app:changed", { detail: { source: "deal" } }));
  }

  if (typeof window.buscarFornecedorDoDeal === "function") {
    window.buscarFornecedorDoDeal();
  }

  if (window.CURRENT_STEP === 6) {
    if (typeof window.renderStep6Proposta === "function") {
      window.renderStep6Proposta();
    } else if (typeof window.renderStep5FinalReview === "function") {
      window.renderStep5FinalReview();
    }
  }
}

/**
 * Função de debug para listar TODAS as etapas (stages) disponíveis no Bitrix24
 * Use no console: window.listarTodasEtapas()
 */
window.listarTodasEtapas = function () {
  BX24.callMethod(
    "crm.status.list",
    { filter: { ENTITY_ID: "DEAL_STAGE" } },
    function (res) {
      if (res.error()) return;
      void (res.data() || []);
      BX24.callMethod("crm.dealcategory.list", {}, function (catRes) {
        if (catRes.error()) return;
        void (catRes.data() || []);
        BX24.callMethod(
          "crm.deal.list",
          { select: ["STAGE_ID"], order: { ID: "DESC" } },
          function (dealRes) {
            void dealRes;
          }
        );
      });
    }
  );
};

/**
 * Exibe lista de versões disponíveis na sidebar
 */
function showVersionsList() {
  const dealListEl = document.getElementById("deal-list");
  if (!dealListEl) return;

  dealListEl.innerHTML = '<p style="padding:12px;color:#666;">Carregando versões...</p>';

  if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
    loadAllVersionsForList();
    return;
  }

  // Garantir que os campos da lista de versionamento estejam carregados
  if (typeof loadVersionListFields === 'function' && !window.VERSION_LIST_FIELD_CODES) {
    loadVersionListFields(function() {
      loadAllVersionsForList();
    });
  } else {
    loadAllVersionsForList();
  }
}

/**
 * Carrega todas as versões e exibe na lista
 */
function loadAllVersionsForList() {
  const dealListEl = document.getElementById("deal-list");
  if (!dealListEl) return;

  if (typeof window.versionStorageIsDatabase === "function" && window.versionStorageIsDatabase()) {
    if (typeof window.versionApiFetchAllVersions !== "function") {
      dealListEl.innerHTML =
        '<p style="padding:12px;color:#c62828;">Erro: versionApi.js não carregado ou VERSION_API_BASE não configurado.</p>';
      return;
    }
    window.versionApiFetchAllVersions(2000).then(function (rows) {
      if (!Array.isArray(rows) || rows.length === 0) {
        dealListEl.innerHTML =
          '<div style="padding:16px;text-align:center;">' +
          '<p style="color:#666;margin-bottom:12px;">Nenhuma versão no banco.</p>' +
          '</div>';
        const emptyWrap = dealListEl.querySelector("div");
        if (emptyWrap) {
          const backBtn = document.createElement("button");
          backBtn.textContent = "← Voltar para negócios";
          backBtn.style.cssText =
            "padding:8px 16px;background:#1565d8;color:white;border:none;border-radius:6px;cursor:pointer;";
          backBtn.addEventListener("click", function () {
            if (typeof window.loadDeals === "function") window.loadDeals("");
            else if (typeof loadDeals === "function") loadDeals("");
          });
          emptyWrap.appendChild(backBtn);
        }
        return;
      }

      let html =
        '<div style="padding:8px;background:#f0f7ff;border-bottom:2px solid #1565d8;margin-bottom:8px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-weight:600;color:#1565d8;">&#128203; Versões (banco de dados)</span>' +
        '<button id="btn-back-to-deals" style="padding:4px 12px;background:#fff;color:#1565d8;border:1px solid #1565d8;border-radius:4px;cursor:pointer;font-size:12px;">&larr; Voltar</button>' +
        "</div>" +
        "</div>";

      rows.forEach(function (row) {
        const dealId = row.dealId != null ? String(row.dealId) : "";
        const quoteId = row.quoteId != null ? String(row.quoteId) : "";
        const versao = row.version != null ? String(row.version) : "";
        const alteracao = row.alteracao != null ? String(row.alteracao) : "";
        const alteracaoCurta = alteracao.length > 50 ? alteracao.substring(0, 50) + "..." : alteracao;

        html +=
          '<div class="deal-item version-list-item" data-quote-id="' +
          quoteId +
          '" data-deal-id="' +
          dealId +
          '" style="cursor:pointer;border-left:3px solid #4caf50;">' +
          '<div class="deal-title" style="display:flex;align-items:center;gap:8px;">' +
          '<span style="font-size:16px;">&#128196;</span>' +
          '<div style="flex:1;">' +
          '<div style="font-weight:600;">Versão ' +
          versao +
          " - Negócio #" +
          dealId +
          "</div>" +
          '<div style="font-size:11px;color:#666;margin-top:2px;">' +
          (alteracaoCurta || "Sem descrição") +
          "</div>" +
          "</div>" +
          "</div>" +
          '<div class="deal-meta" style="font-size:11px;color:#999;">Proposta ID: ' +
          (quoteId || "N/A") +
          "</div>" +
          "</div>";
      });

      dealListEl.innerHTML = html;

      const backBtn = document.getElementById("btn-back-to-deals");
      if (backBtn) {
        backBtn.addEventListener("click", function () {
          if (typeof window.loadDeals === "function") window.loadDeals("");
          else if (typeof loadDeals === "function") loadDeals("");
        });
      }

      dealListEl.querySelectorAll(".version-list-item").forEach(function (el) {
        el.addEventListener("click", function () {
          const quoteId = this.getAttribute("data-quote-id");
          const dealId = this.getAttribute("data-deal-id");
          if (quoteId && dealId) {
            dealListEl.querySelectorAll(".deal-item").forEach(function (e) {
              e.classList.remove("active");
            });
            this.classList.add("active");
            loadVersionData(Number(dealId), Number(quoteId));
          } else {
            alert("Versão sem dados completos. Deal ID: " + dealId + ", Quote ID: " + quoteId);
          }
        });
      });
    }).catch(function (err) {
      dealListEl.innerHTML =
        '<p style="padding:12px;color:#c62828;">Erro ao carregar versões do banco: ' +
        (err && err.message ? err.message : String(err)) +
        "</p>";
    });
    return;
  }

  const versionListId = window.VERSION_LIST_ID || VERSION_LIST_ID || 59;
  const F = window.VERSION_LIST_FIELD_CODES || window.LIST_FIELD_CODES || {};
  const DEAL_ID_FIELD = F["DEAL_ID"];
  const QUOTE_ID_FIELD = F["QUOTE"] || F["QUOTE_ID"];
  const VERSAO_FIELD = F["VERSAO"];
  const ALTERACAO_FIELD = F["ALTERACAO"];

  if (!DEAL_ID_FIELD) {
    dealListEl.innerHTML = '<p style="padding:12px;color:#c62828;">Erro: Campos da lista de versionamento não encontrados.</p>';
    return;
  }

  // Buscar todas as versões (sem filtro de deal)
  BX24.callMethod(
    "lists.element.get",
    {
      IBLOCK_TYPE_ID: "lists",
      IBLOCK_ID: versionListId,
      order: { ID: "DESC" }, // Mais recentes primeiro
    },
    function (res) {
      if (res.error()) {
        dealListEl.innerHTML = '<p style="padding:12px;color:#c62828;">Erro ao carregar versões: ' + res.error() + '</p>';
        return;
      }

      const data = res.data();
      const elements = Array.isArray(data) ? data : data?.elements || [];

      if (elements.length === 0) {
        const backBtn = document.createElement('button');
        backBtn.textContent = '< Voltar para negócios';
        backBtn.style.cssText = 'padding:8px 16px;background:#1565d8;color:white;border:none;border-radius:6px;cursor:pointer;';
        backBtn.addEventListener('click', function() {
          if (typeof window.loadDeals === 'function') {
            window.loadDeals('');
          } else if (typeof loadDeals === 'function') {
            loadDeals('');
          }
        });
        
        dealListEl.innerHTML = 
          '<div style="padding:16px;text-align:center;">' +
          '<p style="color:#666;margin-bottom:12px;">Nenhuma versão encontrada.</p>' +
          '</div>';
        dealListEl.querySelector('div').appendChild(backBtn);
        return;
      }

      // Processar elementos para exibir
      let html = 
        '<div style="padding:8px;background:#f0f7ff;border-bottom:2px solid #1565d8;margin-bottom:8px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-weight:600;color:#1565d8;">&#128203; Versões de Propostas</span>' +
        '<button id="btn-back-to-deals" style="padding:4px 12px;background:#fff;color:#1565d8;border:1px solid #1565d8;border-radius:4px;cursor:pointer;font-size:12px;">&larr; Voltar</button>' +
        '</div>' +
        '</div>';

      elements.forEach(function (elem) {
        const dealId = extractVersionValue(elem[DEAL_ID_FIELD] || elem.DEAL_ID || '');
        const quoteId = extractVersionValue(elem[QUOTE_ID_FIELD] || elem.QUOTE_ID || elem.QUOTE || '');
        const versao = extractVersionValue(elem[VERSAO_FIELD] || elem.VERSAO || '');
        const alteracao = extractVersionValue(elem[ALTERACAO_FIELD] || elem.ALTERACAO || '');
        
        // Limitar tamanho da alteração para exibição
        const alteracaoCurta = alteracao.length > 50 ? alteracao.substring(0, 50) + '...' : alteracao;

        html +=
          '<div class="deal-item version-list-item" data-quote-id="' + quoteId + '" data-deal-id="' + dealId + '" style="cursor:pointer;border-left:3px solid #4caf50;">' +
          '<div class="deal-title" style="display:flex;align-items:center;gap:8px;">' +
          '<span style="font-size:16px;">&#128196;</span>' +
          '<div style="flex:1;">' +
          '<div style="font-weight:600;">Versão ' + versao + ' - Negócio #' + dealId + '</div>' +
          '<div style="font-size:11px;color:#666;margin-top:2px;">' + (alteracaoCurta || 'Sem descrição') + '</div>' +
          '</div>' +
          '</div>' +
          '<div class="deal-meta" style="font-size:11px;color:#999;">Proposta ID: ' + (quoteId || 'N/A') + '</div>' +
          '</div>';
      });

      dealListEl.innerHTML = html;

      // Adicionar event listener para o botão Voltar
      const backBtn = document.getElementById('btn-back-to-deals');
      if (backBtn) {
        backBtn.addEventListener('click', function() {
          if (typeof window.loadDeals === 'function') {
            window.loadDeals('');
          } else if (typeof loadDeals === 'function') {
            loadDeals('');
          }
        });
      }

      // Adicionar event listeners para os itens de versão
      dealListEl.querySelectorAll(".version-list-item").forEach(function (el) {
        el.addEventListener("click", function () {
          const quoteId = this.getAttribute("data-quote-id");
          const dealId = this.getAttribute("data-deal-id");
          
          if (quoteId && dealId) {
            dealListEl
              .querySelectorAll(".deal-item")
              .forEach((e) => e.classList.remove("active"));
            this.classList.add("active");
            loadVersionData(Number(dealId), Number(quoteId));
          } else {
            alert("Versão sem dados completos. Deal ID: " + dealId + ", Quote ID: " + quoteId);
          }
        });
      });
    }
  );
}

/**
 * Função auxiliar para extrair valor de versão
 */
function extractVersionValue(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") {
    if (value.VALUE !== undefined) return String(value.VALUE).trim();
    if (value.value !== undefined) return String(value.value).trim();
    if (value.TEXT !== undefined) return String(value.TEXT).trim();
    if (value.text !== undefined) return String(value.text).trim();
    return "";
  }
  return String(value).trim();
}

/**
 * Carrega dados de uma versão específica usando QUOTE_ID
 */
function loadVersionData(dealId, quoteId) {
  const statusBar = document.getElementById("status-bar");
  if (statusBar) statusBar.innerText = "Carregando versão da proposta #" + quoteId + "...";

  if (typeof window.resetWizardStepperProgress === "function") {
    window.resetWizardStepperProgress();
  }

  // ✅ FIX: quando seleciona versão, também define o Deal ID global
window.DEAL_ID = String(dealId);

window.AppState = window.AppState || {};
window.AppState.DEAL_ID = String(dealId);

window.SELECTED_DEAL_ID = Number(dealId);

  var ieUfVer =
    (window.DEAL_CLIENT_IE_UF && String(window.DEAL_CLIENT_IE_UF).trim()) || "";
  var dealSelectVer = [
    "ID",
    "TITLE",
    "OPPORTUNITY",
    "CURRENCY_ID",
    "CONTACT_ID",
    "COMPANY_ID",
    "STAGE_ID",
    "CATEGORY_ID",
    "ASSIGNED_BY_ID",
    "UF_CRM_1765550733",
    "UF_CRM_1769020771",
    "UF_CRM_1770230711",
    "UF_CRM_1772730777",
    "UF_CRM_1775846262",
    "UF_CRM_1775846443",
    "UF_CRM_1776194775",
    "UF_CRM_1776833761",
  ];
  if (ieUfVer && dealSelectVer.indexOf(ieUfVer) < 0) {
    dealSelectVer.push(ieUfVer);
  }

  // Primeiro, carregar o negócio
  BX24.callMethod(
    "crm.deal.get",
    {
      id: dealId,
      select: dealSelectVer,
    },
    function (dealRes) {
      if (dealRes.error()) {
        if (statusBar) statusBar.innerText = "Erro ao carregar negócio: " + dealRes.error();
        return;
      }

      window.SELECTED_DEAL = dealRes.data();

      // Atualizar campos do negócio
      const dealTitle = document.getElementById("deal-title");
      const dealIdEl = document.getElementById("deal-id");
      const dealOpp = document.getElementById("deal-opportunity");

      if (dealTitle) dealTitle.innerText = window.SELECTED_DEAL.TITLE || "-";
      if (dealIdEl) dealIdEl.innerText = window.SELECTED_DEAL.ID || "-";
      if (dealOpp) {
        dealOpp.innerText =
          (window.SELECTED_DEAL.OPPORTUNITY || 0) +
          " " +
          (window.SELECTED_DEAL.CURRENCY_ID || "");
      }

          // Agora carregar a proposta (quote) com todos os campos customizados
      // Buscar todos os campos disponíveis da proposta para encontrar os customizados
      // Primeiro, buscar os campos disponíveis para ver quais campos customizados existem
      BX24.callMethod(
        "crm.quote.fields",
        {},
        function (fieldsRes) {
          if (!fieldsRes.error()) {
            const fields = fieldsRes.data();
            // Procurar campos que contenham PAGAMENTO, OBJETIVO, PRAZO, CNPJ
            const customFields = Object.keys(fields).filter(key => 
              key.includes('PAGAMENTO') || key.includes('OBJETIVO') || 
              key.includes('PRAZO') || key.includes('CNPJ') || key.startsWith('UF_')
            );
          }
        }
      );
      
      // Buscar a proposta sem select para retornar todos os campos disponíveis
      BX24.callMethod(
        "crm.quote.get",
        {
          id: quoteId,
        },
        function (quoteRes) {
          if (quoteRes.error()) {
            if (statusBar) statusBar.innerText = "Erro ao carregar proposta: " + quoteRes.error();
            return;
          }

          const quote = quoteRes.data();
          
          
          // Procurar campos customizados com diferentes variações de nome
          const allKeys = Object.keys(quote);
          const customFieldKeys = allKeys.filter(key => 
            key.includes('PAGAMENTO') || key.includes('OBJETIVO') || 
            key.includes('PRAZO') || key.includes('CNPJ') || 
            key.startsWith('UF_') || key.includes('FORMA')
          );
          customFieldKeys.forEach(key => {
          });
          
          
          // Preencher CLIENT_OPTIONS com os dados da proposta
          if (!window.CLIENT_OPTIONS) {
            window.CLIENT_OPTIONS = {
              faturamentoUF: "SP",
              isentoICMS: false,
              hasProducts: true,
              hasServices: true
            };
          }
          
          // Buscar dados da lista usando QUOTE_ID
          loadProposalDataFromList(quoteId, function(proposalData) {
            
            // Preencher com dados da lista (mais confiável)
            if (proposalData) {
              if (proposalData.pagamento) {
                window.CLIENT_OPTIONS.proposalPagamento = String(proposalData.pagamento).trim();
              }
              if (proposalData.objetivo) {
                window.CLIENT_OPTIONS.proposalObjective = String(proposalData.objetivo).trim();
              }
              if (proposalData.prazoEntrega !== undefined && proposalData.prazoEntrega !== null && proposalData.prazoEntrega !== '') {
                const prazo = Number(proposalData.prazoEntrega);
                if (!isNaN(prazo)) {
                  window.CLIENT_OPTIONS.proposalPrazoEntrega = prazo;
                }
              }
              if (proposalData.cnpjFaturamento) {
                window.CLIENT_OPTIONS.proposalCnpjFaturamento = String(proposalData.cnpjFaturamento).trim();
              }
              if (proposalData.cnpjEntrega) {
                window.CLIENT_OPTIONS.proposalCnpjEntrega = String(proposalData.cnpjEntrega).trim();
              }
              if (proposalData.ufFaturamento) {
                window.CLIENT_OPTIONS.faturamentoUF = String(proposalData.ufFaturamento).trim();
              }
              if (proposalData.isentoICMS !== null && proposalData.isentoICMS !== undefined) {
                window.CLIENT_OPTIONS.isentoICMS = proposalData.isentoICMS === true || proposalData.isentoICMS === 'Y';
              }
            } else {
            }
            
            // Tentar também buscar dos campos customizados da proposta (fallback)
            // Forma de pagamento
            if (!window.CLIENT_OPTIONS.proposalPagamento) {
              let pagamento = quote.UF_CRM_FORMA_PAGAMENTO || quote.ufCrmFormaPagamento;
              if (!pagamento && quote.COMMENTS) {
                pagamento = extractPagamentoFromComments(quote.COMMENTS);
              }
              if (pagamento) {
                window.CLIENT_OPTIONS.proposalPagamento = String(pagamento).trim();
              } else {
              }
            }
            
            // Objetivo da proposta
            if (!window.CLIENT_OPTIONS.proposalObjective) {
              const objetivo = quote.UF_CRM_OBJETIVO_PROPOSTA || quote.ufCrmObjetivoProposta;
              if (objetivo) {
                window.CLIENT_OPTIONS.proposalObjective = String(objetivo).trim();
              }
            }
            
            // Prazo de entrega
            if (window.CLIENT_OPTIONS.proposalPrazoEntrega === undefined || window.CLIENT_OPTIONS.proposalPrazoEntrega === null || window.CLIENT_OPTIONS.proposalPrazoEntrega === '') {
              const prazoEntrega = quote.UF_CRM_PRAZO_DE_ENTREGA || quote.ufCrmPrazoDeEntrega;
              if (prazoEntrega !== undefined && prazoEntrega !== null) {
                const prazo = Number(prazoEntrega);
                if (!isNaN(prazo)) {
                  window.CLIENT_OPTIONS.proposalPrazoEntrega = prazo;
                }
              }
            }
            
            // CNPJ de Faturamento
            if (!window.CLIENT_OPTIONS.proposalCnpjFaturamento) {
              let cnpjFaturamento = quote.UF_CRM_CNPJ_FATURAMENTO || quote.CnpjFaturamento;
              if (!cnpjFaturamento && quote.COMMENTS) {
                cnpjFaturamento = extractCnpjFromComments(quote.COMMENTS, 'faturamento');
              }
              if (cnpjFaturamento) {
                window.CLIENT_OPTIONS.proposalCnpjFaturamento = String(cnpjFaturamento).trim();
              } else {
              }
            }
            
            // CNPJ de Entrega
            if (!window.CLIENT_OPTIONS.proposalCnpjEntrega) {
              let cnpjEntrega = quote.UF_CRM_CNPJ_ENTREGA || quote.CnpjEntrega;
              if (!cnpjEntrega && quote.COMMENTS) {
                cnpjEntrega = extractCnpjFromComments(quote.COMMENTS, 'entrega');
              }
              if (cnpjEntrega) {
                window.CLIENT_OPTIONS.proposalCnpjEntrega = String(cnpjEntrega).trim();
              } else {
              }
            }
            
            
            if (typeof window.applyLocalFaturamentoUfFromDeal === "function" && window.SELECTED_DEAL) {
              window.applyLocalFaturamentoUfFromDeal(window.SELECTED_DEAL);
            }

            // Continuar com o carregamento de produtos
            continueLoadingVersionProducts(quoteId);
          });
        }
      );
    }
  );
}

/**
 * Busca dados completos da proposta na lista usando QUOTE_ID
 * Agora busca o registro especial que contém todos os dados (não os produtos)
 */
function loadProposalDataFromList(quoteId, callback) {
  const F = window.LIST_FIELD_CODES || LIST_FIELD_CODES || {};
  const DEAL_ID_FIELD_TMP = F["DEAL_ID"] || F["NEGOCIO_ID"] || F["NEGOCIO"] ||
    Object.keys(F).find(k => { const u = k.toUpperCase(); return (u === 'DEAL_ID' || u === 'NEGOCIO_ID' || u === 'NEGOCIO') && typeof F[k] === 'string'; });
  const QUOTE_FIELD = F["QUOTE"] || F["QUOTE_ID"] || F["PROPOSTA"] || F["PROPOSTA_ID"] || F["QUOTE_ID_VALUE"] ||
    Object.keys(F).find(k => { const u = k.toUpperCase(); return (u.includes('QUOTE') || u === 'PROPOSTA' || u === 'PROPOSTA_ID') && typeof F[k] === 'string' && F[k] !== DEAL_ID_FIELD_TMP; });
  const PRODUTO_FIELD = F["PRODUTO"];
  
  if (!QUOTE_FIELD) {
    if (callback) callback(null);
    return;
  }
  
  // Buscar registros da lista com este QUOTE_ID
  BX24.callMethod(
    "lists.element.get",
    {
      IBLOCK_TYPE_ID: "lists",
      IBLOCK_ID: LIST_ID,
      FILTER: {
        [QUOTE_FIELD]: Number(quoteId)
      },
      order: { ID: "DESC" },
    },
    function (res) {
      if (res.error()) {
        if (callback) callback(null);
        return;
      }
      
      const data = res.data();
      const elements = Array.isArray(data) ? data : data?.elements || [];
      
      if (elements.length === 0) {
        if (callback) callback(null);
        return;
      }
      
      // Procurar o registro que contém os dados completos
      // Estratégia: buscar registro que tenha pelo menos um campo de dados completos preenchido
      let proposalDataRecord = null;
      
      const PAGAMENTO_FIELD = F["PAGAMENTO"] || F["FORMA_PAGAMENTO"];
      const OBJETIVO_FIELD = F["OBJETIVO"] || F["OBJETIVO_PROPOSTA"];
      const PRAZO_ENTREGA_FIELD = F["PRAZO_ENTREGA"] || F["PRAZO_DE_ENTREGA"];
      const CNPJ_FATURAMENTO_FIELD = F["CNPJ_FATURAMENTO"];
      const CNPJ_ENTREGA_FIELD = F["CNPJ_ENTREGA"];
      
      
      // Primeiro, tentar encontrar registro sem PRODUTO (registro dedicado de dados completos)
      if (PRODUTO_FIELD) {
        proposalDataRecord = elements.find(el => {
          const produto = el[PRODUTO_FIELD];
          return !produto || produto === '' || produto === 0 || produto === null;
        });
      }
      
      // Se não encontrou registro sem PRODUTO, buscar registro que tenha dados completos preenchidos
      if (!proposalDataRecord) {
        proposalDataRecord = elements.find(el => {
          // Verificar se tem pelo menos um campo de dados completos preenchido
          const hasPagamento = PAGAMENTO_FIELD && el[PAGAMENTO_FIELD] && String(el[PAGAMENTO_FIELD]).trim() !== '';
          const hasObjetivo = OBJETIVO_FIELD && el[OBJETIVO_FIELD] && String(el[OBJETIVO_FIELD]).trim() !== '';
          const hasPrazo = PRAZO_ENTREGA_FIELD && el[PRAZO_ENTREGA_FIELD] && String(el[PRAZO_ENTREGA_FIELD]).trim() !== '';
          const hasCnpjFaturamento = CNPJ_FATURAMENTO_FIELD && el[CNPJ_FATURAMENTO_FIELD] && String(el[CNPJ_FATURAMENTO_FIELD]).trim() !== '';
          const hasCnpjEntrega = CNPJ_ENTREGA_FIELD && el[CNPJ_ENTREGA_FIELD] && String(el[CNPJ_ENTREGA_FIELD]).trim() !== '';
          
          return hasPagamento || hasObjetivo || hasPrazo || hasCnpjFaturamento || hasCnpjEntrega;
        });
      }
      
      // Se ainda não encontrou, usar o primeiro registro (pode ter dados misturados com produtos)
      if (!proposalDataRecord && elements.length > 0) {
        proposalDataRecord = elements[0];
      }
      
      if (!proposalDataRecord) {
        if (callback) callback(null);
        return;
      }
      
      // Listar todos os campos PROPERTY_* com seus valores
      const propertyFields = Object.keys(proposalDataRecord).filter(k => k.startsWith('PROPERTY_'));
      const propertyValues = {};
      propertyFields.forEach(prop => {
        propertyValues[prop] = proposalDataRecord[prop];
      });
      
      
      
      // Extrair dados do registro - tentar múltiplas formas
      const PAGAMENTO = F["PAGAMENTO"] || F["FORMA_PAGAMENTO"];
      const OBJETIVO = F["OBJETIVO"] || F["OBJETIVO_PROPOSTA"];
      const PRAZO_ENTREGA = F["PRAZO_ENTREGA"] || F["PRAZO_DE_ENTREGA"];
      const CNPJ_FATURAMENTO = F["CNPJ_FATURAMENTO"];
      const CNPJ_ENTREGA = F["CNPJ_ENTREGA"];
      const UF_FATURAMENTO = F["UF_FATURAMENTO"] || F["UF_FAT"];
      const ISENTO_ICMS = F["ISENTO_ICMS"] || F["ISENTO"];
      
      // Função auxiliar para buscar valor tentando múltiplos campos
      function findValue(possibleFields, record) {
        // Primeiro, tentar pelos campos mapeados
        for (const field of possibleFields) {
          if (field && record[field] !== undefined && record[field] !== null && record[field] !== '') {
            const value = extractValue(record[field]);
            if (value && value !== '' && value !== '0') {
              return value;
            }
          }
        }
        
        // Tentar buscar por nome direto se não encontrou pelo campo mapeado
        for (const fieldName of possibleFields) {
          if (record[fieldName] !== undefined && record[fieldName] !== null && record[fieldName] !== '') {
            const value = extractValue(record[fieldName]);
            if (value && value !== '' && value !== '0') {
              return value;
            }
          }
        }
        
        // Tentar buscar por PROPERTY_* se os campos não foram encontrados
        // Listar todos os campos PROPERTY_* do registro com seus valores
        const propertyFields = Object.keys(record).filter(k => k.startsWith('PROPERTY_'));
        if (propertyFields.length > 0) {
          const propertyValues = {};
          propertyFields.forEach(prop => {
            propertyValues[prop] = record[prop];
          });
        }
        
        // Se não encontrou, retornar null
        return null;
      }
      
      const proposalData = {
        pagamento: findValue([PAGAMENTO, "PAGAMENTO", "FORMA_PAGAMENTO"], proposalDataRecord),
        objetivo: findValue([OBJETIVO, "OBJETIVO", "OBJETIVO_PROPOSTA"], proposalDataRecord),
        prazoEntrega: findValue([PRAZO_ENTREGA, "PRAZO_ENTREGA", "PRAZO_DE_ENTREGA"], proposalDataRecord),
        cnpjFaturamento: findValue([CNPJ_FATURAMENTO, "CNPJ_FATURAMENTO"], proposalDataRecord),
        cnpjEntrega: findValue([CNPJ_ENTREGA, "CNPJ_ENTREGA"], proposalDataRecord),
        ufFaturamento: findValue([UF_FATURAMENTO, "UF_FATURAMENTO", "UF_FAT"], proposalDataRecord),
        isentoICMS: (() => {
          const value = findValue([ISENTO_ICMS, "ISENTO_ICMS", "ISENTO"], proposalDataRecord);
          return value === 'Y' || value === true || value === 'true';
        })()
      };
      
      
      // Mostrar valores brutos de todos os campos possíveis
      const allPossibleFields = [
        "PAGAMENTO", "FORMA_PAGAMENTO", "OBJETIVO", "OBJETIVO_PROPOSTA",
        "PRAZO_ENTREGA", "PRAZO_DE_ENTREGA", "CNPJ_FATURAMENTO", "CNPJ_ENTREGA"
      ];
      const directValues = {};
      allPossibleFields.forEach(field => {
        directValues[field] = proposalDataRecord[field];
      });
      
      
      // Mostrar todos os campos do registro com seus valores
      const allFieldsWithValues = {};
      Object.keys(proposalDataRecord).forEach(key => {
        allFieldsWithValues[key] = proposalDataRecord[key];
      });
      
      // Mostrar especificamente o campo PRAZO_ENTREGA se existir
      const prazoFields = Object.keys(proposalDataRecord).filter(k => 
        k.includes('PRAZO') || k.includes('prazo') || k.includes('Prazo') || String(proposalDataRecord[k]).includes('500')
      );
      if (prazoFields.length > 0) {
        prazoFields.forEach(field => {
        });
      } else {
      }
      
      // Converter prazo para número se for string
      if (proposalData.prazoEntrega && typeof proposalData.prazoEntrega === 'string') {
        const prazoNum = Number(proposalData.prazoEntrega);
        if (!isNaN(prazoNum)) {
          proposalData.prazoEntrega = prazoNum;
        }
      }
      
      const registroStr = JSON.stringify(proposalDataRecord, null, 2);
      
      if (callback) callback(proposalData);
    }
  );
}

/**
 * Função auxiliar para extrair valor de objeto Bitrix
 */
function extractValue(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") {
    if (value.VALUE !== undefined) return String(value.VALUE).trim();
    if (value.value !== undefined) return String(value.value).trim();
    if (value.TEXT !== undefined) return String(value.TEXT).trim();
    if (value.text !== undefined) return String(value.text).trim();
    return "";
  }
  return String(value).trim();
}

/**
 * Carrega os produtos da versão na lista principal (ALL_PRODUCTS) e renderiza
 */
function loadVersionProductsIntoList() {
  if (!window.AppState) window.AppState = {};
  if (!window.AppState.ALL_PRODUCTS) window.AppState.ALL_PRODUCTS = [];

  function mergeServicesAndRender() {
    const svcCatalog = Object.values(window.SELECTED_SERVICES_CATALOG || {});
    prodDbg('mergeServicesAndRender — ALL_PRODUCTS antes:', window.AppState.ALL_PRODUCTS || []);
    prodDbg('mergeServicesAndRender — svcCatalog.length=' + svcCatalog.length);
    if (svcCatalog.length > 0) {
      const existingIds2 = window.AppState.ALL_PRODUCTS.map(p => String(p.ID));
      const newServices = svcCatalog.filter(s => s && s.ID && !existingIds2.includes(String(s.ID)));
      if (newServices.length > 0) {
        window.AppState.ALL_PRODUCTS = window.AppState.ALL_PRODUCTS.concat(newServices);
      }
    }
    prodDbg('mergeServicesAndRender — ALL_PRODUCTS final:', window.AppState.ALL_PRODUCTS || []);
    if (typeof window.fetchFornecedorCatalogEnumIfNeeded === 'function') {
      window.fetchFornecedorCatalogEnumIfNeeded();
    }
    const list = window.AppState.ALL_PRODUCTS || [];
    if (typeof window.hydrateFornecedorLabelsFromItems === 'function') {
      window.hydrateFornecedorLabelsFromItems(list, function () {
        if (typeof renderProductList === 'function') {
          renderProductList(list);
        }
      });
    } else if (typeof renderProductList === 'function') {
      renderProductList(list);
    }
  }

  const selectedProductIds = Object.keys(window.SELECTED_PRODUCTS || {});
  prodDbg('loadVersionProductsIntoList — SELECTED_PRODUCTS keys:', selectedProductIds);
  prodDbg('loadVersionProductsIntoList — SELECTED_PRODUCTS:', window.SELECTED_PRODUCTS || {});

  if (selectedProductIds.length === 0) {
    prodDbg('loadVersionProductsIntoList — nenhum produto selecionado, vai mergeServicesAndRender');
    mergeServicesAndRender();
    return;
  }

  // Buscar produtos do Bitrix24 pelos IDs
  const productIds = selectedProductIds.map(id => Number(id)).filter(id => id > 0);
  prodDbg('loadVersionProductsIntoList — productIds numéricos:', productIds);

  if (productIds.length === 0) {
    prodDbg('loadVersionProductsIntoList — nenhum ID numérico válido');
    mergeServicesAndRender();
    return;
  }

  const F = window.PRODUCT_CUSTOM_FIELDS || {};
  const select = [
    'ID', 'NAME', 'PRICE', 'CURRENCY_ID', 'SKU', 'XML_ID', 'CODE', 'DESCRIPTION', 'DETAIL_TEXT', 'PREVIEW_TEXT',
    'PROPERTY_319', 'PROPERTY_321', 'PROPERTY_175', 'PROPERTY_323', 'PROPERTY_327',
    'PROPERTY_179', 'PROPERTY_181', 'PROPERTY_317', 'PROPERTY_243', 'PROPERTY_93'
  ];
  Object.keys(F).forEach(function (k) {
    const fk = F[k];
    if (typeof fk === 'string' && fk.length && select.indexOf(fk) === -1) {
      if (fk.indexOf('PROPERTY_') === 0 || fk.indexOf('UF_') === 0) select.push(fk);
    }
  });
  
  // Buscar produtos em lotes (máximo 50 por vez)
  const batchSize = 50;
  let currentBatch = 0;
  const allLoadedProducts = [];
  
  function loadBatch() {
    const start = currentBatch * batchSize;
    const end = Math.min(start + batchSize, productIds.length);
    const batchIds = productIds.slice(start, end);
    
    if (batchIds.length === 0) {
      prodDbg('loadBatch finalizado — allLoadedProducts.length=' + allLoadedProducts.length);
      if (allLoadedProducts.length > 0) {
        const existingIds = window.AppState.ALL_PRODUCTS.map(p => String(p.ID));
        const newProducts = allLoadedProducts.filter(p => p && p.ID != null && !existingIds.includes(String(p.ID)));
        prodDbg('newProducts para ALL_PRODUCTS:', newProducts);
        const afterEnrich = function () {
          window.AppState.ALL_PRODUCTS = window.AppState.ALL_PRODUCTS.concat(newProducts);

          if (typeof window.logProdutosRecuperados === "function" && newProducts.length > 0) {
            window.logProdutosRecuperados("loadVersionProductsIntoList (ALL_PRODUCTS)", newProducts);
          }
          mergeServicesAndRender();
        };
        if (newProducts.length > 0 && typeof window.enrichItemsWithCatalogDescriptions === "function") {
          window.enrichItemsWithCatalogDescriptions(newProducts, afterEnrich);
        } else {
          afterEnrich();
        }
        return;
      }

      mergeServicesAndRender();
      return;
    }
    
    BX24.callMethod('crm.product.list', {
      filter: { '@ID': batchIds },
      order: { NAME: 'ASC' },
      select: select
    }, function(res) {
      if (res.error()) {
        loadBatch(); // Continuar com próximo lote mesmo com erro
        return;
      }
      
      const raw = res.data();
      prodDbg('crm.product.list resposta raw:', raw || {});
      const batch = Array.isArray(raw)
        ? raw
        : (raw && (raw.result || raw.products || raw.productRows)) || [];
      prodDbg('crm.product.list batch.length=' + batch.length);
      batch.forEach(function (prod) {
        const norm = typeof window.normalizeProduct === 'function' ? window.normalizeProduct(prod) : null;
        const sel = (window.SELECTED_PRODUCTS || {})[String(prod.ID || prod.id)];
        const pid = Number(prod.ID || prod.id);
        prodDbg('crm.product.list prod id=' + pid, { sel: sel || null, normNAME: norm && norm.NAME, normDESC: norm && norm.DESCRIPTION });
        if (norm && typeof window.buildItemFromCatalog === 'function') {
          const rowStub = {
            ID: sel && sel.ID != null ? String(sel.ID) : String(pid),
            PRODUCT_ID: pid,
            QUANTITY: sel ? Number(sel.QUANTITY || 1) : 1,
            PRICE: sel ? Number(sel.SALE || sel.PRICE || 0) : (typeof window.normalizeNumber === 'function' ? window.normalizeNumber(prod.PRICE) : Number(prod.PRICE || 0)),
            CURRENCY_ID: (sel && sel.CURRENCY_ID) || prod.CURRENCY_ID || 'BRL',
            NAME: (sel && sel.NAME) || prod.NAME || '',
            /** Texto já obtido em crm.product.get ao carregar linhas da proposta (crm.product.list costuma vir sem DETAIL_TEXT). */
            DESCRIPTION: (sel && String(sel.DESCRIPTION || '').trim()) || '',
            _row: {}
          };
          const item = window.buildItemFromCatalog(rowStub, norm);
          if (sel && sel.LOADED_FROM_VERSION) item.LOADED_FROM_VERSION = true;
          prodDbg('buildItemFromCatalog resultado id=' + pid + ':', item);
          if (window.DEBUG_PRODUCT_FIELDS && typeof window.logProductFieldsDebug === "function") {
            window.logProductFieldsDebug("loadVersionProductsIntoList (proposta/negócio)", {
              pid: pid,
              listRowRawHints: window.collectProductRawKeyHints
                ? window.collectProductRawKeyHints(prod)
                : [],
              built: {
                SKU: item.SKU,
                PARTNUMBER: item.PARTNUMBER,
                NCM: item.NCM,
                ORIGIN: item.ORIGIN,
                FORNECEDOR_LABEL: item.FORNECEDOR_LABEL,
                NAME: String(item.NAME || "").slice(0, 60),
                DESCRIPTION: String(item.DESCRIPTION || "").slice(0, 60),
              },
            });
          }
          allLoadedProducts.push(item);
          return;
        }
        var p = Object.assign({}, prod);
        var unwrap = (typeof window.unwrapBxValue === 'function') ? window.unwrapBxValue : (typeof window.unwrapBitrixValue === 'function' ? window.unwrapBitrixValue : function(v){ return v && typeof v === 'object' && (v.value != null || v.VALUE != null) ? String((v.value ?? v.VALUE) || '').trim() : (v != null ? String(v) : ''); });
        var ncm = p.NCM || (F.NCM && p[F.NCM]);
        var sku = p.SKU || (F.SKU && p[F.SKU]) || p.XML_ID || p.CODE;
        var orig = p.ORIGIN || (F.ORIGIN && p[F.ORIGIN]);
        var pt = p.PARTNUMBER_TYPE || (F.PARTNUMBER_TYPE && p[F.PARTNUMBER_TYPE]);
        p.NCM = String(ncm ? unwrap(ncm) : '').trim();
        p.SKU = String(sku ? unwrap(sku) : '').trim();
        p.ORIGIN = String(orig ? unwrap(orig) : '').trim();
        p.PARTNUMBER_TYPE = String(pt ? unwrap(pt) : '').trim();
        if (F.PARTNUMBER && p[F.PARTNUMBER] && !p.PARTNUMBER) p.PARTNUMBER = String(unwrap(p[F.PARTNUMBER]) || '').trim();
        allLoadedProducts.push(p);
      });
      
      
      currentBatch++;
      loadBatch(); // Carregar próximo lote
    });
  }
  
  loadBatch();
}

/**
 * Renderiza produtos após carregar versão
 */
function renderVersionProducts() {
  
  // Emitir evento para atualizar interface
  if (typeof window.emitAppChange === "function") {
    window.emitAppChange("products");
  } else {
    document.dispatchEvent(new CustomEvent("app:changed", { detail: { source: "products" } }));
  }
  
  // Renderizar lista de serviços (filtra os SRV de ALL_PRODUCTS)
  if (typeof window.loadServices === "function") {
    window.loadServices(true);
  }

  // Renderizar produtos selecionados no Step 3
  if (typeof window.renderStep3ReviewTable === "function") {
    window.renderStep3ReviewTable();
  } else if (typeof renderStep3ReviewTable === "function") {
    renderStep3ReviewTable();
  }
  
}

/**
 * Continua o carregamento de produtos após carregar dados da proposta
 */
function continueLoadingVersionProducts(quoteId) {
  // Carregar produtos da proposta
  BX24.callMethod(
            "crm.quote.productrows.get",
            {
              id: quoteId,
            },
            function (productsRes) {
              if (productsRes.error()) {
                
              }
              if (!productsRes.error()) {
                const productRows = productsRes.data() || [];
                
                // Limpar seleções anteriores
                window.SELECTED_PRODUCTS = {};
                window.SELECTED_SERVICES_CATALOG = {};
                window.MANUAL_SERVICES = [];
                
                // Sincronizar com AppState se existir
                if (window.AppState) {
                  window.AppState.SELECTED_PRODUCTS = {};
                  window.AppState.SELECTED_SERVICES_CATALOG = {};
                  window.AppState.MANUAL_SERVICES = [];
                }
                
                // Carregar produtos da proposta
                
                if (productRows.length > 0) {
                  
                  // Para cada produto, buscar detalhes completos
                  let loadedCount = 0;
                  const totalProducts = productRows.length;
                  
                  productRows.forEach(function (row) {
                    const productId = row.PRODUCT_ID;
                    if (!productId) {
                      // Produto manual (sem ID) - adicionar como serviço manual
                      if (row.PRODUCT_NAME) {
                        const manualService = {
                          NAME: (typeof window.toPlainText === 'function' ? window.toPlainText(row.PRODUCT_NAME) : String(row.PRODUCT_NAME || '')).trim() || "",
                          QUANTITY: Number(row.QUANTITY || 1),
                          SALE: Number(row.PRICE || 0),
                          PRICE: Number(row.PRICE || 0),
                          CURRENCY_ID: row.CURRENCY_ID || "BRL",
                          ITEM_TYPE: "SRV",
                          GROUP: ""
                        };
                        window.MANUAL_SERVICES.push(manualService);
                        if (window.AppState) {
                          window.AppState.MANUAL_SERVICES = window.MANUAL_SERVICES;
                        }
                        loadedCount++;
                        if (loadedCount === totalProducts) {
                          renderVersionProducts();
                        }
                      }
                      return;
                    }
                    
                    // Buscar detalhes do produto
                    const _F1 = window.PRODUCT_CUSTOM_FIELDS || {};
                    const _sel1 = [
                      'ID', 'NAME', 'DESCRIPTION', 'DETAIL_TEXT', 'PREVIEW_TEXT', 'CODE', 'PRICE', 'CURRENCY_ID',
                      'PROPERTY_319', 'PROPERTY_321', 'PROPERTY_175', 'PROPERTY_323',
                      'PROPERTY_327', 'PROPERTY_179', 'PROPERTY_181', 'PROPERTY_317',
                      'PROPERTY_243', 'PROPERTY_93'
                    ].concat(Object.values(_F1).filter(function(v){
                      return typeof v === 'string' && v.length && (v.indexOf('PROPERTY_') === 0 || v.indexOf('UF_') === 0);
                    })).filter(function(v, i, a){ return a.indexOf(v) === i; });
                    prodDbg('crm.product.get id=' + productId + ' select=', _sel1);
                    BX24.callMethod(
                      "crm.product.get",
                      {
                        id: productId,
                        select: _sel1,
                      },
                      function (prodRes) {
                        if (prodRes.error()) {
                          prodDbg('crm.product.get ERRO id=' + productId, prodRes.error && prodRes.error() ? prodRes.error() : prodRes);
                        }
                        if (!prodRes.error()) {
                          const product = prodRes.data();
                          prodDbg('crm.product.get resposta id=' + productId, product || {});
                          
                          // Verificar se é serviço ou produto
                          const F = window.PRODUCT_CUSTOM_FIELDS || {};
                          prodDbg('PRODUCT_CUSTOM_FIELDS=', F);
                          let isService = false;
                          
                          // 1) Flag dedicada IS_SERVICE (UF_CRM)
                          if (F.IS_SERVICE && product[F.IS_SERVICE] !== undefined) {
                            const v = product[F.IS_SERVICE];
                            if (v === true || v === "Y" || v === "1") {
                              isService = true;
                            } else if (typeof v === "string") {
                              const s = v.trim().toUpperCase();
                              if (s === "Y" || s === "YES" || s === "SIM" || s === "TRUE") {
                                isService = true;
                              }
                            }
                          }
                          
                          // 2) Enum Tipo de Part Number via mapPartnumberTypeToItemType (somente SRV = serviço)
                          if (!isService && F.PARTNUMBER_TYPE) {
                            const _uw = typeof window.unwrapBxValue === "function" ? window.unwrapBxValue : (v => v != null ? String(v) : '');
                            const rawPt = _uw(product[F.PARTNUMBER_TYPE]);
                            const _map = typeof window.mapPartnumberTypeToItemType === "function" ? window.mapPartnumberTypeToItemType : null;
                            if (_map && rawPt) {
                              isService = (_map(rawPt) === 'SRV');
                            } else if (rawPt) {
                              // fallback: só "Serviço Interatell" ou código "SRV" ou valueId 221
                              const rpt = String(rawPt).trim();
                              isService = (rpt === 'SRV' || rpt === '221' || (rpt.toLowerCase().includes('serv') && rpt.toLowerCase().includes('interatell')));
                            }
                          }
                          
                          // 3) Fallbacks legados
                          if (!isService) {
                            if (product.IS_SERVICE === "Y" || product.IS_SERVICE === true) {
                              isService = true;
                            }
                          }

                          // Determinar tipo detalhado do item (HW/SW/LC/SRV/ST)
                          let detectedItemType = isService ? 'SRV' : 'HW';
                          if (F.PARTNUMBER_TYPE) {
                            const _uw2 = typeof window.unwrapBxValue === "function" ? window.unwrapBxValue : (v => v != null ? String(v) : '');
                            const rawPt2 = _uw2(product[F.PARTNUMBER_TYPE]);
                            const _map2 = typeof window.mapPartnumberTypeToItemType === "function" ? window.mapPartnumberTypeToItemType : null;
                            if (_map2 && rawPt2) detectedItemType = _map2(rawPt2) || detectedItemType;
                          }
                          
                          const costValue = Number(product.COST || 0);
                          const saleValue = Number(row.PRICE || 0);
                          const factorValue = costValue > 0 ? saleValue / costValue : 1.0;

                          const u = typeof window.unwrapBxValue === 'function' ? window.unwrapBxValue : (typeof window.unwrapBitrixValue === 'function' ? window.unwrapBitrixValue : (v => (v != null && typeof v === 'object' && (v.value != null || v.VALUE != null) ? String(v.value ?? v.VALUE ?? '').trim() : (v != null ? String(v) : ''))));
                          const nameCat = String(u(product.NAME) || '').trim();
                          const descShort = String(u(product.DESCRIPTION) || '').trim();
                          const descMerged = typeof window.extractProductDescriptionDeep === 'function'
                            ? window.extractProductDescriptionDeep(product)
                            : (typeof window.mergeProductDescriptionFromBitrix === 'function'
                              ? window.mergeProductDescriptionFromBitrix(product)
                              : descShort);
                          const rowLabel = String(u(row.PRODUCT_NAME || row.productName) || '').trim();
                          const displayNameRaw = descShort || nameCat || rowLabel;
                          const plainName = (typeof window.toPlainText === 'function' ? window.toPlainText(displayNameRaw) : String(displayNameRaw || '')).trim() || '';
                          const plainDesc = descMerged ? ((typeof window.toPlainText === 'function' ? window.toPlainText(descMerged) : String(descMerged)).trim()) : '';
                          prodDbg('id=' + productId + ' nameCat/descShort/descMerged/rowLabel/plainName', { nameCat: nameCat, descShort: descShort, descMerged: descMerged, rowLabel: rowLabel, plainName: plainName });

                          const skuRaw = product.SKU || (F.SKU && product[F.SKU]) || product.PRODUCT_XML_ID || product.productXmlId || product.xmlId || product.PROPERTY_319 || product.UF_SKU || product.UF_CRM_SKU;
                          const origRaw = product.ORIGIN || (F.ORIGIN && product[F.ORIGIN]) || product.ORIGEM || product.PROPERTY_323 || product.UF_ORIGIN || product.UF_ORIGEM || product.UF_CRM_ORIGIN || product.UF_CRM_ORIGEM;
                          const skuVal = String(u(skuRaw) || skuRaw || '').trim();
                          const origVal = String(u(origRaw) || origRaw || '').trim();
                          const _uwPt = typeof window.unwrapBxValue === "function" ? window.unwrapBxValue : (v => v != null ? String(v) : '');
                          const partnumberTypeVal = F.PARTNUMBER_TYPE ? String(_uwPt(product[F.PARTNUMBER_TYPE]) || '').trim() : '';
                          var pnField = F.PARTNUMBER;
                          var partNumStr = '';
                          if (pnField && product[pnField] !== undefined && product[pnField] !== null && String(product[pnField]).length) {
                            partNumStr = String(u(product[pnField]) || '').trim();
                          }
                          if (!partNumStr) partNumStr = String(u(product.PARTNUMBER) || product.PARTNUMBER || '').trim();
                          if (!partNumStr) partNumStr = String(u(product.CODE) || product.CODE || '').trim();
                          if (typeof window.refinePartNumberAgainstBitrixIds === 'function') {
                            partNumStr = window.refinePartNumberAgainstBitrixIds(partNumStr, {
                              catalogId: product.ID || product.id,
                              rowProductId: productId,
                              parentCatId: product.PARENT_ID || product.parentId,
                              displayName: plainName,
                              sku: skuVal,
                            });
                          }
                          if (typeof window.stripBitrixVariantSuffixIfChildProduct === 'function') {
                            partNumStr = window.stripBitrixVariantSuffixIfChildProduct(product, partNumStr);
                          }
                          const ncmVal = String(u(product.NCM) || product.NCM || '').trim() || (F.NCM && product[F.NCM] !== undefined && product[F.NCM] !== null ? String(u(product[F.NCM]) || '').trim() : '');
                          prodDbg('id=' + productId + ' part/sku/ncm/orig', { pnField: pnField, partNumStr: partNumStr, skuVal: skuVal, ncmVal: ncmVal, origVal: origVal, isService: isService, itemType: detectedItemType });

                          const productData = {
                            ID: product.ID,
                            NAME: plainName,
                            DESCRIPTION: plainDesc,
                            QUANTITY: Number(row.QUANTITY || 1),
                            SALE: saleValue,
                            PRICE: saleValue,
                            COST: costValue,
                            FACTOR: factorValue,
                            CURRENCY_ID: row.CURRENCY_ID || product.CURRENCY_ID || "BRL",
                            ITEM_TYPE: detectedItemType,
                            GROUP: product.GROUP || "",
                            PARTNUMBER: partNumStr,
                            PARTNUMBER_TYPE: partnumberTypeVal,
                            NCM: ncmVal,
                            SKU: skuVal,
                            ORIGIN: origVal,
                            LOADED_FROM_VERSION: true
                          };
                          prodDbg('productData montado:', productData);
                          
                          if (isService) {
                            prodDbg('→ SELECTED_SERVICES_CATALOG[' + productId + ']');
                            window.SELECTED_SERVICES_CATALOG[productId] = productData;
                            if (window.AppState) {
                              if (!window.AppState.SELECTED_SERVICES_CATALOG) {
                                window.AppState.SELECTED_SERVICES_CATALOG = {};
                              }
                              window.AppState.SELECTED_SERVICES_CATALOG[productId] = productData;
                            }
                          } else {
                            prodDbg('→ SELECTED_PRODUCTS[' + productId + ']');
                            // Marcar como carregado de versão para expandir automaticamente
                            productData.LOADED_FROM_VERSION = true;
                            window.SELECTED_PRODUCTS[productId] = productData;
                            if (window.AppState) {
                              if (!window.AppState.SELECTED_PRODUCTS) {
                                window.AppState.SELECTED_PRODUCTS = {};
                              }
                              window.AppState.SELECTED_PRODUCTS[productId] = productData;
                            }
                          }
                        }
                        
                        loadedCount++;
                        if (loadedCount === totalProducts) {
                          // Log final: produtos recuperados da proposta
                          var produtosFinais = (window.SELECTED_PRODUCTS || {});
                          var servicosFinais = (window.SELECTED_SERVICES_CATALOG || {});
                          var manuaisFinais = (window.MANUAL_SERVICES || []);
                          prodDbg('===== FINAL proposta: ' + loadedCount + ' itens =====');
                          prodDbg('SELECTED_PRODUCTS:', produtosFinais);
                          prodDbg('SELECTED_SERVICES_CATALOG:', servicosFinais);
                          prodDbg('ALL_PRODUCTS antes loadVersionProductsIntoList:', (window.AppState && window.AppState.ALL_PRODUCTS) || []);
                          
                          
                          
                          
                          
                          if (typeof window.logProdutosRecuperados === "function") {
                            var arrProd = Object.values(produtosFinais);
                            if (arrProd.length) window.logProdutosRecuperados("proposta (SELECTED_PRODUCTS)", arrProd);
                          }
                          // Carregar produtos na lista principal
                          loadVersionProductsIntoList();
                          renderVersionProducts();
                        }
                      }
                    );
                  });
                } else {
                  
                  // Se não há produtos na proposta, tentar carregar do negócio
                  if (window.SELECTED_DEAL && window.SELECTED_DEAL.ID) {
                    BX24.callMethod(
                      "crm.deal.productrows.get",
                      {
                        id: window.SELECTED_DEAL.ID,
                      },
                      function (dealProductsRes) {
                        if (!dealProductsRes.error()) {
                          const dealProductRows = dealProductsRes.data() || [];
                          
                          if (dealProductRows.length > 0) {
                            
                            // Carregar produtos do negócio usando a mesma lógica
                            
                            // Limpar seleções anteriores
                            window.SELECTED_PRODUCTS = {};
                            window.SELECTED_SERVICES_CATALOG = {};
                            window.MANUAL_SERVICES = [];
                            
                            // Sincronizar com AppState se existir
                            if (window.AppState) {
                              window.AppState.SELECTED_PRODUCTS = {};
                              window.AppState.SELECTED_SERVICES_CATALOG = {};
                              window.AppState.MANUAL_SERVICES = [];
                            }
                            
                            let loadedCount = 0;
                            const totalProducts = dealProductRows.length;
                            
                            dealProductRows.forEach(function (row) {
                              const productId = row.PRODUCT_ID;
                              if (!productId) {
                                // Produto manual (sem ID) - adicionar como serviço manual
                                if (row.PRODUCT_NAME) {
                                  const manualService = {
                                    NAME: (typeof window.toPlainText === 'function' ? window.toPlainText(row.PRODUCT_NAME) : String(row.PRODUCT_NAME || '')).trim() || "",
                                    QUANTITY: Number(row.QUANTITY || 1),
                                    SALE: Number(row.PRICE || 0),
                                    PRICE: Number(row.PRICE || 0),
                                    CURRENCY_ID: row.CURRENCY_ID || "BRL",
                                    ITEM_TYPE: "SRV",
                                    GROUP: ""
                                  };
                                  window.MANUAL_SERVICES.push(manualService);
                                  if (window.AppState) {
                                    window.AppState.MANUAL_SERVICES = window.MANUAL_SERVICES;
                                  }
                                  loadedCount++;
                                  if (loadedCount === totalProducts) {
                                    renderVersionProducts();
                                  }
                                }
                                return;
                              }
                              
                              // Buscar detalhes do produto
                              const _F2 = window.PRODUCT_CUSTOM_FIELDS || {};
                              const _sel2 = [
                                'ID', 'NAME', 'DESCRIPTION', 'DETAIL_TEXT', 'PREVIEW_TEXT', 'CODE', 'PRICE', 'CURRENCY_ID',
                                'PROPERTY_319', 'PROPERTY_321', 'PROPERTY_175', 'PROPERTY_323',
                                'PROPERTY_327', 'PROPERTY_179', 'PROPERTY_181', 'PROPERTY_317',
                                'PROPERTY_243', 'PROPERTY_93'
                              ].concat(Object.values(_F2).filter(function(v){
                                return typeof v === 'string' && v.length && (v.indexOf('PROPERTY_') === 0 || v.indexOf('UF_') === 0);
                              })).filter(function(v, i, a){ return a.indexOf(v) === i; });
                              BX24.callMethod(
                                "crm.product.get",
                                {
                                  id: productId,
                                  select: _sel2,
                                },
                                function (prodRes) {
                                  if (!prodRes.error()) {
                                    const product = prodRes.data();
                                    
                                    // Verificar se é serviço ou produto
                                    const F = window.PRODUCT_CUSTOM_FIELDS || {};
                                    let isService = false;
                                    
                                    // 1) Flag dedicada IS_SERVICE (UF_CRM)
                                    if (F.IS_SERVICE && product[F.IS_SERVICE] !== undefined) {
                                      const v = product[F.IS_SERVICE];
                                      if (v === true || v === "Y" || v === "1") {
                                        isService = true;
                                      } else if (typeof v === "string") {
                                        const s = v.trim().toUpperCase();
                                        if (s === "Y" || s === "YES" || s === "SIM" || s === "TRUE") {
                                          isService = true;
                                        }
                                      }
                                    }
                                    
                                    // 2) Enum Tipo de Part Number via mapPartnumberTypeToItemType (somente SRV = serviço)
                                    if (!isService && F.PARTNUMBER_TYPE) {
                                      const _uw = typeof window.unwrapBxValue === "function" ? window.unwrapBxValue : (v => v != null ? String(v) : '');
                                      const rawPt = _uw(product[F.PARTNUMBER_TYPE]);
                                      const _map = typeof window.mapPartnumberTypeToItemType === "function" ? window.mapPartnumberTypeToItemType : null;
                                      if (_map && rawPt) {
                                        isService = (_map(rawPt) === 'SRV');
                                      } else if (rawPt) {
                                        const rpt = String(rawPt).trim();
                                        isService = (rpt === 'SRV' || rpt === '221' || (rpt.toLowerCase().includes('serv') && rpt.toLowerCase().includes('interatell')));
                                      }
                                    }
                                    
                                    // 3) Fallbacks legados
                                    if (!isService) {
                                      if (product.IS_SERVICE === "Y" || product.IS_SERVICE === true) {
                                        isService = true;
                                      }
                                    }

                                    // Determinar tipo detalhado do item (HW/SW/LC/SRV/ST)
                                    let detectedItemType2 = isService ? 'SRV' : 'HW';
                                    if (F.PARTNUMBER_TYPE) {
                                      const _uw2 = typeof window.unwrapBxValue === "function" ? window.unwrapBxValue : (v => v != null ? String(v) : '');
                                      const rawPt2 = _uw2(product[F.PARTNUMBER_TYPE]);
                                      const _map2 = typeof window.mapPartnumberTypeToItemType === "function" ? window.mapPartnumberTypeToItemType : null;
                                      if (_map2 && rawPt2) detectedItemType2 = _map2(rawPt2) || detectedItemType2;
                                    }
                                    
                                    const u2 = typeof window.unwrapBxValue === 'function' ? window.unwrapBxValue : (typeof window.unwrapBitrixValue === 'function' ? window.unwrapBitrixValue : (v => (v != null && typeof v === 'object' && (v.value != null || v.VALUE != null) ? String(v.value ?? v.VALUE ?? '').trim() : (v != null ? String(v) : ''))));
                                    const nameCat2 = String(u2(product.NAME) || '').trim();
                                    const descShort2 = String(u2(product.DESCRIPTION) || '').trim();
                                    const descMerged2 = typeof window.extractProductDescriptionDeep === 'function'
                                      ? window.extractProductDescriptionDeep(product)
                                      : (typeof window.mergeProductDescriptionFromBitrix === 'function'
                                        ? window.mergeProductDescriptionFromBitrix(product)
                                        : descShort2);
                                    const rowLabel2 = String(u2(row.PRODUCT_NAME || row.productName) || '').trim();
                                    const displayNameRaw2 = descShort2 || nameCat2 || rowLabel2;
                                    const plainName2 = (typeof window.toPlainText === 'function' ? window.toPlainText(displayNameRaw2) : String(displayNameRaw2 || '')).trim() || '';
                                    const plainDesc2 = descMerged2 ? ((typeof window.toPlainText === 'function' ? window.toPlainText(descMerged2) : String(descMerged2)).trim()) : '';

                                    const skuRaw2 = product.SKU || (F.SKU && product[F.SKU]) || product.PRODUCT_XML_ID || product.productXmlId || product.xmlId || product.PROPERTY_319 || product.UF_SKU || product.UF_CRM_SKU;
                                    const origRaw2 = product.ORIGIN || (F.ORIGIN && product[F.ORIGIN]) || product.ORIGEM || product.PROPERTY_323 || product.UF_ORIGIN || product.UF_ORIGEM || product.UF_CRM_ORIGIN || product.UF_CRM_ORIGEM;
                                    const skuVal2 = String(u2(skuRaw2) || skuRaw2 || '').trim();
                                    const origVal2 = String(u2(origRaw2) || origRaw2 || '').trim();
                                    const partnumberTypeVal2 = F.PARTNUMBER_TYPE ? String(u2(product[F.PARTNUMBER_TYPE]) || '').trim() : '';
                                    var pnField2 = F.PARTNUMBER;
                                    var partNumStr2 = '';
                                    if (pnField2 && product[pnField2] !== undefined && product[pnField2] !== null && String(product[pnField2]).length) {
                                      partNumStr2 = String(u2(product[pnField2]) || '').trim();
                                    }
                                    if (!partNumStr2) partNumStr2 = String(u2(product.PARTNUMBER) || product.PARTNUMBER || '').trim();
                                    if (!partNumStr2) partNumStr2 = String(u2(product.CODE) || product.CODE || '').trim();
                                    if (typeof window.refinePartNumberAgainstBitrixIds === 'function') {
                                      partNumStr2 = window.refinePartNumberAgainstBitrixIds(partNumStr2, {
                                        catalogId: product.ID || product.id,
                                        rowProductId: productId,
                                        parentCatId: product.PARENT_ID || product.parentId,
                                        displayName: plainName2,
                                        sku: skuVal2,
                                      });
                                    }
                                    if (typeof window.stripBitrixVariantSuffixIfChildProduct === 'function') {
                                      partNumStr2 = window.stripBitrixVariantSuffixIfChildProduct(product, partNumStr2);
                                    }
                                    const ncmVal2 = String(u2(product.NCM) || product.NCM || '').trim() || (F.NCM && product[F.NCM] !== undefined && product[F.NCM] !== null ? String(u2(product[F.NCM]) || '').trim() : '');

                                    const productData = {
                                      ID: product.ID,
                                      NAME: plainName2,
                                      DESCRIPTION: plainDesc2,
                                      QUANTITY: Number(row.QUANTITY || 1),
                                      SALE: Number(row.PRICE || 0),
                                      PRICE: Number(row.PRICE || 0),
                                      COST: Number(product.COST || 0),
                                      CURRENCY_ID: row.CURRENCY_ID || product.CURRENCY_ID || "BRL",
                                      ITEM_TYPE: detectedItemType2,
                                      GROUP: product.GROUP || "",
                                      PARTNUMBER: partNumStr2,
                                      PARTNUMBER_TYPE: partnumberTypeVal2,
                                      NCM: ncmVal2,
                                      SKU: skuVal2,
                                      ORIGIN: origVal2
                                    };
                                    
                                    if (isService) {
                                      window.SELECTED_SERVICES_CATALOG[productId] = productData;
                                      if (window.AppState) {
                                        if (!window.AppState.SELECTED_SERVICES_CATALOG) {
                                          window.AppState.SELECTED_SERVICES_CATALOG = {};
                                        }
                                        window.AppState.SELECTED_SERVICES_CATALOG[productId] = productData;
                                      }
                                    } else {
                                      window.SELECTED_PRODUCTS[productId] = productData;
                                      if (window.AppState) {
                                        if (!window.AppState.SELECTED_PRODUCTS) {
                                          window.AppState.SELECTED_PRODUCTS = {};
                                        }
                                        window.AppState.SELECTED_PRODUCTS[productId] = productData;
                                      }
                                    }
                                  }
                                  
                                  loadedCount++;
                                  if (loadedCount === totalProducts) {
                                    // Log final: produtos recuperados do negócio
                                    var prodDeal = (window.SELECTED_PRODUCTS || {});
                                    var servDeal = (window.SELECTED_SERVICES_CATALOG || {});
                                    var manDeal = (window.MANUAL_SERVICES || []);
                                    
                                    
                                    
                                    
                                    
                                    if (typeof window.logProdutosRecuperados === "function") {
                                      var arrDeal = Object.values(prodDeal);
                                      if (arrDeal.length) window.logProdutosRecuperados("negócio (SELECTED_PRODUCTS)", arrDeal);
                                    }
                                    // Carregar produtos na lista principal
                                    loadVersionProductsIntoList();
                                    renderVersionProducts();
                                  }
                                }
                              );
                            });
                          } else {
                            
                          }
                        } else {
                          
                        }
                      }
                    );
                  }
                }
              }

              // Carregar empresa e contato
              if (window.SELECTED_DEAL.COMPANY_ID) {
                BX24.callMethod(
                  "crm.company.get",
                  {
                    id: window.SELECTED_DEAL.COMPANY_ID,
                  },
                  function (cRes) {
                    if (!cRes.error()) {
                      window.COMPANY_DATA = cRes.data();
                      if (typeof window.prefillClientOptionsFromCompany === "function") {
                        window.prefillClientOptionsFromCompany(window.COMPANY_DATA);
                      }
                    }
                    afterVersionLoaded(quoteId);
                  }
                );
              } else {
                afterVersionLoaded(quoteId);
              }
            }
          );
}

/**
 * Função chamada após carregar dados da versão
 */
function afterVersionLoaded(quoteId) {
  const statusBar = document.getElementById("status-bar");
  if (statusBar) statusBar.innerText = "Versão carregada com sucesso! Todos os dados foram preenchidos. Você pode fazer alterações e gerar uma nova versão.";

  // Salvar quoteId para referência
  window.LOADED_QUOTE_ID = quoteId;
  
  
  // Atualizar interface de produtos/serviços primeiro
  if (typeof window.emitAppChange === "function") {
    window.emitAppChange("products");
  } else {
    document.dispatchEvent(new CustomEvent("app:changed", { detail: { source: "products" } }));
  }
  
  // Renderizar campos de prazos para garantir que existam no DOM
  if (typeof window.renderStep4Prazos === "function") {
    window.renderStep4Prazos();
  }
  
  // Renderizar campos de CNPJ do step 2 para garantir que existam no DOM
  if (typeof window.renderStep2Cnpjs === "function") {
    window.renderStep2Cnpjs();
  }
  
  // Renderizar campos de objetivo (Step 1)
  if (typeof window.renderStep1Objetivo === "function") {
    window.renderStep1Objetivo();
  }
  
  // Função para tentar atualizar campos com retry
  function tryUpdateFieldsWithRetry(retries = 5, delay = 300) {
    if (retries <= 0) {
      return;
    }
    
    const updatedCount = updateAllFormFieldsFromVersion();
    
    // Verificar se há campos que deveriam ser atualizados mas não foram
    const CO = window.CLIENT_OPTIONS || {};
    const expectedFields = [
      { id: 'proposal-pagamento', value: CO.proposalPagamento },
      { id: 'proposal-objective', value: CO.proposalObjective },
      { id: 'proposal-prazo-entrega', value: CO.proposalPrazoEntrega },
      { id: 'proposal-cnpj-faturamento', value: CO.proposalCnpjFaturamento },
      { id: 'proposal-cnpj-entrega', value: CO.proposalCnpjEntrega }
    ];
    
    const missingFields = expectedFields.filter(({ id, value }) => {
      if (!value || (typeof value === 'number' && isNaN(value))) {
        return false; // Não tem valor para preencher
      }
      const field = document.getElementById(id);
      if (!field) {
        return true; // Campo não existe no DOM
      }
      if (id === "proposal-prazo-entrega") {
        const n = Number(value);
        const display = !isNaN(n) && n > 0 ? `${n} dia${n !== 1 ? "s" : ""}` : "—";
        return (field.textContent || "").trim() !== display;
      }
      const fieldValue = field.value || "";
      const expectedValue = String(value).trim();
      return fieldValue !== expectedValue;
    });
    
    if (missingFields.length > 0 && retries > 1) {
      const missingIds = missingFields.map(f => f.id).join(', ');
      setTimeout(() => tryUpdateFieldsWithRetry(retries - 1, delay), delay);
    } else {
    }
  }
  
  // Garantir que todos os steps que contêm campos do formulário estejam renderizados no DOM
  if (typeof window.renderStep1Objetivo === "function") {
    window.renderStep1Objetivo();
  }
  if (typeof window.renderStep2Cnpjs === "function") {
    window.renderStep2Cnpjs();
  }
  if (typeof window.renderStep4Prazos === "function") {
    window.renderStep4Prazos();
  }

  // Aguardar um pouco para garantir que os campos sejam renderizados
  setTimeout(() => {
    // Navegar para o Step 1 para o usuário ver os dados preenchidos
    if (typeof window.showStep === "function") {
      window.showStep(0);
    }
    
    // Aguardar renderização e então atualizar campos
    setTimeout(() => {
      // Forçar nova renderização dos campos (alguns usuários têm DOM mais lento)
      if (typeof window.renderStep1Objetivo === "function") {
        window.renderStep1Objetivo();
      }
      if (typeof window.renderStep2Cnpjs === "function") {
        window.renderStep2Cnpjs();
      }
      if (typeof window.renderStep4Prazos === "function") {
        window.renderStep4Prazos();
      }
      // Primeira tentativa de atualização
      tryUpdateFieldsWithRetry(5, 350);
      
      // Renderizar produtos selecionados
      if (typeof window.renderFinalSpecs === "function") {
        window.renderFinalSpecs();
      } else if (typeof renderFinalSpecs === "function") {
        renderFinalSpecs();
      }
      
      // Aguardar mais um pouco e atualizar novamente (para garantir)
      setTimeout(() => {
        tryUpdateFieldsWithRetry(3, 250);
        
        // Re-renderizar campos de prazos após atualizar valores
        if (typeof window.renderStep4Prazos === "function") {
          window.renderStep4Prazos();
        }
        
        // Re-renderizar campos de CNPJ do step 2 após atualizar valores
        if (typeof window.renderStep2Cnpjs === "function") {
          window.renderStep2Cnpjs();
        }
        
        // Renderizar produtos novamente para garantir
        if (typeof window.renderFinalSpecs === "function") {
          window.renderFinalSpecs();
        } else if (typeof renderFinalSpecs === "function") {
          renderFinalSpecs();
        }
      }, 500);
    }, 400);
  }, 200);
}

/**
 * Atualiza todos os campos do formulário com os dados da versão carregada
 * @returns {number} Número de campos atualizados com sucesso
 */
function updateAllFormFieldsFromVersion() {
  const CO = window.CLIENT_OPTIONS || {};
  
  
  // Função auxiliar para atualizar um campo
  function updateField(fieldId, value, logName) {
    if (fieldId === "proposal-prazo-entrega") {
      if (value === undefined || value === null || value === "") return false;
      const n = Number(value);
      window.CLIENT_OPTIONS.proposalPrazoEntrega = n;
      const field = document.getElementById("proposal-prazo-entrega");
      if (field) {
        const ok = !isNaN(n) && n > 0;
        const txt = ok ? `${n} dia${n !== 1 ? "s" : ""}` : "—";
        if (field.tagName === "INPUT" || field.tagName === "TEXTAREA") {
          field.value = String(value);
          field.dispatchEvent(new Event("input", { bubbles: true }));
          field.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          field.textContent = txt;
        }
      }
      return true;
    }

    const field = document.getElementById(fieldId);
    if (!field) {
      return false;
    }
    
    if (value !== undefined && value !== null && value !== '') {
      const oldValue = field.value;
      field.value = value;
      // Disparar eventos para atualizar o estado
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      // Também atualizar diretamente no CLIENT_OPTIONS se necessário
      if (fieldId === 'proposal-pagamento') {
        window.CLIENT_OPTIONS.proposalPagamento = String(value).trim();
      } else if (fieldId === 'proposal-cnpj-faturamento') {
        window.CLIENT_OPTIONS.proposalCnpjFaturamento = String(value).trim();
      } else if (fieldId === 'proposal-cnpj-entrega') {
        window.CLIENT_OPTIONS.proposalCnpjEntrega = String(value).trim();
      } else if (fieldId === 'proposal-objective') {
        window.CLIENT_OPTIONS.proposalObjective = String(value).trim();
      }
      return true;
    } else {
      return false;
    }
  }
  
  // Atualizar todos os campos
  let updatedCount = 0;
  
  if (CO.proposalPagamento) {
    if (updateField('proposal-pagamento', CO.proposalPagamento, 'pagamento')) updatedCount++;
  } else {
  }
  
  if (CO.proposalPrazoEntrega !== undefined && CO.proposalPrazoEntrega !== null && CO.proposalPrazoEntrega !== '') {
    if (updateField('proposal-prazo-entrega', CO.proposalPrazoEntrega, 'prazo de entrega')) updatedCount++;
  } else {
  }
  
  if (CO.proposalCnpjFaturamento) {
    if (updateField('proposal-cnpj-faturamento', CO.proposalCnpjFaturamento, 'CNPJ faturamento')) updatedCount++;
  } else {
  }
  
  if (CO.proposalCnpjEntrega) {
    if (updateField('proposal-cnpj-entrega', CO.proposalCnpjEntrega, 'CNPJ entrega')) updatedCount++;
  } else {
  }
  
  if (CO.proposalObjective) {
    if (updateField('proposal-objective', CO.proposalObjective, 'objetivo')) updatedCount++;
  }
  
  // Atualizar campo de alteração — deixar vazio para nova versão (etapa Versão)
  const alteracaoStep0 = document.getElementById("proposal-alteracao-step0");
  if (alteracaoStep0) {
    alteracaoStep0.value = "";
    if (window.CLIENT_OPTIONS) window.CLIENT_OPTIONS.proposalAlteracao = "";
  }
  
  
  // Forçar atualização da interface de produtos/serviços
  if (typeof window.emitAppChange === "function") {
    window.emitAppChange("products");
  }
  
  // Re-renderizar campos de prazos para garantir que os valores sejam exibidos
  setTimeout(() => {
    if (typeof window.renderStep4Prazos === "function") {
      window.renderStep4Prazos();
    }
    // Re-renderizar campos de CNPJ do step 2 para garantir que os valores sejam exibidos
    if (typeof window.renderStep2Cnpjs === "function") {
      window.renderStep2Cnpjs();
    }
  }, 100);
  
  return updatedCount;
}

/**
 * Função auxiliar para extrair forma de pagamento dos comentários
 */
function extractPagamentoFromComments(comments) {
  if (!comments) return '';
  // Tentar vários padrões
  const patterns = [
    /Forma de pagamento[:\s]+([^\n]+)/i,
    /Pagamento[:\s]+([^\n]+)/i,
    /Forma[:\s]+([^\n]+)/i,
    /Pagamento[:\s]*([A-Za-z0-9\s]+)/i
  ];
  
  for (const pattern of patterns) {
    const match = comments.match(pattern);
    if (match && match[1]) {
      const value = match[1].trim();
      if (value && value.length > 0) {
        return value;
      }
    }
  }
  
  return '';
}

/**
 * Função auxiliar para extrair CNPJ dos comentários
 */
function extractCnpjFromComments(comments, type) {
  if (!comments) return '';
  const pattern = type === 'faturamento' 
    ? /CNPJ.*Faturamento[:\s]+([0-9.\-\/]+)/i
    : /CNPJ.*Entrega[:\s]+([0-9.\-\/]+)/i;
  const match = comments.match(pattern);
  return match ? match[1].trim() : '';
}

// Expor funções globalmente (loadDeals já foi exposta acima)
window.showVersionsList = showVersionsList;
window.loadVersionData = loadVersionData;
