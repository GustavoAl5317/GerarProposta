// js/wizard.js
// Ajustado: o wizard NÃO fala mais sobre IE / isenção / cliente.
// Quem cuida disso é SOMENTE o arquivo do cliente (step1-deal-client.js / cliente.js).

/** Etapas concluídas no stepper (verde) ao avançar com «Próximo» ou ao ir para frente no stepper. */
function resetWizardStepperProgress() {
  window._wizardCompletedSteps = {};
}

function getWizardActiveSteps() {
  const CO = window.CLIENT_OPTIONS || (typeof CLIENT_OPTIONS !== "undefined" ? CLIENT_OPTIONS : null) || {
    hasProducts: true,
    hasServices: true,
  };
  const wantProd = CO.hasProducts !== false;
  const wantSvc = CO.hasServices !== false;
  return [0, 1]
    .concat([2])
    .concat(wantProd || wantSvc ? [3] : [])
    .concat([4])
    .concat([6]);
}

function markWizardStepCompletedFromNavigation(stepNum) {
  var n = Number(stepNum);
  if (isNaN(n) || n < 0) return;
  window._wizardCompletedSteps = window._wizardCompletedSteps || {};
  window._wizardCompletedSteps[n] = true;
}

/** Marca as etapas de «from» até antes de «to» (ordem do wizard), equivalente a vários «Próximo». */
function markForwardStepsUpToFromStepperClick(from, to) {
  var a = getWizardActiveSteps();
  var iF = a.indexOf(Number(from));
  var iT = a.indexOf(Number(to));
  if (iF < 0 || iT < 0 || iT <= iF) return;
  for (var k = iF; k < iT; k++) {
    markWizardStepCompletedFromNavigation(a[k]);
  }
}

window.resetWizardStepperProgress = resetWizardStepperProgress;

function clearStep4FieldErrors() {
  var ids = [
    ["wrap-proposal-pagamento", "err-proposal-pagamento"],
    ["wrap-proposal-prazo", "err-proposal-prazo"],
  ];
  ids.forEach(function (pair) {
    var w = document.getElementById(pair[0]);
    var e = document.getElementById(pair[1]);
    if (w) w.classList.remove("proposal-field-wrap--error");
    if (e) {
      e.classList.remove("is-visible");
      e.textContent = "";
    }
  });
  var pag = document.getElementById("proposal-pagamento");
  var pr = document.getElementById("proposal-prazo-entrega");
  if (pag) pag.style.borderColor = "";
  if (pr) pr.style.borderColor = "";
}

function setStep4FieldError(which, msg) {
  var map = {
    pagamento: ["wrap-proposal-pagamento", "err-proposal-pagamento", "proposal-pagamento"],
    prazo: ["wrap-proposal-prazo", "err-proposal-prazo", "proposal-prazo-entrega"],
  };
  var p = map[which];
  if (!p) return;
  var w = document.getElementById(p[0]);
  var e = document.getElementById(p[1]);
  var inp = document.getElementById(p[2]);
  if (w) w.classList.add("proposal-field-wrap--error");
  if (e) {
    e.textContent = msg;
    e.classList.add("is-visible");
  }
  if (inp) inp.style.borderColor = "#c62828";
}

