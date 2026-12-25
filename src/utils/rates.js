// Módulo de tasas de cambio en Venezuela: BCV (USD/EUR), Paralelo y Binance P2P (USDT)
// Soporta consumo sin API key, claves opcionales (Cotizave / DolarVZLA) y respaldo manual offline.

export const DEFAULT_RATES = {
  bcvUsd: 78.50,
  bcvEur: 85.20,
  paralelo: 96.40,
  binanceP2P: 95.80,
  manualBinance: true,
  binanceUserEdited: false,
  effectiveDate: null,
  updatedAt: null,
  status: 'cached', // 'live' | 'cached' | 'manual'
  sources: {
    bcv: 'Referencia local',
    paralelo: 'Referencia local',
    binance: 'Manual',
  },
};

export const RATE_TYPE_OPTIONS = [
  { id: 'bcv', label: 'BCV (USD)', short: 'BCV' },
  { id: 'paralelo', label: 'Paralelo', short: 'Paralelo' },
  { id: 'binance', label: 'Binance P2P', short: 'Binance' },
  { id: 'eur', label: 'BCV (EUR)', short: 'EUR' },
  { id: 'custom', label: 'Personalizada', short: 'Manual' },
];

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Obtiene el valor en Bs por 1 unidad del tipo de tasa elegido
 */
export function getRateValue(rates, rateType = 'bcv', customRate = null) {
  const r = rates || DEFAULT_RATES;
  if (rateType === 'custom' && Number(customRate) > 0) return Number(customRate);
  switch (rateType) {
    case 'paralelo':
      return Number(r.paralelo) || Number(r.bcvUsd) || 1;
    case 'binance':
      return Number(r.binanceP2P) || Number(r.paralelo) || Number(r.bcvUsd) || 1;
    case 'eur':
      return Number(r.bcvEur) || Number(r.bcvUsd) || 1;
    case 'bcv':
    default:
      return Number(r.bcvUsd) || 1;
  }
}

/**
 * Calcula los equivalentes reales en USD y VES de cualquier monto según moneda y tasa aplicada
 */
export function computeEquivalents(amount, currency, rateType = 'bcv', rates = DEFAULT_RATES, customRate = null) {
  const value = Number(amount) || 0;
  const r = rates || DEFAULT_RATES;
  const appliedRate = getRateValue(r, rateType, customRate);
  const eurPerUsd = r.bcvUsd > 0 && r.bcvEur > 0 ? r.bcvEur / r.bcvUsd : 1.08;

  if (currency === 'VES') {
    const usdAmount = appliedRate > 0 ? value / appliedRate : 0;
    return {
      usdAmount: Number(usdAmount.toFixed(2)),
      vesAmount: Number(value.toFixed(2)),
      appliedRate: Number(appliedRate.toFixed(4)),
    };
  }

  if (currency === 'EUR') {
    const eurRateVes = rateType === 'custom' && Number(customRate) > 0 ? Number(customRate) : Number(r.bcvEur) || appliedRate;
    const vesAmount = value * eurRateVes;
    const usdAmount = value * eurPerUsd;
    return {
      usdAmount: Number(usdAmount.toFixed(2)),
      vesAmount: Number(vesAmount.toFixed(2)),
      appliedRate: Number(eurRateVes.toFixed(4)),
    };
  }

  // USD o USDT
  const vesAmount = value * appliedRate;
  return {
    usdAmount: Number(value.toFixed(2)),
    vesAmount: Number(vesAmount.toFixed(2)),
    appliedRate: Number(appliedRate.toFixed(4)),
  };
}

/**
 * Convierte cualquier cuenta a USD de referencia usando la tasa apropiada para su moneda
 */
export function accountBalanceToUsd(balance, currency, rates = DEFAULT_RATES, defaultVesRateType = 'bcv') {
  const val = Number(balance) || 0;
  const r = rates || DEFAULT_RATES;
  if (currency === 'USD' || currency === 'USDT') return val;
  if (currency === 'EUR') {
    const eurToUsd = r.bcvUsd > 0 && r.bcvEur > 0 ? r.bcvEur / r.bcvUsd : 1.08;
    return val * eurToUsd;
  }
  if (currency === 'VES') {
    const vesRate = getRateValue(r, defaultVesRateType);
    return vesRate > 0 ? val / vesRate : 0;
  }
  return val;
}

/**
 * Consulta tasas en vivo desde fuentes públicas + API keys opcionales (Cotizave / DolarVZLA)
 */
