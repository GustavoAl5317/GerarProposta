// js/clientForm.js

// 🔹 ID da empresa já existente (modo atualização)
let EXISTING_COMPANY_ID = null;

function aplicarCnpjUnicoNoClientOptions(cnpjRaw) {
  const c = (cnpjRaw || '').toString().replace(/\D/g, '');
  if (!c) return;
  const opts =
    typeof window.CLIENT_OPTIONS === 'object' && window.CLIENT_OPTIONS !== null
      ? window.CLIENT_OPTIONS
      : typeof CLIENT_OPTIONS === 'object' && CLIENT_OPTIONS !== null
        ? CLIENT_OPTIONS
        : null;
  if (!opts) return;
  opts.cnpj = c;
  opts.CNPJ = c;
  opts.cnpjFaturamento = c;
  opts.cnpjEntrega = c;
  opts.faturamentoCNPJ = c;
  opts.entregaCNPJ = c;
}

function preencherCadastroEmpresaFromBitrix(company){
  if(!company) return;

  // Usar funções auxiliares para extrair CNPJ e IE (lidam com diferentes formatos do Bitrix24)
  let cnpj = '';
  let ie = '';
  
  // Tentar usar as funções auxiliares se existirem
  if (typeof window.getCNPJ === 'function') {
    cnpj = window.getCNPJ(company);
    aplicarCnpjUnicoNoClientOptions(cnpj);

  } else if (typeof getCNPJ === 'function') {
    cnpj = getCNPJ(company);
  } else {
    // Fallback: extração manual
    if (COMPANY_CUSTOM_FIELDS.CNPJ) {
      const cnpjField = company[COMPANY_CUSTOM_FIELDS.CNPJ];
      if (cnpjField) {
        if (typeof cnpjField === 'string' || typeof cnpjField === 'number') {
          cnpj = String(cnpjField).replace(/\D/g, '');
        } else if (typeof cnpjField === 'object') {
          if ('VALUE' in cnpjField) {
            cnpj = String(cnpjField.VALUE || '').replace(/\D/g, '');
          } else if ('value' in cnpjField) {
            cnpj = String(cnpjField.value || '').replace(/\D/g, '');
          } else if (Array.isArray(cnpjField) && cnpjField.length > 0) {
            const first = cnpjField[0];
            if (typeof first === 'string' || typeof first === 'number') {
              cnpj = String(first).replace(/\D/g, '');
            } else if (typeof first === 'object' && ('VALUE' in first || 'value' in first)) {
              cnpj = String(first.VALUE || first.value || '').replace(/\D/g, '');
            }
          }
        }
      }
    }
  }
  
  aplicarCnpjUnicoNoClientOptions(cnpj);

  // Formatar CNPJ para exibição (se tiver 14 dígitos)
  let cnpjFormatado = cnpj;
  if (cnpj && cnpj.length === 14 && /^\d+$/.test(cnpj)) {
    cnpjFormatado = cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  
  const cnpjEl = document.getElementById('cad-cnpj');
  if (cnpjEl) {
    cnpjEl.value = cnpjFormatado || '';
  }

  // Extrair IE usando função auxiliar se existir
  if (typeof window.getIE === 'function') {
    ie = window.getIE(company);
  } else if (typeof getIE === 'function') {
    ie = getIE(company);
  } else {
    // Fallback: extração manual
    if (COMPANY_CUSTOM_FIELDS.IE) {
      const ieField = company[COMPANY_CUSTOM_FIELDS.IE];
      if (ieField) {
        if (typeof ieField === 'string' || typeof ieField === 'number') {
          ie = String(ieField).trim();
        } else if (typeof ieField === 'object') {
          if ('VALUE' in ieField) {
            ie = String(ieField.VALUE || '').trim();
          } else if ('value' in ieField) {
            ie = String(ieField.value || '').trim();
          } else if (Array.isArray(ieField) && ieField.length > 0) {
            const first = ieField[0];
            if (typeof first === 'string' || typeof first === 'number') {
              ie = String(first).trim();
            } else if (typeof first === 'object' && ('VALUE' in first || 'value' in first)) {
              ie = String(first.VALUE || first.value || '').trim();
            }
          }
        }
      }
    }
  }
  
  const ieEl = document.getElementById('cad-ie');
  if (ieEl) {
    ieEl.value = ie || '';
  }

  document.getElementById('cad-razao').value    = company.TITLE || '';
  document.getElementById('cad-fantasia').value = company.COMPANY_TITLE || '';

  document.getElementById('cad-cep').value        = company.ADDRESS_POSTAL_CODE || '';
  document.getElementById('cad-logradouro').value = company.ADDRESS || '';
  document.getElementById('cad-numero').value     = '';
  document.getElementById('cad-bairro').value     = company.ADDRESS_PROVINCE || '';
  document.getElementById('cad-cidade').value     = company.ADDRESS_CITY || '';
  document.getElementById('cad-uf').value         = (company.ADDRESS_REGION || '').toUpperCase();

  const isento = COMPANY_ISENTO_FIELDS.some(function(f){
    return company[f] === 'Y' || company[f] === true || company[f] === '1';
  });

  if (isento){
    document.getElementById('cad-isento-sim').checked = true;
    document.getElementById('cad-isento-nao').checked = false;
  } else {
    document.getElementById('cad-isento-sim').checked = false;
    document.getElementById('cad-isento-nao').checked = true;
  }

  // atualiza visibilidade IE + confirmação e flag global
  atualizarVisibilidadeIE();

  // reflete no CLIENT_OPTIONS, se existir
  if (typeof CLIENT_OPTIONS === 'object' && CLIENT_OPTIONS !== null){
    CLIENT_OPTIONS.isentoICMS = !!isento;
  }
  
  
}

function setCadastroSomenteLeitura(flag){
  const ids = [
    'cad-cnpj','cad-razao','cad-fantasia',
    'cad-cep','cad-logradouro','cad-numero',
    'cad-bairro','cad-cidade','cad-uf','cad-ie'
  ];

  ids.forEach(function(id){
    const el = document.getElementById(id);
    if(!el) return;

    if (el.tagName === 'SELECT'){
      el.disabled = flag;
    } else {
      el.readOnly = flag;
    }
  });

  const r1 = document.getElementById('cad-isento-sim');
  const r2 = document.getElementById('cad-isento-nao');
  if (r1) r1.disabled = flag;
  if (r2) r2.disabled = flag;

  const btnCnpj   = document.getElementById('btn-cnpj-consultar');
  const btnSalvar = document.getElementById('btn-cad-salvar');

  if (btnCnpj)   btnCnpj.style.display   = flag ? 'none' : 'inline-flex';
  if (btnSalvar) btnSalvar.style.display = flag ? 'none' : 'inline-flex';
}

function preencherCadastroEmpresaFromGov(data){
  aplicarCnpjUnicoNoClientOptions(data.cnpj);

  // Preencher CNPJ se disponível (formatado)
  if (data.cnpj) {
    let cnpjFormatado = data.cnpj;
    // Se for apenas números, formatar
    if (cnpjFormatado.length === 14 && /^\d+$/.test(cnpjFormatado)) {
      cnpjFormatado = cnpjFormatado.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    }
    aplicarCnpjUnicoNoClientOptions(data.cnpj);

    const cnpjEl = document.getElementById('cad-cnpj');
    if (cnpjEl) cnpjEl.value = cnpjFormatado;
  }
  
  document.getElementById('cad-razao').value      = data.razao_social || data.nome || '';
  document.getElementById('cad-fantasia').value   = data.nome_fantasia || '';
  document.getElementById('cad-cep').value        = data.cep || '';
  document.getElementById('cad-logradouro').value = data.logradouro || '';
  document.getElementById('cad-numero').value     = data.numero || '';
  document.getElementById('cad-bairro').value     = data.bairro || '';
  document.getElementById('cad-cidade').value     = data.municipio || data.cidade || '';
  document.getElementById('cad-uf').value         = (data.uf || '').toUpperCase();

  if (data.ie){
    document.getElementById('cad-ie').value = data.ie;
  } else {
    document.getElementById('cad-ie').value = '';
  }

  // IE pode ter vindo preenchida -> atualiza visibilidade e confirmação
  atualizarVisibilidadeIE();

  const statusEl = document.getElementById('cadastro-status');
  if (statusEl) {
    statusEl.style.color = '#1e9407ff';
    statusEl.innerText = 'Dados Gerados';
  }
}

// =========================
// CNPJ via API pública (CNPJ.ws)
// =========================
function consultarCnpjPublicApi(cnpj, cb) {
  const baseUrl = window.PUBLIC_CNPJ_API_URL || 'https://publica.cnpj.ws/cnpj';
  const url = baseUrl.replace(/\/+$/, '') + '/' + sanitizeCNPJ(cnpj);

  
  
  

  const xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.setRequestHeader('Accept', 'application/json');
  xhr.timeout = 30000;

  xhr.onreadystatechange = function () {
    if (xhr.readyState !== 4) return;
    if (xhr.status >= 200 && xhr.status < 300) {
      try {
        const json = JSON.parse(xhr.responseText);
        cb(null, json);
      } catch (e) {
        cb('Erro ao parsear JSON da API pública: ' + e.message);
      }
    } else {
      cb('HTTP ' + xhr.status + ' na API pública: ' + (xhr.responseText || 'Sem resposta'));
    }
  };

  xhr.onerror = function () {
    cb('Erro de rede ao chamar API pública de CNPJ.');
  };
  xhr.ontimeout = function () {
    cb('Timeout ao chamar API pública de CNPJ.');
  };

  xhr.send();
}

// Converte resposta da CNPJ.ws para o formato esperado em preencherCadastroEmpresaFromGov
function mapCnpjWsToGovFormat(json) {
  if (!json || !json.estabelecimento) return {};
  const est = json.estabelecimento || {};

  let ie = '';
  if (Array.isArray(est.inscricoes_estaduais) && est.inscricoes_estaduais.length) {
    const ieAtiva = est.inscricoes_estaduais.find(i => i && i.ativo) || est.inscricoes_estaduais[0];
    if (ieAtiva && ieAtiva.inscricao_estadual) {
      ie = String(ieAtiva.inscricao_estadual).trim();
    }
  }

  const logradouroBase = (est.tipo_logradouro ? est.tipo_logradouro + ' ' : '') + (est.logradouro || '');

  return {
    cnpj: est.cnpj || json.cnpj_raiz || '',
    razao_social: json.razao_social || '',
    nome_fantasia: est.nome_fantasia || '',
    cep: est.cep || '',
    logradouro: logradouroBase.trim(),
    numero: est.numero || '',
    bairro: est.bairro || '',
    municipio: (est.cidade && est.cidade.nome) || '',
    cidade: (est.cidade && est.cidade.nome) || '',
    uf: (est.estado && est.estado.sigla) || '',
    ie: ie
  };
}

function consultarCNPJPorGoverno(){
  const statusEl = document.getElementById('cadastro-status');
  const cnpjRaw = document.getElementById('cad-cnpj').value;
  const cnpj = sanitizeCNPJ(cnpjRaw);

  // sempre que consultar, assume que ainda não sabemos se é update ou novo
  EXISTING_COMPANY_ID = null;

  if (cnpj.length !== 14) {
    statusEl.style.color = '#b00020';
    statusEl.innerText = 'CNPJ inválido. Informe 14 dígitos.';
    return;
  }

  if (!COMPANY_CUSTOM_FIELDS.CNPJ) {
    statusEl.style.color = '#444';
    statusEl.innerText = 'Consultando CNPJ na API pública...';

    consultarCnpjPublicApi(cnpj, function (err, json) {
      if (err) {
        statusEl.style.color = '#b00020';
        statusEl.innerText = 'Erro ao consultar CNPJ na API pública: ' + err;
        return;
      }

      const data = mapCnpjWsToGovFormat(json);
      setCadastroSomenteLeitura(false);
      preencherCadastroEmpresaFromGov(data);
    });
    return;
  }

  const cnpjFieldCode = COMPANY_CUSTOM_FIELDS.CNPJ;
  const filterCnpj = {};
  filterCnpj['%' + cnpjFieldCode] = cnpj;

  statusEl.style.color = '#444';
  statusEl.innerText = 'Verificando se já existe empresa com este CNPJ no CRM...';

  BX24.callMethod('crm.company.list', {
    filter: filterCnpj,
    select: ['ID', 'TITLE', cnpjFieldCode, 'COMPANY_TYPE',
             'ADDRESS', 'ADDRESS_CITY','ADDRESS_POSTAL_CODE',
             'ADDRESS_PROVINCE','ADDRESS_REGION'],
    order: { 'ID': 'ASC' }
  }, function(resList){
    if (resList.error()){
      statusEl.style.color = '#b00020';
      statusEl.innerText = 'Erro ao verificar CNPJ no CRM: ' + resList.error();
      
      return;
    }

    const items = resList.data() || [];

    const sameCnpjItems = items.filter(function(i){
      const val = (i[cnpjFieldCode] || '').toString();
      return sanitizeCNPJ(val) === cnpj;
    });

    if (sameCnpjItems.length){
      const comp = sameCnpjItems[0];

      // ✅ Entramos em modo atualização
      EXISTING_COMPANY_ID = comp.ID;

      statusEl.style.color = '#b00020';
      statusEl.innerText =
        'Já existe uma empresa com este CNPJ no CRM (ID ' + comp.ID +
        ' - ' + (comp.TITLE || '') + '). ' +
        'Se desejar, ajuste os dados abaixo e clique em "Salvar Empresa no CRM" para ATUALIZAR este cadastro.';

      preencherCadastroEmpresaFromBitrix(comp);
      setCadastroSomenteLeitura(false); // deixa editar para poder atualizar
      return;
    }

    setCadastroSomenteLeitura(false);
    statusEl.style.color = '#444';
    statusEl.innerText = 'Consultando CNPJ na API pública...';

    consultarCnpjPublicApi(cnpj, function (err, json) {
      if (err) {
        statusEl.style.color = '#b00020';
        statusEl.innerText = 'Erro ao consultar CNPJ na API pública: ' + err;
        return;
      }

      const data = mapCnpjWsToGovFormat(json);
      preencherCadastroEmpresaFromGov(data);
      setCadastroSomenteLeitura(false);
    });
  });
}

function montarCamposEmpresaDoFormulario(){
  const cnpj = sanitizeCNPJ(document.getElementById('cad-cnpj').value);
  const razao = document.getElementById('cad-razao').value || '';
  const fantasia = document.getElementById('cad-fantasia').value || '';
  const cep = document.getElementById('cad-cep').value || '';
  const logradouro = document.getElementById('cad-logradouro').value || '';
  const numero = document.getElementById('cad-numero').value || '';
  const bairro = document.getElementById('cad-bairro').value || '';
  const cidade = document.getElementById('cad-cidade').value || '';
  const uf = document.getElementById('cad-uf').value || '';
  const isento = document.getElementById('cad-isento-sim').checked;
  const ie = document.getElementById('cad-ie').value || '';

  const fields = {
    TITLE: razao || fantasia || ('Empresa ' + cnpj),
    COMPANY_TYPE: 'CUSTOMER',
    OPENED: 'Y'
  };

  fields.ADDRESS = logradouro + (numero ? ', ' + numero : '');
  fields.ADDRESS_CITY = cidade;
  fields.ADDRESS_POSTAL_CODE = cep;
  fields.ADDRESS_PROVINCE = bairro;
  fields.ADDRESS_REGION = uf;
  fields.ADDRESS_COUNTRY = 'Brasil';

  if(COMPANY_CUSTOM_FIELDS.CNPJ && cnpj){
    fields[COMPANY_CUSTOM_FIELDS.CNPJ] = cnpj;
  }
  if(COMPANY_CUSTOM_FIELDS.IE){
    fields[COMPANY_CUSTOM_FIELDS.IE] = isento ? '' : ie;
  }
  if(COMPANY_CUSTOM_FIELDS.ISENTO_ICMS){
    fields[COMPANY_CUSTOM_FIELDS.ISENTO_ICMS] = isento ? 'Y' : 'N';
  }

  return { fields, isento, cnpj };
}



function salvarEmpresaNoCRM(){
  const statusEl = document.getElementById('cadastro-status');
  statusEl.style.color = '#444';
  statusEl.innerText = 'Salvando empresa no CRM...';

  // 🔒 Validação de confirmação de IE:
  // Se TEM IE preenchida, NÃO é isento e o checkbox não foi marcado -> bloqueia
  const ieValue    = (document.getElementById('cad-ie')?.value || '').trim();
  const isentoFlag = document.getElementById('cad-isento-sim')?.checked;
  const confirmIe  = document.getElementById('cad-ie-confirm');

  if (ieValue && !isentoFlag && confirmIe && !confirmIe.checked){
    statusEl.style.color = '#b00020';
    statusEl.innerText = 'Por favor, confirme que a empresa possui Inscrição Estadual para continuar.';
    confirmIe.focus();
    return; // não segue para o próximo passo
  }

  const built = montarCamposEmpresaDoFormulario();
  const fields = built.fields;
  const isento = built.isento;
  const cnpjValue = built.cnpj;

  const razao = (document.getElementById('cad-razao').value || '').trim();
  const fantasia = (document.getElementById('cad-fantasia').value || '').trim();

  // 🔹 Se já temos uma empresa existente, faz UPDATE em vez de ADD
  if (EXISTING_COMPANY_ID) {
    BX24.callMethod('crm.company.update', {
      id: EXISTING_COMPANY_ID,
      fields: fields
    }, function(res){
      if (res.error()){
        statusEl.style.color = '#b00020';
        statusEl.innerText = 'Erro ao atualizar empresa: ' + res.error();
        
        return;
      }

      statusEl.style.color = '#2e7d32';
      statusEl.innerText = 'Empresa atualizada com sucesso (ID ' + EXISTING_COMPANY_ID + ').';

      const companyId = EXISTING_COMPANY_ID;

      COMPANY_DATA = Object.assign({}, fields, { ID: companyId });

      prefillClientOptionsFromCompany(COMPANY_DATA);
      CLIENT_OPTIONS.isentoICMS = !!isento;
      updateClienteResumo();
      updateReview();
      preencherResumoClienteFromEntities(COMPANY_DATA, CONTACT_DATA);

      // recalcula lista de produtos com base na nova flag isento
      try {
        if (typeof ALL_PRODUCTS !== 'undefined' && Array.isArray(ALL_PRODUCTS) && typeof renderProductList === 'function'){
          renderProductList(ALL_PRODUCTS);
        }
      } catch(e){
        
      }

      setCadastroSomenteLeitura(true);
    });

    return; // não segue o fluxo de criação
  }

  function finalizarComEmpresaExistente(comp, motivo){
    statusEl.style.color = '#b00020';

    let motivoTxt = '';
    if (motivo === 'CNPJ') {
      motivoTxt = 'Já existe uma empresa com este CNPJ no CRM (ID ' + comp.ID +
        ' - ' + (comp.TITLE || '') + '). ';
    } else {
      motivoTxt = 'Já existe uma empresa com este nome no CRM (ID ' + comp.ID +
        ' - ' + (comp.TITLE || comp.COMPANY_TITLE || '') + '). ';
    }

    statusEl.innerText =
      motivoTxt +
      'Se desejar, ajuste os dados abaixo e clique em "Salvar Empresa no CRM" para ATUALIZAR este cadastro.';

    

    preencherCadastroEmpresaFromBitrix(comp);
    EXISTING_COMPANY_ID = comp.ID;   // modo atualização
    setCadastroSomenteLeitura(false);
  }

  function onSaved(companyId){
    
    statusEl.style.color = '#2e7d32';
    statusEl.innerText = 'Empresa criada com sucesso (ID ' + companyId + ').';

    COMPANY_DATA = Object.assign({}, fields, { ID: companyId });

    prefillClientOptionsFromCompany(COMPANY_DATA);
    CLIENT_OPTIONS.isentoICMS = !!isento;
    updateClienteResumo();
    updateReview();
    preencherResumoClienteFromEntities(COMPANY_DATA, CONTACT_DATA);

    // recalcula lista de produtos com base na nova flag isento
    try {
      if (typeof ALL_PRODUCTS !== 'undefined' && Array.isArray(ALL_PRODUCTS) && typeof renderProductList === 'function'){
        renderProductList(ALL_PRODUCTS);
      }
    } catch(e){
      
    }

    setCadastroSomenteLeitura(true);
  }

  function criarEmpresaNova(){
    BX24.callMethod('crm.company.add', { fields }, function(res){
      if (res.error()){
        statusEl.style.color = '#b00020';
        statusEl.innerText = 'Erro ao criar empresa: ' + res.error();
        
        return;
      }
      const newId = res.data();
      onSaved(newId);
    });
  }

  function checarDuplicadoPorNomeECriar(){
    const filterName = {};
    const nomeBase = razao || fantasia;

    if (!nomeBase) {
      criarEmpresaNova();
      return;
    }

    filterName['%TITLE'] = nomeBase;

    BX24.callMethod('crm.company.list', {
      filter: filterName,
      select: ['ID', 'TITLE', 'COMPANY_TITLE'],
      order: { 'ID': 'ASC' }
    }, function(resName){
      if (resName.error()){
        statusEl.style.color = '#b00020';
        statusEl.innerText = 'Erro ao verificar nome de empresa existente: ' + resName.error();
        
        return;
      }

      const items = resName.data() || [];
      const nomeBaseLower = nomeBase.toLowerCase();

      const sameNameItems = items.filter(function(i){
        const t1 = (i.TITLE || '').toString().trim().toLowerCase();
        const t2 = (i.COMPANY_TITLE || '').toString().trim().toLowerCase();
        return t1 === nomeBaseLower || (t2 && t2 === nomeBaseLower);
      });

      if (sameNameItems.length) {
        const comp = sameNameItems[0];
        finalizarComEmpresaExistente(comp, 'NOME');
        return;
      }

      criarEmpresaNova();
    });
  }

  if (COMPANY_CUSTOM_FIELDS.CNPJ && cnpjValue) {
    const cnpjFieldCode = COMPANY_CUSTOM_FIELDS.CNPJ;
    const filterCnpj = {};
    filterCnpj['%' + cnpjFieldCode] = cnpjValue;

    statusEl.style.color = '#444';
    statusEl.innerText = 'Verificando CNPJ existente no CRM...';

    BX24.callMethod('crm.company.list', {
      filter: filterCnpj,
      select: ['ID', 'TITLE', cnpjFieldCode],
      order: { 'ID': 'ASC' }
    }, function(resList){
      if (resList.error()){
        statusEl.style.color = '#b00020';
        statusEl.innerText = 'Erro ao verificar CNPJ existente: ' + resList.error();
        
        return;
      }

      const items = resList.data() || [];

      const sameCnpjItems = items.filter(function(i){
        const val = (i[cnpjFieldCode] || '').toString();
        return sanitizeCNPJ(val) === cnpjValue;
      });

      if (sameCnpjItems.length) {
        const comp = sameCnpjItems[0];
        finalizarComEmpresaExistente(comp, 'CNPJ');
        return;
      }

      checarDuplicadoPorNomeECriar();
    });

  } else {
    checarDuplicadoPorNomeECriar();
  }
}

function atualizarVisibilidadeIE(){
  const wrapper = document.getElementById('cad-ie-wrapper');
  const isento = document.getElementById('cad-isento-sim').checked;

  if (wrapper){
    wrapper.style.display = isento ? 'none' : 'block';
  }

  // atualiza flag global de opções do cliente
  if (typeof CLIENT_OPTIONS === 'object' && CLIENT_OPTIONS !== null){
    CLIENT_OPTIONS.isentoICMS = !!isento;
  }

  // se já houver produtos carregados, re-renderiza para usar a margem correta
  try {
    if (typeof ALL_PRODUCTS !== 'undefined' && Array.isArray(ALL_PRODUCTS) && typeof renderProductList === 'function'){
      renderProductList(ALL_PRODUCTS);
    }
  } catch (e) {
    
  }

  // Atualiza também a visibilidade da confirmação de IE
  atualizarConfirmacaoIEVisibility();
}

function atualizarConfirmacaoIEVisibility(){
  const wrapper = document.getElementById('cad-ie-confirm-wrapper');
  if (!wrapper) return;

  const ieVal   = (document.getElementById('cad-ie')?.value || '').trim();
  const isento  = document.getElementById('cad-isento-sim')?.checked;
  const chk     = document.getElementById('cad-ie-confirm');

  // Só mostra se: NÃO for isento e IE estiver preenchido
  if (!isento && ieVal){
    wrapper.style.display = 'block';
  } else {
    wrapper.style.display = 'none';
    if (chk) chk.checked = false;
  }
}

function resetCadastroEmpresaForm(){
  const textIds = [
    'cad-cnpj','cad-razao','cad-fantasia',
    'cad-cep','cad-logradouro','cad-numero',
    'cad-bairro','cad-cidade','cad-ie'
  ];

  textIds.forEach(function(id){
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  const ufSel = document.getElementById('cad-uf');
  if (ufSel) ufSel.value = '';

  const rSim = document.getElementById('cad-isento-sim');
  const rNao = document.getElementById('cad-isento-nao');
  if (rSim) rSim.checked = false;
  if (rNao) rNao.checked = true;

  atualizarVisibilidadeIE();
  setCadastroSomenteLeitura(false);

  const statusEl = document.getElementById('cadastro-status');
  if (statusEl){
    statusEl.style.color = '#444';
    statusEl.innerText = '';
  }

  COMPANY_DATA = null;
  EXISTING_COMPANY_ID = null;
}

// 🔄 Listeners para atualizar a confirmação de IE ao digitar / trocar isento
document.addEventListener('DOMContentLoaded', function(){
  const ieEl   = document.getElementById('cad-ie');
  const rSim   = document.getElementById('cad-isento-sim');
  const rNao   = document.getElementById('cad-isento-nao');

  if (ieEl){
    ieEl.addEventListener('input', atualizarConfirmacaoIEVisibility);
  }
  if (rSim){
    rSim.addEventListener('change', function(){
      atualizarVisibilidadeIE();
    });
  }
  if (rNao){
    rNao.addEventListener('change', function(){
      atualizarVisibilidadeIE();
    });
  }
});