function showStep(n){
  const CO = window.CLIENT_OPTIONS || CLIENT_OPTIONS || {
    hasProducts: true,
    hasServices: true
  };
  const wantProd = CO.hasProducts !== false; // default true se não definido
  const wantSvc  = CO.hasServices !== false; // default true se não definido

  // Step 3 agora contém produtos E serviços
  const stepProd = document.querySelector('.step-products');
  if (stepProd) stepProd.style.display = (wantProd || wantSvc) ? 'flex' : 'none';

  var STEP_IDS = window.WIZARD_STEP_IDS || [0, 1, 2, 3, 4, 6];

  // Steps ativos: 0 (versão), 1 (negócio), 2, 3, 4, 6 (revisão).
  const activeSteps = getWizardActiveSteps();

  if (activeSteps.indexOf(n) === -1) {
    n = activeSteps[0];
  }

  for (var si = 0; si < STEP_IDS.length; si++) {
    var i = STEP_IDS[si];
    var el = document.getElementById('step-'+i);
    if (!el) continue;
    var isActive = activeSteps.indexOf(i) > -1 && i === n;
    el.classList.toggle('step-hidden', !isActive);
    el.style.display = isActive ? 'block' : 'none';
  }

  document.querySelectorAll('.step').forEach(function(el){
    const idx = Number(el.getAttribute('data-step'));
    el.classList.toggle('active', idx === n);
  });

  // Ao entrar no step 3, NÃO carregar automaticamente - só quando buscar
  if (n === 3) {
    if (typeof window.refetchProductLogicConfigFromServer === 'function') {
      try {
        window.refetchProductLogicConfigFromServer();
      } catch (e) {}
    }
    // Inicializar containers com mensagem se estiverem vazios
    const productContainer = document.getElementById('product-container');
    if (productContainer && (!productContainer.innerHTML || productContainer.innerHTML.trim() === '—')) {
      productContainer.innerHTML = '<div class="hint">Use o campo de busca acima para carregar produtos.</div>';
    }
    
    const serviceContainer = document.getElementById('service-catalog-container');
    if (serviceContainer && (!serviceContainer.innerHTML || serviceContainer.innerHTML.trim() === '')) {
      serviceContainer.innerHTML = '<div class="hint">Use o campo de busca acima para carregar serviços.</div>';
    }
  }

  // ✅ Ao entrar no Step 2 (Cliente), buscar CNPJ e atualizar com dados da API do Hub
  if (n === 2) {
    if (typeof window.onEnterStepCliente === 'function') {
      window.onEnterStepCliente();
    } else if (typeof onEnterStepCliente === 'function') {
      onEnterStepCliente();
    }

    // Renderizar campos de CNPJ de faturamento e entrega
    if (typeof window.renderStep2Cnpjs === 'function') {
      window.renderStep2Cnpjs();
    }
  }

  // Step 4: Prazos - renderizar campos de pagamento e prazo de entrega
  if (n === 4) {
    if (typeof window.renderStep4Prazos === 'function') {
      window.renderStep4Prazos();
    }
  }

  if (n === 0) {
    if (typeof window.renderVersionsStep === 'function') {
      window.renderVersionsStep();
    }
  }

  // Step 1: Negócio - renderizar objetivo da proposta
  if (n === 1) {
    // Renderizar objetivo no Step 1
    if (typeof window.renderStep1Objetivo === 'function') {
      window.renderStep1Objetivo();
    }
  }

  // Step 6: Revisão - revisão final (somente visual)
  if (n === 6) {
    updateReview();
    // Garante que os dados do cliente sejam atualizados antes de renderizar o step 6
    if (window.COMPANY_DATA && typeof window.prefillClientOptionsFromCompany === 'function') {
      window.prefillClientOptionsFromCompany(window.COMPANY_DATA);
    }
    // Chama a função de renderização do step 6
    if (typeof window.renderStep6Proposta === 'function') {
      window.renderStep6Proposta();
    } else if (typeof window.renderStep5FinalReview === 'function') {
      // Fallback para compatibilidade
      window.renderStep5FinalReview();
    }
  }
  CURRENT_STEP = n;
  // Espelha no window: outros módulos usam window.CURRENT_STEP (let em config.js não cria window.*).
  try {
    window.CURRENT_STEP = n;
  } catch (e) {}

  if (n === 4) {
    clearStep4FieldErrors();
  }

  if (typeof window.refreshWizardUX === "function") {
    window.refreshWizardUX();
  }
}

// ✅ Wizard não renderiza mais "cliente", "IE" ou "isenção".
// Se existir algum bloco "resumo do cliente" em outro arquivo, ele que atualize.
function updateClienteResumo(){
  // intencionalmente vazio
  // (mantido para compatibilidade, caso outros scripts chamem)
}

function updateReview(){
  const dealTxt = SELECTED_DEAL
    ? ('#'+SELECTED_DEAL.ID+' — '+(SELECTED_DEAL.TITLE||'-'))
    : '—';

  // Mantém apenas campos que NÃO são “fiscal/IE/isento”.
  if (document.getElementById('rev-deal'))      document.getElementById('rev-deal').innerText      = dealTxt;
  if (document.getElementById('rev-deal-value') && typeof window.syncReviewProposalTotalDisplays === 'function') {
    window.syncReviewProposalTotalDisplays();
  }

  // ❌ removido:
  // - rev-cliente
  // - rev-fat
  // - rev-isencao
  // Isso fica por conta do arquivo do cliente.
}

