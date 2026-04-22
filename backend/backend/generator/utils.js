'use strict';

function formatCurrency(value) {
  if (value === null || value === undefined || isNaN(Number(value))) return 'R$ 0,00';
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function sanitizeFileName(name) {
  if (!name || typeof name !== 'string') return 'proposta';
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'proposta'
  );
}

function safeValue(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

module.exports = { formatCurrency, formatDate, sanitizeFileName, safeValue };
