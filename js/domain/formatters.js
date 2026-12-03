const KM_TO_MI = 0.621371;
const MI_TO_KM = 1.609344;

const CURRENCY_META = {
  USD: { symbol: 'US$', position: 'prefix', space: true },
  EUR: { symbol: '€',   position: 'suffix', space: true },
  VES: { symbol: 'Bs.', position: 'prefix', space: true }
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function kmToDisplayUnit(km, unit = 'km') {
  const val = Number(km) || 0;
  return unit === 'mi' ? val * KM_TO_MI : val;
}

export function displayUnitToKm(value, unit = 'km') {
  const val = Number(value) || 0;
  return unit === 'mi' ? Math.round(val * MI_TO_KM) : Math.round(val);
}

export function formatDistance(km, unit = 'km', locale = 'es-ES', decimals = 0) {
  const converted = kmToDisplayUnit(km, unit);
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(converted);
  return `${formatted} ${unit === 'mi' ? 'mi' : 'km'}`;
}

/**
 * Formatea un importe. El valor recibido SIEMPRE está en USD base.
 * La preferencia de moneda solo cambia el símbolo mostrado (no convierte).
 * PDF §3.7: "cambiarla no convierte importes históricos."
 */
export function formatMoney(amountInUsd, currency = 'USD', locale = 'es-ES') {
  const numAmount = Number(amountInUsd) || 0;
  const formattedNum = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(roundMoney(numAmount));

  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  const sep = meta.space ? ' ' : '';
  return meta.position === 'prefix'
    ? `${meta.symbol}${sep}${formattedNum}`
    : `${formattedNum}${sep}${meta.symbol}`;
}

export function formatDateTime(isoString, locale = 'es-ES') {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function formatDateOnly(isoString, locale = 'es-ES') {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit'
  }).format(date);
}

export function toLocalIsoMinute(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}