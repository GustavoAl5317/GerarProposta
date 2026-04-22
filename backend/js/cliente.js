// js/steps/step1-deal-client.js
/**
 * Este arquivo depende de:
 * - window.COMPANY_CUSTOM_FIELDS (ex: { CNPJ:'UF_...', IE:'UF_...' })
 * - helpers: setText(id, value)
 * - opcional: updateClienteResumo(), updateReviewClientBlock(), updateReview()
 *
 * Regras implementadas:
 * - REGRA INVERTIDA (única fonte de verdade):
 *    IE preenchida  => cliente NÃO é isento
 *    IE vazia       => cliente É isento
 *
 * - UI:
 *    #cli-empresa-ie  => mostra SOMENTE a IE (número) se existir; senão "—"
 *    #cli-isento      => mostra "Cliente isento" ou "Cliente não é isento"
 */

(function () {
  // =========================
  // Estado inicial do Step
  // =========================
  function resetClientEntities() {
    window.COMPANY_DATA = null;
    window.CONTACT_DATA = null;

    window.CLIENT_OPTIONS = {
      faturamentoUF: "SP",
      isentoICMS: false,
      hasProducts: true,
      hasServices: true,
    };
  }

  // =========================
  // Utils
  // =========================
  function normStr(v) {
    return (v ?? "").toString().trim();
  }

  function guessUFFromCompany(company) {
    const ufGuess = "";
    if (!ufGuess) return "SP";

    // Alguns Bitrix trazem "São Paulo" no ADDRESS_REGION
    if (ufGuess === "SP" || ufGuess.includes("SÃO PAULO") || ufGuess.includes("SAO PAULO")) {
      return "SP";
    }
    return ufGuess.slice(0, 2);
  }

  function hasCompanyIEFieldMapping() {
    return !!(window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.IE);
  }

  function hasCompanyCNPJFieldMapping() {
    return !!(window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.CNPJ);
  }

  /** Mesmo UF pode estar preenchido no negócio (deal) em alguns portais — usa como fallback. */
  function getContatoEmpresaDealFallback() {
    const fieldName = window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.CONTATO_EMPRESA;
    if (!fieldName || !window.SELECTED_DEAL) return "";
    const raw = window.SELECTED_DEAL[fieldName];
    if (raw === undefined || raw === null || raw === "") return "";
    return getContatoEmpresa({ [fieldName]: raw });
  }

  function getContatoEmpresa(company) {
    if (!company) return "";
    const fieldName = window.COMPANY_CUSTOM_FIELDS && window.COMPANY_CUSTOM_FIELDS.CONTATO_EMPRESA;
    if (!fieldName) return "";
    const raw = company[fieldName];
    if (raw === null || raw === undefined) return "";
    if (typeof window.unwrapBxValue === "function") {
      const u = normStr(window.unwrapBxValue(raw));
      if (u) return u;
    }
    if (typeof raw === "string" || typeof raw === "number") return normStr(raw);
    if (typeof raw === "object" && !Array.isArray(raw)) {
      if (raw.FORMATTED_VALUE != null && String(raw.FORMATTED_VALUE).trim() !== "") {
        return normStr(raw.FORMATTED_VALUE);
      }
      if ("VALUE" in raw) return normStr(raw.VALUE);
      if ("value" in raw) return normStr(raw.value);
    }
    if (Array.isArray(raw) && raw.length > 0) {
      const first = raw[0];
      if (typeof first === "string" || typeof first === "number") return normStr(first);
      if (typeof first === "object" && first && ("VALUE" in first || "value" in first)) {
        return normStr(first.VALUE || first.value);
      }
    }
    return "";
  }

  function getIE(company) {
    if (!company) return "";
    if (!hasCompanyIEFieldMapping()) return "";

    const fieldName = window.COMPANY_CUSTOM_FIELDS.IE;
    const raw = company[fieldName];

    if (raw === null || raw === undefined) return "";

    // Mesma normalização que produtos/serviços (objeto { value, valueId }, array, etc.)
    if (typeof window.unwrapBxValue === "function") {
      const u = normStr(window.unwrapBxValue(raw));
      if (u) return u;
    }

    if (typeof raw === "string" || typeof raw === "number") return normStr(raw);
    if (typeof raw === "object" && !Array.isArray(raw)) {
      if (raw.FORMATTED_VALUE != null && String(raw.FORMATTED_VALUE).trim() !== "") {
        return normStr(raw.FORMATTED_VALUE);
      }
      if ("VALUE" in raw) return normStr(raw.VALUE);
      if ("value" in raw) return normStr(raw.value);
    }
    if (Array.isArray(raw) && raw.length > 0) {
      const first = raw[0];
      if (typeof first === "string" || typeof first === "number") return normStr(first);
      if (typeof first === "object" && first && ("VALUE" in first || "value" in first)) {
        return normStr(first.VALUE || first.value);
      }
    }

    return "";
  }

  function getCNPJ(company) {
    if (!company) {
      return "";
    }
    if (!hasCompanyCNPJFieldMapping()) {
      return "";
    }
    
    const fieldName = window.COMPANY_CUSTOM_FIELDS.CNPJ;
    const raw = company[fieldName];
    
    if (typeof raw === 'object' && raw !== null) {
    }
    
    // Lidar com diferentes formatos do Bitrix24
    if (raw === null || raw === undefined || raw === "") {
      
      // Tentar buscar em outros campos possíveis do objeto company
      const possibleFields = [
        'CNPJ',
        'cnpj',
        'CNPJ_RAW',
        'VAT_ID',
        'RQ_VAT_ID',
        'UF_CRM_CNPJ',
        'UF_CRM_62C328883F39D'
      ];
      
      for (const field of possibleFields) {
        if (company[field] && company[field] !== "" && company[field] !== null) {
          const altCnpj = String(company[field]).replace(/\D/g, '');
          if (altCnpj.length === 14) {
            // Atualizar o campo customizado no COMPANY_DATA para uso futuro
            if (window.COMPANY_DATA && window.COMPANY_CUSTOM_FIELDS?.CNPJ) {
              window.COMPANY_DATA[window.COMPANY_CUSTOM_FIELDS.CNPJ] = altCnpj;
            }
            return altCnpj;
          }
        }
      }
      
      // Se não encontrou em campos diretos, o CNPJ já deve ter sido buscado via Requisites
      // e adicionado ao COMPANY_DATA pela função fetchCompanyCNPJFromRequisite
      // Tentar novamente após um pequeno delay para dar tempo da busca assíncrona
      
      // Retornar vazio por enquanto - a função fetchCompanyCNPJFromRequisite já atualiza o COMPANY_DATA
      return "";
    }
    
    let cnpjValue = "";
    
    if (typeof raw === 'string' || typeof raw === 'number') {
      cnpjValue = normStr(raw);
    } else if (typeof raw === 'object') {
      if ('VALUE' in raw) {
        cnpjValue = normStr(raw.VALUE);
      } else if ('value' in raw) {
        cnpjValue = normStr(raw.value);
      } else if (Array.isArray(raw) && raw.length > 0) {
        const first = raw[0];
        if (typeof first === 'string' || typeof first === 'number') {
          cnpjValue = normStr(first);
        } else if (typeof first === 'object' && ('VALUE' in first || 'value' in first)) {
          cnpjValue = normStr(first.VALUE || first.value);
        }
      } else {
        // Tentar converter objeto para string
        const objStr = JSON.stringify(raw);
        cnpjValue = normStr(objStr);
      }
    }
    
    // Remover formatação (pontos, barras, traços) para manter apenas números
    const cnpjClean = cnpjValue.replace(/\D/g, '');
    
    
    return cnpjClean || "";
  }

  /**
   * REGRA (invertida):
   * - Se IE preenchida -> NÃO isento
   * - Se IE vazia/ausente -> ISENTO
   */
  function isEmpresaIsentaICMS(company) {
    if (!company) return true;

    // Se não tiver mapeamento do campo IE, assume isento (para não marcar errado)
    if (!hasCompanyIEFieldMapping()) return true;

    const ie = getIE(company);

    // IE preenchida => NÃO isento
    // IE vazia => isento
    return ie === "";
  }

  function applyUnifiedCNPJ(cnpj) {
    const c = (cnpj || "").toString().replace(/\D/g, "");
  
    window.CLIENT_OPTIONS.cnpj = c;
    window.CLIENT_OPTIONS.CNPJ = c;
  
    window.CLIENT_OPTIONS.cnpjFaturamento = c;
    window.CLIENT_OPTIONS.cnpjEntrega = c;
  
    window.CLIENT_OPTIONS.faturamentoCNPJ = c;
    window.CLIENT_OPTIONS.entregaCNPJ = c;
  
    return c;
  }
  

  // =========================
  // Prefill de opções do cliente
  // =========================
  function prefillClientOptionsFromCompany(company) {
    if (!company) return;

    // UF
    window.CLIENT_OPTIONS.faturamentoUF = guessUFFromCompany(company);

    // Preencher dados adicionais para o step 5
    const uf = guessUFFromCompany(company);
    const cidade = normStr(company.ADDRESS_CITY);
    
    window.CLIENT_OPTIONS.uf = uf;
    window.CLIENT_OPTIONS.cidade = cidade;
    window.CLIENT_OPTIONS.cidadeUF = cidade && uf ? `${cidade} / ${uf}` : (uf ? `— / ${uf}` : '—');
    
       // CNPJ e IE — empresa tem prioridade; campo do negócio complementa; não apagar IE já resolvida (enum/async) ao reabrir passo.
    const ieCompany = getIE(company);
    let ieDealSync = "";
    const dealIeUf =
      (window.DEAL_CLIENT_IE_UF && String(window.DEAL_CLIENT_IE_UF).trim()) || "";
    if (dealIeUf && window.SELECTED_DEAL) {
      const rawDealIe = window.SELECTED_DEAL[dealIeUf];
      if (typeof window.extractDealUserFieldScalar === "function") {
        ieDealSync = normStr(window.extractDealUserFieldScalar(rawDealIe));
      }
      if (!ieDealSync && typeof window.dealUserFieldEnumId === "function") {
        ieDealSync = normStr(window.dealUserFieldEnumId(rawDealIe));
      }
    }
    const coPrev = normStr(
      (window.CLIENT_OPTIONS && (window.CLIENT_OPTIONS.IE || window.CLIENT_OPTIONS.ie)) || ""
    );
    const ie = ieCompany || coPrev || ieDealSync;

    const cnpjRaw = getCNPJ(company);
    applyUnifiedCNPJ(cnpjRaw);

    window.CLIENT_OPTIONS.ie = ie;
    window.CLIENT_OPTIONS.IE = ie;
    // Isenção ICMS: mesma regra do resumo do passo 2 (IE vazia => isento), após unir empresa + negócio
    window.CLIENT_OPTIONS.isentoICMS = normStr(ie) === "";

    const contatoEmp = getContatoEmpresa(company) || getContatoEmpresaDealFallback();
    window.CLIENT_OPTIONS.contatoEmpresa = contatoEmp;
    window.CLIENT_OPTIONS.CONTATO_EMPRESA = contatoEmp;
  }

  // =========================
  // Preencher resumo de cliente (Empresa + Contato)
  // =========================
  function preencherResumoClienteFromEntities(company, contact) {
    // ---------- EMPRESA ----------
    if (company) {
      const razao = company.TITLE || "";
      const fantasia = company.COMPANY_TITLE || "";

      
      const cnpj = applyUnifiedCNPJ(getCNPJ(company));

      var coOpt = window.CLIENT_OPTIONS || {};
      var ieVal = normStr(coOpt.ie) || normStr(coOpt.IE) || getIE(company);

      // regra única (invertida)
      const isentoFlag = (ieVal === "");


      // Campos do Step 2
      setText("cli-empresa-razao", razao || "—");
      setText("cli-empresa-fantasia", fantasia || "—"); // caso exista no HTML (se não existir, setText deve ignorar)
      
      // Formatar CNPJ para exibição (se tiver 14 dígitos)
      let cnpjFormatado = cnpj || "—";
      if (cnpj && cnpj.length === 14 && /^\d+$/.test(cnpj)) {
        cnpjFormatado = cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
      }
      
      setText("cli-empresa-cnpj", cnpjFormatado);

      // IE: mostra apenas o valor se existir
      // (não coloca "Isento..." aqui para não conflitar com o campo de Isenção)
      setText("cli-empresa-ie", ieVal || "—");

      // Isenção ICMS: status
      setText("cli-isento", isentoFlag ? "Cliente isento" : "Cliente não é isento");

      const contatoEmpresaVal = getContatoEmpresa(company) || getContatoEmpresaDealFallback();
      setText("cli-contato-empresa", contatoEmpresaVal || "—");
      window.CLIENT_OPTIONS.contatoEmpresa = contatoEmpresaVal;
      window.CLIENT_OPTIONS.CONTATO_EMPRESA = contatoEmpresaVal;

      // Atualiza opções globais
      window.CLIENT_OPTIONS.faturamentoUF = guessUFFromCompany(company);
      window.CLIENT_OPTIONS.isentoICMS = isentoFlag;
    } else {
      // fallback
      setText("cli-empresa-razao", "—");
      setText("cli-empresa-fantasia", "—");
      setText("cli-empresa-cnpj", "—");
      setText("cli-empresa-ie", "—");
      setText("cli-isento", "—");
      const dealContato = getContatoEmpresaDealFallback();
      setText("cli-contato-empresa", dealContato || "—");
      if (window.CLIENT_OPTIONS) {
        window.CLIENT_OPTIONS.contatoEmpresa = dealContato;
        window.CLIENT_OPTIONS.CONTATO_EMPRESA = dealContato;
      }
    }

    // ---------- CONTATO ----------
    if (contact) {
      const nome = [contact.NAME, contact.LAST_NAME].filter(Boolean).join(" ");

      let email = "";
      if (contact.EMAIL && contact.EMAIL[0] && contact.EMAIL[0].VALUE) email = contact.EMAIL[0].VALUE;

      let phone = "";
      if (contact.PHONE && contact.PHONE[0] && contact.PHONE[0].VALUE) phone = contact.PHONE[0].VALUE;

      setText("cli-contato-nome", nome || "—");
      setText("cli-contato-contato", [email, phone].filter(Boolean).join(" / ") || "—");
    } else {
      setText("cli-contato-nome", "—");
      setText("cli-contato-contato", "—");
    }

    // Hooks de atualização (mantém compatibilidade)
    if (typeof updateClienteResumo === "function") updateClienteResumo();
    if (typeof updateReviewClientBlock === "function") updateReviewClientBlock();
    else if (typeof updateReview === "function") updateReview();
  }

  // =========================
  // Expor no escopo global  seu projeto usa)
  // =========================
  window.resetClientEntities = resetClientEntities;
  window.prefillClientOptionsFromCompany = prefillClientOptionsFromCompany;
  window.preencherResumoClienteFromEntities = preencherResumoClienteFromEntities;
  
  // Expor funções auxiliares para extração de CNPJ e IE
  window.getCNPJ = getCNPJ;
  window.getIE = getIE;
  window.getContatoEmpresa = getContatoEmpresa;

  // opcional (ajuda em outros steps)
  window.isEmpresaIsentaICMS = isEmpresaIsentaICMS;
})();
