// js/main.js

(function(){

  function appInit(){
    try {
      // Carrega campos da lista e usuário atual (se BX24 existir)
      if (typeof BX24 !== 'undefined' && BX24.callMethod) {
        loadListFields(function(){
          // Carrega também os campos da lista de versionamento
          if (typeof loadVersionListFields === 'function') {
            loadVersionListFields(function(){
              
            });
          }
          
          BX24.callMethod('user.current', {}, function(resUser){
            const userInfoEl = document.getElementById('user-info');

            if(resUser.error()){
              if (userInfoEl) {
                userInfoEl.innerText='Erro ao obter usuário: '+resUser.error();
              }
              if (typeof loadDeals === 'function') {
                loadDeals('');
              } else if (typeof window.loadDeals === 'function') {
                window.loadDeals('');
              } else {
                
              }
              return;
            }

            CURRENT_USER = resUser.data();
            if (userInfoEl) {
              userInfoEl.innerText =
                'Logado como: ' + CURRENT_USER.NAME + ' ' + (CURRENT_USER.LAST_NAME || '') + ' (ID ' + CURRENT_USER.ID + ')';
            }
            if (typeof loadDeals === 'function') {
              loadDeals('');
            } else if (typeof window.loadDeals === 'function') {
              window.loadDeals('');
            } else {
              
            }
          });
        });
      } else {
        // Sem BX24 -> você consegue testar o front localmente sem crash
        const userInfoEl = document.getElementById('user-info');
        if (userInfoEl) userInfoEl.innerText = 'Modo teste (BX24 não disponível)';
      }

      // ========== BUSCA DE NEGÓCIO ==========
      const btnSearch = document.getElementById('btn-search');
      const inputSearchDeal = document.getElementById('search-deal');

      if (btnSearch && inputSearchDeal) {
        btnSearch.addEventListener('click', function(){
          if (typeof loadDeals === 'function') {
            loadDeals(inputSearchDeal.value);
          }
        });
        inputSearchDeal.addEventListener('keyup', function(e){
          if(e.key==='Enter' && typeof loadDeals === 'function') {
            loadDeals(this.value);
          }
        });
        if (typeof window.debounceUx === 'function' && typeof loadDeals === 'function') {
          var debouncedDealSearch = window.debounceUx(function(){
            loadDeals(inputSearchDeal.value || '');
          }, 480);
          inputSearchDeal.addEventListener('input', debouncedDealSearch);
        }
      }

      // ========== PRODUTOS ==========
      const btnLoadProducts = document.getElementById('btn-load-products');
      const inputProductSearch = document.getElementById('product-search');
      const btnLoadMoreProducts = document.getElementById('btn-load-more-products');

      if (btnLoadProducts && inputProductSearch && typeof loadProducts === 'function') {
        btnLoadProducts.addEventListener('click', function(){
          const searchText = inputProductSearch.value || '';
          PRODUCT_SEARCH_TEXT = searchText;
          // Sincronizar com AppState
          if (window.AppState) {
            window.AppState.PRODUCT_SEARCH_TEXT = searchText;
          }
          loadProducts(true);
        });
        inputProductSearch.addEventListener('keyup', function(e){
          if(e.key==='Enter'){
            const searchText = this.value || '';
            PRODUCT_SEARCH_TEXT = searchText;
            // Sincronizar com AppState
            if (window.AppState) {
              window.AppState.PRODUCT_SEARCH_TEXT = searchText;
            }
            loadProducts(true);
          }
        });
      }

      if (btnLoadMoreProducts && typeof loadProducts === 'function') {
        btnLoadMoreProducts.addEventListener('click', function(){
          loadProducts(false);
        });
      }

      if (inputProductSearch && typeof window.debounceUx === 'function' && typeof window.applyProductSearchFilter === 'function') {
        var debouncedProductFilter = window.debounceUx(function(){
          window.applyProductSearchFilter();
        }, 280);
        inputProductSearch.addEventListener('input', debouncedProductFilter);
      }

      // ========== SERVIÇOS ==========
      const btnLoadServices = document.getElementById('btn-load-services');
      const inputServiceSearch = document.getElementById('service-search');

      // Campo de busca e botão de serviços não são mais usados (serviços vêm direto do negócio)
      if (btnLoadServices) btnLoadServices.style.display = 'none';
      if (inputServiceSearch) inputServiceSearch.style.display = 'none';

      // ========== DOCUMENTOS (QUOTE / DOC) ==========
      const btnGenerate = document.getElementById('btn-generate');
      if (btnGenerate) {
        if (typeof window.generateQuote === 'function') {
          btnGenerate.addEventListener('click', function(e) {
            e.preventDefault();
            
            try {
              window.generateQuote();
            } catch (error) {
              if (typeof window.showToast === 'function') {
                window.showToast('Erro ao gerar proposta: ' + error.message, 'error');
              } else {
                alert('Erro ao gerar proposta: ' + error.message);
              }
            }
          });
          
        } else {
          
        }
      } else {
        
      }

      // ========== WIZARD ==========
      if (typeof bindWizardNav === 'function') {
        bindWizardNav();
      }

      // ========== TABS: Wizard x Cadastro Cliente ==========
      const tabWizard = document.getElementById('tab-btn-wizard');
      const tabCadastro = document.getElementById('tab-btn-cadastro');
      const stepperEl = document.getElementById('stepper');
      const cadastroSection = document.getElementById('cadastro-cliente-section');

      function showWizardTab(){
        if (tabWizard) tabWizard.classList.add('active');
        if (tabCadastro) tabCadastro.classList.remove('active');

        if (stepperEl) {
          stepperEl.style.display = 'flex';
          stepperEl.style.visibility = 'visible';
        }
        if (cadastroSection) cadastroSection.style.display = 'none';

        if (typeof showStep === 'function') {
          showStep(typeof CURRENT_STEP === 'number' ? CURRENT_STEP : 0);
        }
      }

      function showCadastroTab(){
        if (tabCadastro) tabCadastro.classList.add('active');
        if (tabWizard)   tabWizard.classList.remove('active');

        if (stepperEl) stepperEl.style.display = 'none';

        var _stepIds = window.WIZARD_STEP_IDS || [0, 1, 2, 3, 4, 6];
        for (var _si = 0; _si < _stepIds.length; _si++){
          var el = document.getElementById('step-'+_stepIds[_si]);
          if(el) el.style.display = 'none';
        }

        if (cadastroSection) cadastroSection.style.display = 'block';
      }

      if (tabWizard) {
        tabWizard.addEventListener('click', showWizardTab);
      }
      if (tabCadastro) {
        tabCadastro.addEventListener('click', showCadastroTab);
      }

      // Inicial: Wizard aberto no Step 0 (Versão)
      showWizardTab();
      setTimeout(function() {
        if (typeof showStep === 'function') {
          showStep(0);
        }
      }, 100);

      // ========== CADASTRO DE CLIENTE ==========
      const btnCnpjConsultar = document.getElementById('btn-cnpj-consultar');
      const inputCadCnpj = document.getElementById('cad-cnpj');
      const btnCadSalvar = document.getElementById('btn-cad-salvar');
      const btnCadNovo   = document.getElementById('btn-cad-novo');
      const radioIsentoSim = document.getElementById('cad-isento-sim');
      const radioIsentoNao = document.getElementById('cad-isento-nao');

      if (btnCnpjConsultar && inputCadCnpj && typeof consultarCNPJPorGoverno === 'function') {
        btnCnpjConsultar.addEventListener('click', consultarCNPJPorGoverno);
        inputCadCnpj.addEventListener('keyup', function(e){
          if(e.key === 'Enter') consultarCNPJPorGoverno();
        });
      }

      if (btnCadSalvar && typeof salvarEmpresaNoCRM === 'function') {
        btnCadSalvar.addEventListener('click', salvarEmpresaNoCRM);
      }

      if (radioIsentoSim && typeof atualizarVisibilidadeIE === 'function') {
        radioIsentoSim.addEventListener('change', atualizarVisibilidadeIE);
      }
      if (radioIsentoNao && typeof atualizarVisibilidadeIE === 'function') {
        radioIsentoNao.addEventListener('change', atualizarVisibilidadeIE);
      }

      if (btnCadNovo && typeof resetCadastroEmpresaForm === 'function') {
        btnCadNovo.addEventListener('click', resetCadastroEmpresaForm);
      }

      if (typeof atualizarVisibilidadeIE === 'function') {
        atualizarVisibilidadeIE();
      }

      function getPanelConfigFetchUrl() {
        try {
          if (typeof window.APP_STATIC_ORIGIN === 'string' && window.APP_STATIC_ORIGIN.trim()) {
            return window.APP_STATIC_ORIGIN.replace(/\/$/, '') + '/api/panel/config';
          }
        } catch (e0) {}
        try {
          var m = document.querySelector('meta[name="app-static-origin"]');
          var c = m && m.getAttribute('content');
          if (c && String(c).trim()) return String(c).trim().replace(/\/$/, '') + '/api/panel/config';
        } catch (e1) {}
        return (typeof location !== 'undefined' && location.origin ? location.origin : '') + '/api/panel/config';
      }
      function applyPanelConfigToWindow(cfg) {
        if (cfg && cfg.productStep && typeof cfg.productStep === 'object') {
          window.PRODUCT_LOGIC_CONFIG = cfg.productStep;
          if (typeof cfg.productStep.excludeServicesFromProductTable === 'boolean') {
            window.EXCLUDE_SERVICES = cfg.productStep.excludeServicesFromProductTable;
          }
          if (typeof window.refreshProductTableAfterConfigChange === 'function') {
            window.refreshProductTableAfterConfigChange();
          }
        }
      }
      function refetchProductLogicConfigFromServer() {
        return fetch(getPanelConfigFetchUrl(), {
          cache: 'no-store',
          credentials: 'omit',
          mode: 'cors',
          headers: { Accept: 'application/json', 'ngrok-skip-browser-warning': '69420' },
        })
          .then(function (r) {
            return r.ok ? r.json() : null;
          })
          .then(applyPanelConfigToWindow)
          .catch(function () {});
      }
      window.refetchProductLogicConfigFromServer = refetchProductLogicConfigFromServer;
      try {
        window.addEventListener('storage', function (e) {
          if (e.key === 'interatell-panel-config-saved' && e.newValue) {
            refetchProductLogicConfigFromServer();
          }
        });
      } catch (e2) {}

    } catch (e) {
      
      const status = document.getElementById('status-bar');
      if (status) {
        status.innerText = 'Erro na inicialização do app: ' + e.message;
      }
    }
  }

  // Se estiver dentro do Bitrix, usa BX24.init; senão, roda no DOMContentLoaded
  if (typeof BX24 !== 'undefined' && BX24.init) {
    BX24.init(appInit);
  } else {
    document.addEventListener('DOMContentLoaded', appInit);
  }

})();
