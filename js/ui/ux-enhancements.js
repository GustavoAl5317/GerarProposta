/**
 * Toasts, resumo fixo, stepper (verde só após «Próximo»), readiness, debounce.
 */
(function (global) {
  "use strict";

  function debounce(fn, ms) {
    var t;
    return function () {
      var ctx = this;
      var args = arguments;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(ctx, args);
      }, ms);
    };
  }

  function showToast(message, type) {
    type = type || "info";
    var host = document.getElementById("toast-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "toast-host";
      document.body.appendChild(host);
    }
    var el = document.createElement("div");
    el.className = "toast toast--" + type;
    el.setAttribute("role", "status");
    el.textContent = message;
    host.appendChild(el);
    var dur = type === "error" ? 6000 : 4000;
    setTimeout(function () {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "opacity 0.25s, transform 0.25s";
      setTimeout(function () {
        el.remove();
      }, 280);
    }, dur);
  }

  function countProposalItems() {
    var S = global.AppState || {};
    var products = S.SELECTED_PRODUCTS || global.SELECTED_PRODUCTS || {};
    var services = S.SELECTED_SERVICES_CATALOG || global.SELECTED_SERVICES_CATALOG || {};
    var manual = S.MANUAL_SERVICES || global.MANUAL_SERVICES || [];
    var n = 0;
    var isReal =
      typeof global.isRealProductItem === "function"
        ? global.isRealProductItem
        : function () {
            return true;
          };
    var looksSvc =
      typeof global.looksLikeServiceItem === "function"
        ? global.looksLikeServiceItem
        : function () {
            return false;
          };
    Object.keys(products).forEach(function (id) {
      var p = products[id];
      if (!p) return;
      if (isReal(p)) n++;
      else if (looksSvc(p)) n++;
    });
    Object.keys(services).forEach(function (id) {
      if (services[id]) n++;
    });
    if (Array.isArray(manual)) {
      manual.forEach(function (s) {
        if (s && s.NAME) n++;
      });
    }
    return n;
  }

  function getActiveStepsMeta() {
    var CO = global.CLIENT_OPTIONS || {};
    var wantProd = CO.hasProducts !== false;
    var wantSvc = CO.hasServices !== false;
    var steps = [0, 1, 2].concat(wantProd || wantSvc ? [3] : []).concat([4, 6]);
    return { steps: steps, wantProd: wantProd, wantSvc: wantSvc };
  }

  function step3EffectivelyComplete(meta) {
    if (!meta.wantProd && !meta.wantSvc) return true;
    return countProposalItems() > 0;
  }

  function getWizardReadiness() {
    var deal = global.SELECTED_DEAL;
    var CO = global.CLIENT_OPTIONS || {};
    var meta = getActiveStepsMeta();
    var pagamento = (CO.proposalPagamento || "").trim();
    var prazoRaw = CO.proposalPrazoEntrega;
    var prazoNum = Number(prazoRaw);
    var prazoOk =
      prazoRaw !== undefined &&
      prazoRaw !== null &&
      prazoRaw !== "" &&
      !isNaN(prazoNum) &&
      prazoNum > 0;

    return {
      step0: !!(deal && deal.ID),
      step1: !!(deal && deal.ID),
      step2: !!(deal && deal.ID),
      step3: step3EffectivelyComplete(meta),
      step4: !!(pagamento && prazoOk),
      step6: !!(
        deal &&
        deal.ID &&
        pagamento &&
        prazoOk &&
        step3EffectivelyComplete(meta)
      ),
      missingForReview: function () {
        var m = [];
        if (!deal || !deal.ID) m.push("Selecione um negócio.");
        if (!step3EffectivelyComplete(meta)) m.push("Inclua ao menos um produto ou serviço.");
        if (!pagamento) m.push("Forma de pagamento (etapa Prazos).");
        if (!prazoOk) m.push("Prazo de entrega no Bitrix (negócio/cotação) — defina o campo e recarregue.");
        return m;
      },
    };
  }

  function refreshWizardStepper() {
    var completed = global._wizardCompletedSteps || {};
    var meta = getActiveStepsMeta();
    var active = {};
    meta.steps.forEach(function (s) {
      active[s] = true;
    });
    document.querySelectorAll(".stepper .step").forEach(function (el) {
      var n = Number(el.getAttribute("data-step"));
      if (isNaN(n)) return;
      var done = !!completed[n] && !!active[n];
      el.classList.toggle("step--done", done);
      el.setAttribute("aria-current", el.classList.contains("active") ? "step" : "false");
    });
  }

  function updateStickySummary() {
    var deal = global.SELECTED_DEAL;
    var elDeal = document.getElementById("sticky-sum-deal");
    var elItems = document.getElementById("sticky-sum-items");
    var elTotal = document.getElementById("sticky-sum-total");
    if (!elDeal || !elItems || !elTotal) return;

    elDeal.textContent = deal && deal.ID ? "#" + deal.ID + " — " + (deal.TITLE || "—") : "—";
    var c = countProposalItems();
    elItems.textContent = String(c);

    var revTotal = document.getElementById("rev-total-brl");
    if (revTotal && revTotal.textContent && revTotal.textContent.trim() !== "—") {
      elTotal.textContent = revTotal.textContent.trim();
    } else {
      elTotal.textContent = "—";
    }
  }

  function suggestProposalFilename(dealId, quoteId) {
    var ts = new Date();
    var d = ts.getFullYear() + "-" + String(ts.getMonth() + 1).padStart(2, "0") + String(ts.getDate()).padStart(2, "0");
    return "Proposta_Deal" + (dealId || "0") + "_Quote" + (quoteId || "0") + "_" + d + ".docx";
  }

  function wireCompactToggle() {
    var cb = document.getElementById("toggle-compact-tables");
    if (!cb || cb.dataset.wired) return;
    cb.dataset.wired = "1";
    cb.addEventListener("change", function () {
      document.querySelectorAll(".product-table-wrapper").forEach(function (w) {
        w.classList.toggle("product-table-wrapper--compact", cb.checked);
      });
    });
  }

  function refreshAllUX() {
    refreshWizardStepper();
    updateStickySummary();
  }

  global.showToast = showToast;
  global.debounceUx = debounce;
  global.getWizardReadiness = getWizardReadiness;
  global.refreshWizardUX = refreshAllUX;
  global.suggestProposalFilename = suggestProposalFilename;
  global.countProposalItems = countProposalItems;

  document.addEventListener("DOMContentLoaded", function () {
    wireCompactToggle();
    refreshAllUX();
  });

  document.addEventListener("app:changed", function () {
    requestAnimationFrame(refreshAllUX);
  });
})(typeof window !== "undefined" ? window : this);