export async function fetchLiveRates(currentRates = DEFAULT_RATES, apiKeys = {}) {
  const next = {
    ...DEFAULT_RATES,
    ...currentRates,
    sources: { ...(currentRates?.sources || DEFAULT_RATES.sources) },
  };
  let anyLive = false;
  const errors = [];

  // 1. BCV USD y EUR desde bcv.today (sin API key)
  try {
    const data = await fetchJsonWithTimeout('https://bcv.today/api/v1/rate.json');
    const usd = Number(data?.USD ?? data?.usd ?? data?.rates?.USD);
    const eur = Number(data?.EUR ?? data?.eur ?? data?.rates?.EUR);
    if (usd > 0) {
      next.bcvUsd = usd;
      next.sources.bcv = 'bcv.today';
      anyLive = true;
    }
    if (eur > 0) {
      next.bcvEur = eur;
    }
    if (data?.effective_date) {
      next.effectiveDate = data.effective_date;
    }
  } catch (err) {
    errors.push(`bcv.today: ${err.message}`);
    // Respaldo automático sin API key: ve.dolarapi.com oficial
    try {
      const oficial = await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/oficial');
      const val = Number(oficial?.promedio ?? oficial?.venta ?? oficial?.compra);
      if (val > 0) {
        next.bcvUsd = val;
        next.sources.bcv = 'dolarapi (oficial)';
        if (oficial?.fechaActualizacion) {
          next.effectiveDate = String(oficial.fechaActualizacion).slice(0, 10);
        }
        anyLive = true;
      }
      const eurOficial = await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/euros/oficial').catch(() => null);
      const eurVal = Number(eurOficial?.promedio ?? eurOficial?.venta);
      if (eurVal > 0) {
        next.bcvEur = eurVal;
      }
    } catch (fallbackErr) {
      errors.push(`dolarapi oficial: ${fallbackErr.message}`);
    }
  }

  // 2. Paralelo desde ve.dolarapi.com (sin API key)
  try {
    const data = await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/paralelo');
    const val = Number(data?.promedio ?? data?.venta ?? data?.compra);
    if (val > 0) {
      next.paralelo = val;
      next.sources.paralelo = 'dolarapi.com';
      anyLive = true;
    }
  } catch (err) {
    errors.push(`paralelo: ${err.message}`);
  }

  // 3. Opcional: Cotizave API Key (ve-bcv, ve-paralelo, Binance P2P)
  if (apiKeys?.cotizaveKey?.trim()) {
    try {
      const headers = {
        Authorization: `Bearer ${apiKeys.cotizaveKey.trim()}`,
        'x-api-key': apiKeys.cotizaveKey.trim(),
      };
      const res = await fetchJsonWithTimeout('https://api.cotizave.com/v1/rates', { headers });
      const items = Array.isArray(res) ? res : res?.data || res?.rates || [];
      if (Array.isArray(items)) {
        const findVal = (keys) => {
          const found = items.find((i) =>
            keys.some((k) => String(i?.slug || i?.code || i?.id || i?.name || '').toLowerCase().includes(k))
          );
          return Number(found?.price ?? found?.rate ?? found?.value ?? found?.promedio);
        };
        const p2p = findVal(['binance', 'usdt', 'p2p']);
        const bcv = findVal(['ve-bcv', 'bcv']);
        const par = findVal(['ve-paralelo', 'paralelo']);
        if (bcv > 0) {
          next.bcvUsd = bcv;
          next.sources.bcv = 'Cotizave';
          anyLive = true;
        }
        if (par > 0) {
          next.paralelo = par;
          next.sources.paralelo = 'Cotizave';
          anyLive = true;
        }
        if (p2p > 0) {
          next.binanceP2P = p2p;
          next.manualBinance = false;
          next.sources.binance = 'Cotizave (P2P)';
          anyLive = true;
        }
      }
    } catch (err) {
      errors.push(`Cotizave: ${err.message}`);
    }
  }

  // 4. Opcional: DolarVZLA API Key (Binance P2P USDT/VES)
  if (apiKeys?.dolarVzlaKey?.trim()) {
    try {
      const headers = {
        'x-api-key': apiKeys.dolarVzlaKey.trim(),
        Authorization: `Bearer ${apiKeys.dolarVzlaKey.trim()}`,
      };
      const res = await fetchJsonWithTimeout('https://api.dolarvzla.com/public/exchange-rate', { headers });
      const p2p = Number(
        res?.current?.usdt ??
        res?.current?.binance ??
        res?.usdt ??
        res?.binance?.price ??
        res?.rates?.binance
      );
      if (p2p > 0) {
        next.binanceP2P = p2p;
        next.manualBinance = false;
        next.sources.binance = 'DolarVZLA (P2P)';
        anyLive = true;
      }
    } catch (err) {
      errors.push(`DolarVZLA: ${err.message}`);
    }
  }

  if (anyLive) {
    // Si el usuario aún no ha fijado manualmente su tasa Binance P2P y ninguna API devolvió P2P,
    // sincronizar Binance P2P con el Paralelo real como referencia inicial coherente (siempre editable).
    if (!next.binanceUserEdited && next.sources.binance === 'Manual' && next.paralelo > 0) {
      next.binanceP2P = next.paralelo;
      next.sources.binance = 'Ref. Paralelo (editable)';
    }
    next.updatedAt = new Date().toISOString();
    next.status = 'live';
  } else {
    next.status = next.updatedAt ? 'cached' : 'manual';
  }

  return { rates: next, anyLive, errors };
}
