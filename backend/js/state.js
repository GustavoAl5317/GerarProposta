// js/state.js
window.AppState = window.AppState || {
  ALL_PRODUCTS: [],
  SELECTED_PRODUCTS: {},
  PRODUCT_NEXT_START: 0,
  PRODUCT_SEARCH_TEXT: '',

  // serviços (se existirem no seu projeto)
  SELECTED_SERVICES_CATALOG: {},
  MANUAL_SERVICES: [],

  // filtros/grupos (se existirem)
  PRODUCT_GROUPS: [],
  ACTIVE_GROUP_FILTER: null,
};

// evento padrão pra “qualquer mudança em produtos/itens”
window.emitAppChange = function emitAppChange(source = 'unknown') {
  document.dispatchEvent(new CustomEvent('app:changed', { detail: { source } }));
};
