import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Check, Info } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { computeEquivalents, RATE_TYPE_OPTIONS } from '../utils/rates';
import { formatCurrency, formatNumber, toISODate } from '../utils/format';
import { getIconComponent } from '../utils/icons';
import Modal from './ui/Modal';

export default function QuickTransactionModal({ open, onClose, initialType = 'expense' }) {
  const { state, addTransaction } = useFinance();
  const { accounts, categories, rates, settings } = state;

  const [type, setType] = useState(initialType);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id || accounts[0]?.id || '');
  const [currency, setCurrency] = useState(accounts[0]?.currency || 'USD');
  const [rateType, setRateType] = useState(settings.defaultRateType || 'bcv');
  const [customRate, setCustomRate] = useState(String(rates.binanceP2P || rates.bcvUsd || ''));
  // Campos específicos de transferencia con monto exacto recibido (P2P / comisiones / spread)
  const [receivedAmount, setReceivedAmount] = useState('');
  const [receivedManuallyEdited, setReceivedManuallyEdited] = useState(false);

  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [note, setNote] = useState('');
  const [tag, setTag] = useState('');

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type]
  );

  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setAmount('');
    setReceivedAmount('');
    setReceivedManuallyEdited(false);
    setDate(toISODate(new Date()));
    setNote('');
    setTag('');
    setRateType(settings.defaultRateType || 'bcv');
    setCustomRate(String(rates.binanceP2P || rates.bcvUsd || ''));
    if (accounts.length > 0) {
      setAccountId(accounts[0].id);
      setCurrency(accounts[0].currency);
      setToAccountId(accounts[1]?.id || accounts[0].id);
    }
  }, [open, initialType, accounts, settings.defaultRateType, rates.binanceP2P, rates.bcvUsd]);

  useEffect(() => {
    if (type !== 'transfer' && filteredCategories.length > 0) {
      if (!filteredCategories.some((c) => c.id === categoryId)) {
        setCategoryId(filteredCategories[0].id);
      }
    }
  }, [type, filteredCategories, categoryId]);

  const handleAccountChange = (newAccId) => {
    setAccountId(newAccId);
    setReceivedManuallyEdited(false);
    const acc = accounts.find((a) => a.id === newAccId);
    if (acc) {
      setCurrency(acc.currency);
      if (acc.currency === 'USDT') setRateType('binance');
      if (acc.currency === 'EUR') setRateType('eur');
    }
  };

  const handleToAccountChange = (newToAccId) => {
    setToAccountId(newToAccId);
    setReceivedManuallyEdited(false);
    const toAcc = accounts.find((a) => a.id === newToAccId);
    if (toAcc?.currency === 'USDT') setRateType('binance');
  };

  const preview = useMemo(() => {
    const val = Number(amount) || 0;
    return computeEquivalents(
      val,
      currency,
      rateType,
      rates,
      rateType === 'custom' ? Number(customRate) : null
    );
  }, [amount, currency, rateType, rates, customRate]);

  const destAccount = accounts.find((a) => a.id === toAccountId);

  // Cálculo automático sugerido para la cuenta destino
  const autoDestValue = useMemo(() => {
    if (type !== 'transfer' || !destAccount) return 0;
    const val = Number(amount) || 0;
    if (val <= 0) return 0;
    if (currency === destAccount.currency) return val;
    if ((currency === 'USD' || currency === 'USDT') && destAccount.currency === 'VES') {
      return val * preview.appliedRate;
    }
    if (currency === 'VES' && (destAccount.currency === 'USD' || destAccount.currency === 'USDT')) {
      return preview.appliedRate > 0 ? val / preview.appliedRate : 0;
    }
    if (currency === 'EUR' && destAccount.currency === 'VES') {
      return val * preview.appliedRate;
    }
    if (currency === 'VES' && destAccount.currency === 'EUR') {
      return preview.appliedRate > 0 ? val / preview.appliedRate : 0;
    }
    return preview.usdAmount;
  }, [type, destAccount, amount, currency, preview]);

  // Sincronizar monto recibido automáticamente mientras el usuario no lo edite a mano
  useEffect(() => {
    if (type !== 'transfer' || receivedManuallyEdited) return;
    if (autoDestValue > 0) {
      setReceivedAmount(autoDestValue.toFixed(2));
    } else {
      setReceivedAmount('');
    }
  }, [type, autoDestValue, receivedManuallyEdited]);

  // Métricas reales de la transferencia (tasa efectiva P2P y comisión / spread)
  const transferAnalysis = useMemo(() => {
    if (type !== 'transfer' || !destAccount) return null;
    const sent = Number(amount) || 0;
    const rec = Number(receivedAmount) || 0;
    if (sent <= 0 || rec <= 0) return null;

    const toCurr = destAccount.currency;
    const isUsdPair =
      (currency === 'USD' || currency === 'USDT') && (toCurr === 'USD' || toCurr === 'USDT');
    const isVesConversion = currency === 'VES' || toCurr === 'VES';

    let effectiveRate = null;
    let rateLabel = '';
    let feeUsd = 0;
    let feePct = 0;

    if (isUsdPair) {
      // Ej. Zinli $265 -> Binance 258.20 USDT => 1 USDT = $1.0263, spread/comisión = $6.80
      effectiveRate = Number((sent / rec).toFixed(4));
      rateLabel = `1 ${toCurr} = ${formatNumber(effectiveRate, 4)} ${currency}`;
      feeUsd = Number((sent - rec).toFixed(2));
      feePct = sent > 0 ? Number((((sent - rec) / sent) * 100).toFixed(2)) : 0;
    } else if (isVesConversion) {
      const vesSide = currency === 'VES' ? sent : rec;
      const fxSide = currency === 'VES' ? rec : sent;
      const fxCurr = currency === 'VES' ? toCurr : currency;
      effectiveRate = fxSide > 0 ? Number((vesSide / fxSide).toFixed(2)) : 0;
      rateLabel = `Bs ${formatNumber(effectiveRate, 2)} / ${fxCurr}`;

      // Diferencia frente al monto esperado según la tasa seleccionada
      if (autoDestValue > 0) {
        const diffDest = autoDestValue - rec;
        if (toCurr === 'VES') {
          feeUsd = preview.appliedRate > 0 ? Number((diffDest / preview.appliedRate).toFixed(2)) : 0;
        } else {
          feeUsd = Number(diffDest.toFixed(2));
        }
        feePct = autoDestValue > 0 ? Number(((diffDest / autoDestValue) * 100).toFixed(2)) : 0;
      }
    } else {
      effectiveRate = Number((sent / rec).toFixed(4));
      rateLabel = `1 ${toCurr} = ${formatNumber(effectiveRate, 4)} ${currency}`;
    }

    return {
      sent,
      rec,
      toCurr,
      effectiveRate,
      rateLabel,
      feeUsd,
      feePct,
      isUsdPair,
    };
  }, [type, destAccount, amount, receivedAmount, currency, autoDestValue, preview.appliedRate]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!Number(amount) || Number(amount) <= 0 || !accountId) return;
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) return;
    const finalToAmount = type === 'transfer' ? Number(receivedAmount) || autoDestValue : undefined;
    if (type === 'transfer' && (!finalToAmount || finalToAmount <= 0)) return;

    addTransaction({
      type,
      amount: Number(amount),
      currency,
      rateType,
      customRate: rateType === 'custom' ? Number(customRate) : null,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : null,
      toAmount: finalToAmount ? Number(finalToAmount.toFixed(2)) : undefined,
      feeUsd: transferAnalysis && Math.abs(transferAnalysis.feeUsd) >= 0.01 ? transferAnalysis.feeUsd : 0,
      effectiveRate: transferAnalysis?.effectiveRate || undefined,
      categoryId: type === 'transfer' ? null : categoryId,
      date,
      note,
      tag,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registro rápido"
      subtitle="Anota gastos, ingresos o transferencias P2P con tasa y comisión real"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Selector de tipo */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-elevated border border-subtle">
          {[
            { id: 'expense', label: 'Gasto', icon: ArrowUpRight, activeClass: 'bg-rose-500/15 text-rose-500 border-rose-500/30' },
            { id: 'income', label: 'Ingreso', icon: ArrowDownLeft, activeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
            { id: 'transfer', label: 'Transferir', icon: ArrowLeftRight, activeClass: 'bg-blue-500/15 text-blue-500 border-blue-500/30' },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = type === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setType(tab.id);
                  setReceivedManuallyEdited(false);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                  active ? tab.activeClass : 'border-transparent text-secondary hover:text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Cuentas primero cuando es transferencia para máxima claridad origen -> destino */}
        {type === 'transfer' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Cuenta origen (sale)</label>
                <select
                  value={accountId}
                  onChange={(e) => handleAccountChange(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm"
                  required
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Cuenta destino (entra)</label>
                <select
                  value={toAccountId}
                  onChange={(e) => handleToAccountChange(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm"
                  required
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id} disabled={acc.id === accountId}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Monto que sale vs Monto exacto que recibes (editable para comisiones/P2P) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">
                  Monto que sale ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Ej. 265.00"
                  className="w-full input-base rounded-xl px-3.5 py-2.5 text-lg font-semibold tabular-nums"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-secondary">
                    Monto exacto recibido ({destAccount?.currency || 'USD'})
                  </label>
                  {receivedManuallyEdited && (
                    <button
                      type="button"
                      onClick={() => setReceivedManuallyEdited(false)}
                      className="text-[10px] text-emerald-500 hover:underline"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={receivedAmount}
                  onChange={(e) => {
                    setReceivedAmount(e.target.value);
                    setReceivedManuallyEdited(true);
                  }}
                  placeholder="Ej. 258.20"
                  className="w-full input-base rounded-xl px-3.5 py-2.5 text-lg font-semibold tabular-nums"
                />
              </div>
            </div>

            {/* Resumen automático de tasa real P2P y comisión / spread */}
            {transferAnalysis && (
              <div className="px-3.5 py-2.5 rounded-xl bg-blue-500/8 border border-blue-500/20 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-secondary flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    Tasa efectiva:
                  </span>
                  <strong className="text-primary tabular-nums">{transferAnalysis.rateLabel}</strong>
                </div>

                {Math.abs(transferAnalysis.feeUsd) >= 0.01 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-secondary">
                      {transferAnalysis.feeUsd > 0 ? 'Comisión / Spread P2P:' : 'Diferencia a favor:'}
                    </span>
                    <strong
                      className={`tabular-nums ${
                        transferAnalysis.feeUsd > 0 ? 'text-amber-500' : 'text-emerald-500'
                      }`}
                    >
                      {transferAnalysis.feeUsd > 0 ? '-' : '+'}
                      {formatCurrency(Math.abs(transferAnalysis.feeUsd), 'USD')} (
                      {Math.abs(transferAnalysis.feePct)}%)
                    </strong>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted">
                    Sin comisión ni diferencia. Puedes editar el monto recibido si hubo comisión o tasa P2P distinta.
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Monto y Moneda para Ingreso / Gasto */}
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-8">
                <label className="block text-xs font-medium text-secondary mb-1">Monto</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full input-base rounded-xl px-3.5 py-2.5 text-xl font-semibold tabular-nums"
                />
              </div>
              <div className="col-span-4">
                <label className="block text-xs font-medium text-secondary mb-1">Moneda</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full input-base rounded-xl px-2.5 py-2.5 text-sm font-semibold h-[48px]"
                >
                  <option value="USD">USD</option>
                  <option value="VES">VES (Bs)</option>
                  <option value="USDT">USDT</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>

            {/* Vista previa de equivalencia USD / VES */}
            {Number(amount) > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-elevated border border-subtle text-xs">
                <span className="text-secondary">
                  Equivalente:{' '}
                  <strong className="text-primary tabular-nums">{formatCurrency(preview.usdAmount, 'USD')}</strong>
                  {' · '}
                  <strong className="text-primary tabular-nums">{formatCurrency(preview.vesAmount, 'VES')}</strong>
                </span>
                <span className="text-muted tabular-nums">Tasa: Bs {preview.appliedRate.toFixed(2)}</span>
              </div>
            )}

            {/* Cuenta y Fecha */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">
                  {type === 'income' ? 'Cuenta destino' : 'Cuenta origen'}
                </label>
                <select
                  value={accountId}
                  onChange={(e) => handleAccountChange(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm"
                  required
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Fecha</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                  required
                />
              </div>
            </div>
          </>
        )}

        {/* Tasa aplicada / Fecha en transferencia */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">
              {type === 'transfer' ? 'Tasa de referencia' : 'Tasa de cambio aplicada'}
            </label>
            <select
              value={rateType}
              onChange={(e) => {
                setRateType(e.target.value);
                setReceivedManuallyEdited(false);
              }}
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            >
              {RATE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {rateType === 'custom' ? (
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Tasa manual (Bs)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={customRate}
                onChange={(e) => {
                  setCustomRate(e.target.value);
                  setReceivedManuallyEdited(false);
                }}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
          ) : type === 'transfer' ? (
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Fecha</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Etiqueta (opcional)</label>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Ej. Hogar, Trabajo, P2P"
                className="w-full input-base rounded-xl px-3 py-2 text-sm"
              />
            </div>
          )}
        </div>

        {/* Categorías (solo ingreso / gasto) */}
        {type !== 'transfer' && (
          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Categoría</label>
            <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
              {filteredCategories.map((cat) => {
                const Icon = getIconComponent(cat.icon);
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-left text-xs font-medium transition-all ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10 text-primary'
                        : 'border-subtle bg-elevated/60 text-secondary hover:text-primary'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: cat.color }} />
                    <span className="truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Nota breve */}
        <div>
          <label className="block text-xs font-medium text-secondary mb-1">Nota breve</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              type === 'transfer'
                ? 'Ej. Compra USDT en Binance P2P desde Zinli'
                : 'Ej. Compra de mercado, pago de internet...'
            }
            className="w-full input-base rounded-xl px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={type === 'transfer' && accountId === toAccountId}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50"
        >
          <Check className="w-4 h-4" />
          Guardar {type === 'income' ? 'ingreso' : type === 'transfer' ? 'transferencia' : 'gasto'}
        </button>
      </form>
    </Modal>
  );
}
