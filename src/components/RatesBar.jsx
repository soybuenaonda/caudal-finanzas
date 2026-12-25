import React, { useMemo, useState } from 'react';
import { RefreshCw, ArrowLeftRight, Pencil, Check, WifiOff, Radio } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatNumber, formatRate, formatRelativeTimestamp } from '../utils/format';
import Modal from './ui/Modal';

export default function RatesBar() {
  const { state, ratesLoading, refreshRates, updateManualRates } = useFinance();
  const { rates } = state;

  const [converterOpen, setConverterOpen] = useState(false);
  const [editRatesOpen, setEditRatesOpen] = useState(false);

  // Estado del conversor rápido
  const [convAmount, setConvAmount] = useState('100');
  const [convFrom, setConvFrom] = useState('USD_BCV');

  // Estado de edición manual de tasas
  const [manualForm, setManualForm] = useState({
    bcvUsd: String(rates.bcvUsd || ''),
    bcvEur: String(rates.bcvEur || ''),
    paralelo: String(rates.paralelo || ''),
    binanceP2P: String(rates.binanceP2P || ''),
  });

  const openEditModal = () => {
    setManualForm({
      bcvUsd: String(rates.bcvUsd || ''),
      bcvEur: String(rates.bcvEur || ''),
      paralelo: String(rates.paralelo || ''),
      binanceP2P: String(rates.binanceP2P || ''),
    });
    setEditRatesOpen(true);
  };

  const handleSaveManualRates = (e) => {
    e.preventDefault();
    const patch = {};
    if (Number(manualForm.bcvUsd) > 0) patch.bcvUsd = Number(manualForm.bcvUsd);
    if (Number(manualForm.bcvEur) > 0) patch.bcvEur = Number(manualForm.bcvEur);
    if (Number(manualForm.paralelo) > 0) patch.paralelo = Number(manualForm.paralelo);
    if (Number(manualForm.binanceP2P) > 0) {
      patch.binanceP2P = Number(manualForm.binanceP2P);
      patch.manualBinance = true;
    }
    updateManualRates(patch);
    setEditRatesOpen(false);
  };

  // Cálculo del conversor rápido en todas las monedas simultáneamente
  const conversionResults = useMemo(() => {
    const num = Number(convAmount) || 0;
    const bcvUsd = Number(rates.bcvUsd) || 1;
    const bcvEur = Number(rates.bcvEur) || 1;
    const paralelo = Number(rates.paralelo) || 1;
    const binance = Number(rates.binanceP2P) || 1;

    let ves = 0;
    switch (convFrom) {
      case 'VES':
        ves = num;
        break;
      case 'USD_BCV':
        ves = num * bcvUsd;
        break;
      case 'EUR_BCV':
        ves = num * bcvEur;
        break;
      case 'USD_PARALELO':
        ves = num * paralelo;
        break;
      case 'USDT_BINANCE':
        ves = num * binance;
        break;
      default:
        ves = num * bcvUsd;
    }

    return {
      VES: ves,
      USD_BCV: ves / bcvUsd,
      EUR_BCV: ves / bcvEur,
      USD_PARALELO: ves / paralelo,
      USDT_BINANCE: ves / binance,
    };
  }, [convAmount, convFrom, rates]);

  const gapPct =
    rates.bcvUsd > 0 ? (((rates.paralelo - rates.bcvUsd) / rates.bcvUsd) * 100).toFixed(1) : '0.0';

  const rateItems = [
    { label: 'BCV USD', value: rates.bcvUsd, sub: rates.sources?.bcv || 'BCV' },
    { label: 'BCV EUR', value: rates.bcvEur, sub: 'Euro oficial' },
    { label: 'Paralelo', value: rates.paralelo, sub: `Brecha ${gapPct}%` },
    {
      label: 'Binance P2P',
      value: rates.binanceP2P,
      sub: rates.sources?.binance || 'Manual',
      highlight: true,
    },
  ];

  return (
    <>
      <div className="surface-card rounded-xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-subtle">
          <div className="flex items-center gap-2 text-xs text-secondary">
            {rates.status === 'live' ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-500 font-medium">
                <Radio className="w-3.5 h-3.5" />
                En vivo
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-500 font-medium">
                <WifiOff className="w-3.5 h-3.5" />
                Caché local
              </span>
            )}
            <span className="text-muted">·</span>
            <span className="text-muted">
              Act. {formatRelativeTimestamp(rates.updatedAt)}
              {rates.effectiveDate ? ` · BCV ${rates.effectiveDate}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setConverterOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-elevated hover:opacity-90 text-primary border border-subtle transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-500" />
              Conversor
            </button>
            <button
              type="button"
              onClick={openEditModal}
              title="Editar tasas manualmente"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-secondary hover:text-primary bg-elevated border border-subtle transition-colors"
            >
              <Pencil className="w-3 h-3" />
              <span className="hidden sm:inline">Manual</span>
            </button>
            <button
              type="button"
              onClick={() => refreshRates({ silent: false })}
              disabled={ratesLoading}
              title="Actualizar tasas"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-secondary hover:text-primary bg-elevated border border-subtle transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {rateItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => (item.highlight ? openEditModal() : setConverterOpen(true))}
              className="flex flex-col items-start px-2.5 py-1.5 rounded-lg bg-elevated/70 hover:bg-elevated border border-subtle text-left transition-colors"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[11px] font-medium text-secondary">{item.label}</span>
                {item.highlight && <Pencil className="w-2.5 h-2.5 text-muted" />}
              </div>
              <span className="text-sm font-semibold text-primary tabular-nums mt-0.5">
                {formatRate(item.value)}
              </span>
              <span className="text-[10px] text-muted truncate max-w-full">{item.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Modal Conversor Rápido */}
      <Modal
        open={converterOpen}
        onClose={() => setConverterOpen(false)}
        title="Conversor rápido"
        subtitle="Equivalencias instantáneas entre Bolívares, USD BCV, EUR, Paralelo y USDT"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-secondary mb-1.5">Monto</label>
              <input
                type="number"
                step="any"
                min="0"
                value={convAmount}
                onChange={(e) => setConvAmount(e.target.value)}
                className="w-full input-base rounded-xl px-3.5 py-2.5 text-lg font-semibold tabular-nums"
                placeholder="0.00"
                autoFocus
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-secondary mb-1.5">Desde</label>
              <select
                value={convFrom}
                onChange={(e) => setConvFrom(e.target.value)}
                className="w-full input-base rounded-xl px-3 py-2.5 text-sm font-medium h-[46px]"
              >
                <option value="USD_BCV">USD (BCV)</option>
                <option value="VES">Bolívares (Bs)</option>
                <option value="USDT_BINANCE">USDT (Binance P2P)</option>
                <option value="USD_PARALELO">USD (Paralelo)</option>
                <option value="EUR_BCV">EUR (BCV)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['10', '20', '50', '100', '500', '1000'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setConvAmount(preset)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-elevated border border-subtle text-secondary hover:text-primary transition-colors tabular-nums"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            {[
              { id: 'VES', label: 'Bolívares (VES)', prefix: 'Bs ', val: conversionResults.VES, rate: 'Base VES' },
              { id: 'USD_BCV', label: 'USD · Tasa BCV', prefix: '$', val: conversionResults.USD_BCV, rate: formatRate(rates.bcvUsd) },
              { id: 'EUR_BCV', label: 'EUR · Tasa BCV', prefix: '€', val: conversionResults.EUR_BCV, rate: formatRate(rates.bcvEur) },
              { id: 'USD_PARALELO', label: 'USD · Paralelo', prefix: '$', val: conversionResults.USD_PARALELO, rate: formatRate(rates.paralelo) },
              { id: 'USDT_BINANCE', label: 'USDT · Binance P2P', prefix: '', suffix: ' USDT', val: conversionResults.USDT_BINANCE, rate: formatRate(rates.binanceP2P) },
            ].map((row) => (
              <div
                key={row.id}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                  convFrom === row.id
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-subtle bg-elevated/60'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-primary">{row.label}</p>
                  <p className="text-[11px] text-muted">{row.rate}</p>
                </div>
                <p className="text-base font-semibold text-primary tabular-nums">
                  {row.prefix}
                  {formatNumber(row.val, 2)}
                  {row.suffix || ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Edición Manual de Tasas (respaldo offline y Binance P2P) */}
      <Modal
        open={editRatesOpen}
        onClose={() => setEditRatesOpen(false)}
        title="Editar tasas manualmente"
        subtitle="Útil para tu tasa personalizada de Binance P2P o cuando trabajes sin conexión"
      >
        <form onSubmit={handleSaveManualRates} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Binance P2P (USDT/Bs)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={manualForm.binanceP2P}
                onChange={(e) => setManualForm((p) => ({ ...p, binanceP2P: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Paralelo (USD/Bs)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={manualForm.paralelo}
                onChange={(e) => setManualForm((p) => ({ ...p, paralelo: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">BCV USD (Bs)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={manualForm.bcvUsd}
                onChange={(e) => setManualForm((p) => ({ ...p, bcvUsd: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">BCV EUR (Bs)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={manualForm.bcvEur}
                onChange={(e) => setManualForm((p) => ({ ...p, bcvEur: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditRatesOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-secondary hover:text-primary bg-elevated border border-subtle"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <Check className="w-4 h-4" />
              Guardar tasas
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