function bindWizardNav(){
  // STEPPER CLICKS - Permitir clicar diretamente nos ícones das etapas
  document.querySelectorAll('.stepper .step').forEach(function(stepEl){
    // O CSS já define cursor: pointer, mas garantimos aqui também
    stepEl.style.cursor = 'pointer';
    
    function goStepFromEl(el) {
      const stepNum = Number(el.getAttribute('data-step'));
      if (!isNaN(stepNum) && typeof showStep === 'function') {
        const activeSteps = getWizardActiveSteps();
        if (activeSteps.indexOf(stepNum) === -1) return;
        // Mesmo efeito do «Próximo»: bolinhas verdes ao avançar (inclui salto 0→3 etc.).
        if (typeof CURRENT_STEP === 'number' && !isNaN(CURRENT_STEP)) {
          markForwardStepsUpToFromStepperClick(CURRENT_STEP, stepNum);
        }
        showStep(stepNum);
      }
    }

    stepEl.addEventListener('click', function(e){
      e.preventDefault();
      e.stopPropagation();
      goStepFromEl(this);
    });
    stepEl.addEventListener('keydown', function(e){
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        goStepFromEl(this);
      }
    });
  });
  
  // NEXT
  document.querySelectorAll('.btn-next').forEach(function(b){
    b.addEventListener('click', function(){
      const currentStep = CURRENT_STEP || 1;
      const next = Number(this.getAttribute('data-next'));

      // Validação do Step 4 (Prazos) — inline + toast
      if (currentStep === 4) {
        clearStep4FieldErrors();
        const CO = window.CLIENT_OPTIONS || {};
        const pagEl = document.getElementById('proposal-pagamento');
        const prazoEl = document.getElementById('proposal-prazo-entrega');
        const pagamento = pagEl
          ? String(pagEl.value != null ? pagEl.value : (pagEl.textContent || '')).trim()
          : (CO.proposalPagamento || '').trim();
        const prazoRaw = prazoEl
          ? String(prazoEl.value != null ? prazoEl.value : (prazoEl.textContent || '')).trim().replace(/[^\d.,-]/g, '')
          : CO.proposalPrazoEntrega;

        let hasError = false;

        if (!pagamento) {
          setStep4FieldError('pagamento', 'Informe a forma de pagamento (ou confira o valor carregado do negócio).');
          if (pagEl && typeof pagEl.focus === 'function') pagEl.focus();
          hasError = true;
        }

        const prazoNum = Number(String(prazoRaw).replace(',', '.'));
        if (prazoRaw === undefined || prazoRaw === null || prazoRaw === '' || isNaN(prazoNum) || prazoNum <= 0) {
          setStep4FieldError('prazo', 'Informe o prazo de entrega em dias (número maior que zero).');
          if (!hasError && prazoEl && typeof prazoEl.focus === 'function') prazoEl.focus();
          hasError = true;
        }

        if (hasError) {
          if (typeof window.showToast === 'function') {
            window.showToast('Corrija os campos destacados em Prazos antes de continuar.', 'error');
          } else {
            alert('Por favor, preencha os campos obrigatórios em Prazos.');
          }
          return;
        }
      }

      if (!isNaN(next)) {
        markWizardStepCompletedFromNavigation(currentStep);
        showStep(next);
      }
    });
  });

  // PREV
  document.querySelectorAll('.btn-prev').forEach(function(b){
    b.addEventListener('click', function(){
      const prev = Number(this.getAttribute('data-prev'));
      if (!isNaN(prev)) showStep(prev);
    });
  });

  // RESET
  const btnReset = document.getElementById('btn-reset');
  if (btnReset) {
    btnReset.addEventListener('click', function(){
      SELECTED_DEAL = null;
      COMPANY_DATA = null;

      window.CLIENT_OPTIONS = {
        faturamentoUF:'SP',
        isentoICMS:false,
        hasProducts:true,
        hasServices:true
      };
      CLIENT_OPTIONS = window.CLIENT_OPTIONS;

      SELECTED_PRODUCTS = {};
      SELECTED_SERVICES_CATALOG = {};
      MANUAL_SERVICES = [];
      window.SELECTED_PRODUCTS = {};
      window.SELECTED_SERVICES_CATALOG = {};
      window.MANUAL_SERVICES = [];
      window.AppState = window.AppState || {};
      window.AppState.SELECTED_PRODUCTS = {};
      window.AppState.SELECTED_SERVICES_CATALOG = {};
      window.AppState.MANUAL_SERVICES = [];
      window.FORNECEDOR_DATA = null;

      const previewArea = document.getElementById('preview-area');
      if (previewArea) previewArea.style.display = 'none';

      if (typeof renderManualServiceRows === 'function') renderManualServiceRows();

      resetWizardStepperProgress();
      // ✅ não chama updateClienteResumo (deixa o arquivo do cliente cuidar, se precisar)
      showStep(0);
    });
  }

  // Botão "Adicionar serviço manual"
  const btnAddService = document.getElementById('btn-add-service');
  if (btnAddService && typeof addManualService === 'function') {
    btnAddService.addEventListener('click', addManualService);
  }
}
