// js/fornecedor.js
/**
 * Gerencia a etapa de seleção e consulta de fornecedor (distribuidor)
 * Consulta CNPJ via API do Hub do Desenvolvedor (através do backend) e armazena dados
 */

(function () {
  'use strict';

  // Estado global do fornecedor
  window.FORNECEDOR_DATA = window.FORNECEDOR_DATA || null;

  /** Logs de diagnóstico (parâmetros vindos do negócio / enum). Desative com window.DEBUG_FORNECEDOR_LOGS = false */
  function logFornecedor(tag, payload) {
    if (window.DEBUG_FORNECEDOR_LOGS === false) return;
    try {
      console.info('[FORNECEDOR]', tag, payload);
    } catch (e) { /* IE / restrições */ }
  }

  // Helper simples para escapar HTML ao montar múltiplas linhas
  function esc(str) {
    const s = String(str == null ? '' : str);
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Cache de enumerações de campos do Deal (para evitar múltiplas chamadas)
  window.DEAL_FIELDS_CACHE = window.DEAL_FIELDS_CACHE || null;
  window.DEAL_ENUM_CACHE = window.DEAL_ENUM_CACHE || {};
  /** Enquanto crm.deal.fields está em voo, novos callbacks esperam — evita resolver enum com fields=null no primeiro clique. */
  var dealFieldsWaiters = [];

  /**
   * Formata CNPJ para exibição
   */
  function formatCNPJ(cnpj) {
    const clean = sanitizeCNPJ(cnpj);
    if (clean.length !== 14) return cnpj;
    return clean.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }

  /**
   * Busca a definição dos campos do Deal via crm.deal.fields
   * Implementa cache para evitar múltiplas chamadas
   */
  function buscarDefinicaoCamposDeal(callback) {
    if (window.DEAL_FIELDS_CACHE) {
      callback(window.DEAL_FIELDS_CACHE);
      return;
    }

    dealFieldsWaiters.push(callback);
    if (dealFieldsWaiters.length > 1) {
      return;
    }

    BX24.callMethod(
      "crm.deal.fields",
      {},
      function (res) {
        const fields = res.error() ? null : res.data();
        if (fields) {
          window.DEAL_FIELDS_CACHE = fields;
        }
        const wait = dealFieldsWaiters.slice();
        dealFieldsWaiters.length = 0;
        wait.forEach(function (cb) {
          cb(fields);
        });
      }
    );
  }

  /**
   * crm.deal.fields devolve enumeration.items às vezes como array, às vezes como objeto { "251": { ID, VALUE } }.
   */
  function enumerationItemsToArray(items) {
    if (items == null) return [];
    if (Array.isArray(items)) return items;
    if (typeof items === "object") {
      return Object.keys(items)
        .map(function (k) {
          return items[k];
        })
        .filter(function (x) {
          return x != null;
        });
    }
    return [];
  }

  /**
   * Traduz ID de enumeração para o texto (VALUE) correspondente
   * @param {string|number} enumId - ID da opção selecionada
   * @param {string} fieldCode - Código do campo (ex: UF_CRM_1769020771)
   * @param {function} callback - Callback com o texto traduzido
   */
  function traduzirEnumParaTexto(enumId, fieldCode, callback) {
    // Converter ID para string para comparação
    const enumIdStr = String(enumId);
    
    // Verificar cache específico deste campo
    const cacheKey = `${fieldCode}_${enumIdStr}`;
    if (window.DEAL_ENUM_CACHE[cacheKey]) {
      callback(window.DEAL_ENUM_CACHE[cacheKey]);
      return;
    }

    // Buscar definição dos campos
    buscarDefinicaoCamposDeal(function (fields) {
      if (!fields) {
        callback(enumIdStr);
        return;
      }

      // Procurar o campo específico
      const field = fields[fieldCode];
      if (!field) {
        callback(enumIdStr);
        return;
      }

      const itemsArr = enumerationItemsToArray(field.items);
      if (!itemsArr.length) {
        callback(enumIdStr);
        return;
      }

      // Procurar o item com ID correspondente
      const item = itemsArr.find(function (it) {
        if (!it) return false;
        const id = it.ID != null ? it.ID : it.id;
        const xml = it.XML_ID != null ? it.XML_ID : it.xmlId;
        return (
          String(id) === enumIdStr ||
          String(xml) === enumIdStr ||
          String(it.VALUE_ID) === enumIdStr ||
          String(it.valueId) === enumIdStr
        );
      });

      if (!item) {
        callback(enumIdStr);
        return;
      }

      // Extrair o VALUE (texto exibido)
      const texto = item.VALUE || item.value || item.NAME || item.name || enumIdStr;
      const textoStr = String(texto);

      // Armazenar no cache
      window.DEAL_ENUM_CACHE[cacheKey] = textoStr;

      callback(textoStr);
    });
  }

  /**
   * Busca dados do fornecedor do campo customizado do Deal
   * Agora usa UF_CRM_1770230711 (pode ser múltiplo). Mantém UF_CRM_1769020771 como fallback.
   * Traduz IDs de enumeração para os textos (VALUE) correspondentes.
   */
  function buscarFornecedorDoDeal() {
    const statusEl = document.getElementById('fornecedor-status');
    const dadosEl = document.getElementById('fornecedor-dados');
    
    if (!dadosEl) {
      return;
    }

    if (!window.SELECTED_DEAL || !window.SELECTED_DEAL.ID) {
      dadosEl.textContent = '—';
      window.FORNECEDOR_DATA = null;
      logFornecedor('buscar: sem negócio selecionado', { SELECTED_DEAL: window.SELECTED_DEAL });
      return;
    }


    // Buscar o campo customizado do Deal (campo de enumeração)
    // Preferir o novo campo UF_CRM_1770230711; usar UF_CRM_1769020771 como fallback.
    const fornecedorField = window.SELECTED_DEAL.UF_CRM_1770230711 !== undefined && window.SELECTED_DEAL.UF_CRM_1770230711 !== null
      ? window.SELECTED_DEAL.UF_CRM_1770230711
      : window.SELECTED_DEAL.UF_CRM_1769020771;
    const FIELD_CODE = window.SELECTED_DEAL.UF_CRM_1770230711 !== undefined && window.SELECTED_DEAL.UF_CRM_1770230711 !== null
      ? 'UF_CRM_1770230711'
      : 'UF_CRM_1769020771';
    
    
    if (!fornecedorField && fornecedorField !== 0) {
      dadosEl.textContent = '—';
      window.FORNECEDOR_DATA = null;
      logFornecedor('buscar: campo fornecedor vazio no deal', {
        dealId: window.SELECTED_DEAL.ID,
        FIELD_CODE: FIELD_CODE,
        UF_CRM_1770230711: window.SELECTED_DEAL.UF_CRM_1770230711,
        UF_CRM_1769020771: window.SELECTED_DEAL.UF_CRM_1769020771,
      });
      return;
    }

    logFornecedor('buscar: bruto no negócio', {
      dealId: window.SELECTED_DEAL.ID,
      FIELD_CODE: FIELD_CODE,
      raw: fornecedorField,
    });

    // Extrair IDs da enumeração (pode vir como único valor ou array de valores)
    const enumIds = [];
    
    if (typeof fornecedorField === 'string' || typeof fornecedorField === 'number') {
      enumIds.push(fornecedorField);
    } else if (Array.isArray(fornecedorField)) {
      fornecedorField.forEach(function (item) {
        if (typeof item === 'string' || typeof item === 'number') {
          enumIds.push(item);
        } else if (item && typeof item === 'object') {
          const idVal = item.ID || item.id || item.VALUE || item.value;
          if (idVal !== undefined && idVal !== null) enumIds.push(idVal);
        }
      });
    } else if (fornecedorField && typeof fornecedorField === 'object') {
      const idVal = fornecedorField.ID || fornecedorField.id || fornecedorField.VALUE || fornecedorField.value;
      if (idVal !== undefined && idVal !== null) enumIds.push(idVal);
    }
    
    if (!enumIds.length) {
      dadosEl.textContent = '—';
      window.FORNECEDOR_DATA = null;
      logFornecedor('buscar: não extraiu IDs de enum', { raw: fornecedorField, FIELD_CODE: FIELD_CODE });
      return;
    }
    
    
    // Traduzir todos os IDs para texto usando crm.deal.fields
    const textos = [];
    let remaining = enumIds.length;
    
    enumIds.forEach(function (enumId, idx) {
      traduzirEnumParaTexto(enumId, FIELD_CODE, function (textoTraduzido) {
        textos[idx] = textoTraduzido;
        remaining--;
        
        if (remaining <= 0) {
          const validTexts = textos.filter(Boolean);
          const joined = validTexts.join(' / ') || '—';
          
          // Armazenar o valor bruto e traduzido
          window.FORNECEDOR_DATA = {
            raw: fornecedorField,
            enumIds: enumIds,
            displays: textos,
            display: joined
          };

          logFornecedor('dados consolidados (enum → texto)', {
            dealId: window.SELECTED_DEAL && window.SELECTED_DEAL.ID,
            FIELD_CODE: FIELD_CODE,
            enumIds: enumIds.slice(),
            displays: textos.slice(),
            display: joined,
            nota:
              'Lista 55 espera cnpj/ie/razao em FORNECEDOR_DATA; só há display se não houver consulta CNPJ — veja log ao gravar lista.',
          });
          if (typeof window.propostaFlowLog === 'function') {
            window.propostaFlowLog('fornecedor:apos_enum', {
              dealId: window.SELECTED_DEAL && window.SELECTED_DEAL.ID,
              FIELD_CODE: FIELD_CODE,
              enumIds: enumIds.slice(),
              displays: textos.slice(),
              display: joined,
            });
          }
          
          // Exibir cada fornecedor em uma linha separada
          if (validTexts.length) {
            dadosEl.innerHTML = validTexts.map(esc).join('<br>');
          } else {
            dadosEl.textContent = '—';
          }
        }
      });
    });
  }

  /**
   * Consulta CNPJ do fornecedor (distribuidor) via API do Hub do Desenvolvedor
   * @deprecated Agora usa buscarFornecedorDoDeal() que busca do campo customizado
   */
  function consultarFornecedorCNPJ() {
    // Redirecionar para buscar do Deal
    buscarFornecedorDoDeal();
  }

  /**
   * Preenche os campos da interface com os dados do fornecedor
   * @deprecated Agora apenas exibe o valor bruto do campo
   */
  function preencherDadosFornecedor(data) {
    // Função mantida para compatibilidade, mas não é mais usada
    // O valor é exibido diretamente em buscarFornecedorDoDeal()
  }

  /**
   * Limpa os dados do fornecedor
   */
  function limparFornecedor() {
    logFornecedor('limpar', {});
    window.FORNECEDOR_DATA = null;
    const statusEl = document.getElementById('fornecedor-status');
    const dadosEl = document.getElementById('fornecedor-dados');
    
    if (statusEl) statusEl.innerText = '';
    if (dadosEl) dadosEl.textContent = '—';
  }

  /**
   * Inicializa eventos do formulário de fornecedor
   * (Não há mais botão, então não precisa inicializar eventos)
   */
  function initFornecedorEvents() {
    // Função mantida para compatibilidade, mas não há mais eventos para inicializar
  }

  // Inicializar quando o DOM estiver pronto
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFornecedorEvents);
  } else {
    initFornecedorEvents();
  }

  // Exportar funções globais se necessário
  window.consultarFornecedorCNPJ = consultarFornecedorCNPJ;
  window.buscarFornecedorDoDeal = buscarFornecedorDoDeal;
  window.limparFornecedor = limparFornecedor;
  window.preencherDadosFornecedor = preencherDadosFornecedor;
  window.buscarDefinicaoCamposDeal = buscarDefinicaoCamposDeal;
  window.traduzirEnumParaTexto = traduzirEnumParaTexto;

})();



