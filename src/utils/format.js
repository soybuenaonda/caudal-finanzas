// Utilidades de formateo monetario, fechas y calendario quincenal venezolano

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const CURRENCY_META = {
  USD: { symbol: '$', label: 'USD', name: 'Dólar (USD)', decimals: 2 },
  VES: { symbol: 'Bs', label: 'Bs', name: 'Bolívares (VES)', decimals: 2 },
  EUR: { symbol: '€', label: 'EUR', name: 'Euro (EUR)', decimals: 2 },
  USDT: { symbol: 'USDT', label: 'USDT', name: 'Tether (USDT)', decimals: 2 },
};

export function formatNumber(value, decimals = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0,00';
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatCurrency(amount, currency = 'USD', { privacy = false, showSign = false } = {}) {
  if (privacy) {
    return currency === 'VES' ? 'Bs ••••' : '$ ••••';
  }
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : showSign && num > 0 ? '+' : '';
  const formatted = formatNumber(abs, 2);

  switch (currency) {
    case 'VES':
      return `${sign}Bs ${formatted}`;
    case 'EUR':
      return `${sign}€${formatted}`;
    case 'USDT':
      return `${sign}${formatted} USDT`;
    case 'USD':
    default:
      return `${sign}$${formatted}`;
  }
}

export function formatRate(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return `Bs ${formatNumber(num, 2)}`;
}

export function toISODate(date = new Date()) {
  const d = typeof date === 'string' ? parseISODate(date) : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(iso) {
  if (!iso) return new Date();
  if (iso instanceof Date) return iso;
  const parts = String(iso).slice(0, 10).split('-').map(Number);
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date(iso);
}

export function addDays(isoOrDate, days) {
  const d = parseISODate(isoOrDate);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysBetween(fromIso, toIso) {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatShortDate(iso) {
  if (!iso) return '—';
  const d = parseISODate(iso);
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: 'short',
  }).format(d);
}

export function formatFullDate(iso) {
  if (!iso) return '—';
  const d = parseISODate(iso);
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatRelativeTimestamp(isoTimestamp) {
  if (!isoTimestamp) return 'Sin actualizar';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return 'Sin actualizar';
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/**
 * Último día real del mes (28, 29 en bisiesto, 30 o 31)
 */
export function getLastDayOfMonth(year, monthZeroIndexed) {
  return new Date(year, monthZeroIndexed + 1, 0).getDate();
}

/**
 * Genera fechas de quincenas (día 15 y último día del mes) a partir de startDate.
 * @param {string|Date} startDate
 * @param {number} count Cantidad de quincenas a generar
 * @returns {Array<{ date: string, label: string, quincenaNumber: number }>}
 */
export function generateBiweeklyDates(startDate = new Date(), count = 6) {
  const start = parseISODate(startDate);
  let year = start.getFullYear();
  let month = start.getMonth();
  const day = start.getDate();

  // Determinar la primera quincena >= startDate
  let isMidMonth;
  if (day <= 15) {
    isMidMonth = true;
  } else {
    isMidMonth = false;
  }

  const results = [];
  for (let i = 0; i < count; i++) {
    const targetDay = isMidMonth ? 15 : getLastDayOfMonth(year, month);
    const d = new Date(year, month, targetDay, 12, 0, 0);
    const iso = toISODate(d);
    const monthName = new Intl.DateTimeFormat('es-VE', { month: 'short' }).format(d);
    results.push({
      date: iso,
      label: `${isMidMonth ? '15' : targetDay} ${monthName} ${year}`,
      quincenaNumber: i + 1,
    });

    if (isMidMonth) {
      isMidMonth = false;
    } else {
      isMidMonth = true;
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }
  }
  return results;
}

/**
 * Calcula el rango de fechas { from, to } para los filtros de período
 */
export function getPeriodRange(period, customRange = {}) {
  const today = new Date();
  const todayIso = toISODate(today);

  if (period === 'day') {
    return { from: todayIso, to: todayIso };
  }
  if (period === 'week') {
    const d = new Date(today);
    const dayOfWeek = d.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    d.setDate(d.getDate() + diffToMonday);
    return { from: toISODate(d), to: todayIso };
  }
  if (period === 'month') {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { from: toISODate(first), to: toISODate(last) };
  }
  if (period === 'year') {
    const first = new Date(today.getFullYear(), 0, 1);
    const last = new Date(today.getFullYear(), 11, 31);
    return { from: toISODate(first), to: toISODate(last) };
  }
  if (period === 'custom') {
    return {
      from: customRange.from || addDays(todayIso, -30),
      to: customRange.to || todayIso,
    };
  }
  return { from: '2000-01-01', to: '2099-12-31' };
}

/**
 * Próxima fecha de vencimiento mensual (ej. fecha de pago de tarjeta de crédito)
 */
export function getNextMonthlyDayDate(dayOfMonth, referenceDate = new Date()) {
  const ref = parseISODate(referenceDate);
  const year = ref.getFullYear();
  const month = ref.getMonth();
  const clampedThisMonth = Math.min(dayOfMonth, getLastDayOfMonth(year, month));
  const candidate = new Date(year, month, clampedThisMonth, 12, 0, 0);

  if (toISODate(candidate) >= toISODate(ref)) {
    return toISODate(candidate);
  }
  const nextMonth = month === 11 ? 0 : month + 1;
  const nextYear = month === 11 ? year + 1 : year;
  const clampedNext = Math.min(dayOfMonth, getLastDayOfMonth(nextYear, nextMonth));
  return toISODate(new Date(nextYear, nextMonth, clampedNext, 12, 0, 0));
}
