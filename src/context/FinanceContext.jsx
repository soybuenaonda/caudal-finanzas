import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createDemoState, createEmptyState } from '../utils/demoData';
import { loadStateAsync, loadStateSync, saveState, validateBackupPayload } from '../utils/storage';
import { accountBalanceToUsd, computeEquivalents, DEFAULT_RATES, fetchLiveRates } from '../utils/rates';
import { addDays, createId, daysBetween, generateBiweeklyDates, getNextMonthlyDayDate, toISODate } from '../utils/format';
import { buildReminderEvents, triggerBrowserNotification } from '../utils/icsExport';

const FinanceContext = createContext(null);

function normalizeState(raw) {
  const base = createDemoState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    accounts: Array.isArray(raw.accounts) ? raw.accounts : base.accounts,
    categories: Array.isArray(raw.categories) ? raw.categories : base.categories,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : base.transactions,
    casheaPurchases: Array.isArray(raw.casheaPurchases) ? raw.casheaPurchases : [],
    creditCards: Array.isArray(raw.creditCards) ? raw.creditCards : [],
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : [],
    rates: { ...DEFAULT_RATES, ...(raw.rates || {}) },
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      apiKeys: {
        ...base.settings.apiKeys,
        ...(raw.settings?.apiKeys || {}),
      },
    },
  };
}

export function FinanceProvider({ children }) {
  const [state, setState] = useState(() => normalizeState(loadStateSync()));
  const [hydrated, setHydrated] = useState(false);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const notifiedOnceRef = useRef(false);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Hidratación inicial desde IndexedDB
  useEffect(() => {
    let active = true;
    loadStateAsync().then((stored) => {
      if (!active) return;
      if (stored) {
        setState(normalizeState(stored));
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persistencia automática en IndexedDB + localStorage
  useEffect(() => {
    if (!hydrated) return;
    saveState(state);
  }, [state, hydrated]);

  // Sincronización de tema (dark / light) en <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  // Refrescar tasas de cambio en vivo
  const refreshRates = useCallback(
    async ({ silent = false } = {}) => {
      setRatesLoading(true);
      try {
        const result = await fetchLiveRates(state.rates, state.settings.apiKeys);
        setState((prev) => ({
          ...prev,
          rates: {
            ...prev.rates,
            ...result.rates,
            // Si el usuario editó manualmente Binance P2P y ninguna API devolvió P2P, conservar su tasa manual
            binanceP2P:
              result.rates.manualBinance === false || !prev.rates.binanceUserEdited
                ? result.rates.binanceP2P
                : prev.rates.binanceP2P,
          },
        }));
        if (!silent) {
          if (result.anyLive) {
            showToast('Tasas actualizadas en tiempo real.', 'success');
          } else {
            showToast('Sin conexión: usando últimas tasas en caché local.', 'warning');
          }
        }
      } catch {
        if (!silent) showToast('No se pudieron actualizar las tasas (modo offline).', 'warning');
      } finally {
        setRatesLoading(false);
      }
    },
    [state.rates, state.settings.apiKeys, showToast]
  );

  // Actualizar tasas automáticamente al abrir la app si tienen más de 30 minutos
  useEffect(() => {
    if (!hydrated) return;
    const last = state.rates?.updatedAt ? new Date(state.rates.updatedAt).getTime() : 0;
    const stale = Date.now() - last > 30 * 60 * 1000;
    if (stale || state.rates?.status !== 'live') {
      refreshRates({ silent: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Próximos pagos en los próximos 7 días (para banners y Web Notifications)
  const upcomingReminders = useMemo(() => {
    const today = toISODate(new Date());
    const events = buildReminderEvents({
      casheaPurchases: state.casheaPurchases,
      creditCards: state.creditCards,
      goals: state.goals,
    });
    return events
      .map((ev) => ({ ...ev, daysLeft: daysBetween(today, ev.date) }))
      .filter((ev) => ev.daysLeft <= 7)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [state.casheaPurchases, state.creditCards, state.goals]);

  // Disparar notificación web opcional una vez por sesión si hay pagos próximos
  useEffect(() => {
    if (!hydrated || notifiedOnceRef.current) return;
    if (!state.settings.notificationsEnabled) return;
    if (upcomingReminders.length === 0) return;

    notifiedOnceRef.current = true;
    const urgent = upcomingReminders.filter((r) => r.daysLeft <= 3);
    if (urgent.length > 0) {
      triggerBrowserNotification(
        `Caudal: ${urgent.length} compromiso${urgent.length > 1 ? 's' : ''} próximo${urgent.length > 1 ? 's' : ''}`,
        urgent[0].title
      );
    }
  }, [hydrated, state.settings.notificationsEnabled, upcomingReminders]);

  // =========================================================
  // ACCIONES DE CONFIGURACIÓN Y TASAS
  // =========================================================
  const updateSettings = useCallback((patch) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        apiKeys: patch.apiKeys ? { ...prev.settings.apiKeys, ...patch.apiKeys } : prev.settings.apiKeys,
      },
    }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        privacyMode: !prev.settings.privacyMode,
      },
    }));
  }, []);

  const updateManualRates = useCallback(
    (patch) => {
      setState((prev) => ({
        ...prev,
        rates: {
          ...prev.rates,
          ...patch,
          ...(patch.binanceP2P !== undefined ? { binanceUserEdited: true, manualBinance: true } : {}),
          updatedAt: new Date().toISOString(),
          sources: {
            ...prev.rates.sources,
            ...(patch.binanceP2P !== undefined ? { binance: 'Manual' } : {}),
            ...(patch.bcvUsd !== undefined ? { bcv: 'Manual' } : {}),
            ...(patch.paralelo !== undefined ? { paralelo: 'Manual' } : {}),
          },
        },
      }));
      showToast('Tasa guardada en caché local.', 'success');
    },
    [showToast]
  );

  // =========================================================
  // ACCIONES DE CUENTAS
  // =========================================================
  const addAccount = useCallback(
    (accountInput) => {
      const acc = {
        id: createId('acc'),
        name: accountInput.name.trim(),
        currency: accountInput.currency || 'USD',
        balance: Number(accountInput.balance) || 0,
        icon: accountInput.icon || 'Wallet',
        color: accountInput.color || '#10B981',
        type: accountInput.type || 'bank',
      };
      setState((prev) => ({ ...prev, accounts: [...prev.accounts, acc] }));
      showToast(`Cuenta "${acc.name}" creada.`);
      return acc;
    },
    [showToast]
  );

  const updateAccount = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === id ? { ...a, ...patch, balance: patch.balance !== undefined ? Number(patch.balance) || 0 : a.balance } : a
        ),
      }));
      showToast('Cuenta actualizada.');
    },
    [showToast]
  );

  const deleteAccount = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));
      showToast('Cuenta eliminada.', 'warning');
    },
    [showToast]
  );

  // =========================================================
  // ACCIONES DE CATEGORÍAS Y PRESUPUESTOS
  // =========================================================
  const addCategory = useCallback(
    (catInput) => {
      const cat = {
        id: createId('cat'),
        name: catInput.name.trim(),
        type: catInput.type || 'expense',
        icon: catInput.icon || 'Tag',
        color: catInput.color || '#10B981',
        monthlyBudget: Number(catInput.monthlyBudget) || 0,
      };
      setState((prev) => ({ ...prev, categories: [...prev.categories, cat] }));
      showToast(`Categoría "${cat.name}" creada.`);
      return cat;
    },
    [showToast]
  );

  const updateCategory = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id
            ? {
                ...c,
                ...patch,
                monthlyBudget:
                  patch.monthlyBudget !== undefined ? Number(patch.monthlyBudget) || 0 : c.monthlyBudget,
              }
            : c
        ),
      }));
      showToast('Categoría actualizada.');
    },
    [showToast]
  );

  const deleteCategory = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      showToast('Categoría eliminada.', 'warning');
    },
    [showToast]
  );

  // =========================================================
  // ACCIONES DE MOVIMIENTOS (INGRESOS, GASTOS, TRANSFERENCIAS)
  // =========================================================
  const addTransaction = useCallback(
    (txInput) => {
      const amount = Number(txInput.amount) || 0;
      if (amount <= 0) return null;

      setState((prev) => {
        const rateType = txInput.rateType || prev.settings.defaultRateType || 'bcv';
        const customRate = txInput.customRate ? Number(txInput.customRate) : null;
        const eq = computeEquivalents(amount, txInput.currency, rateType, prev.rates, customRate);

        const fromAcc = prev.accounts.find((a) => a.id === txInput.accountId);
        const toAcc = txInput.toAccountId ? prev.accounts.find((a) => a.id === txInput.toAccountId) : null;

        // Calcular monto acreditado en cuenta destino para transferencias multimoneda
        let toAmount = amount;
        let toCurrency = fromAcc?.currency || txInput.currency;
        if (txInput.type === 'transfer' && toAcc) {
          toCurrency = toAcc.currency;
          if (txInput.toAmount && Number(txInput.toAmount) > 0) {
            toAmount = Number(txInput.toAmount);
          } else if (txInput.currency === toAcc.currency) {
            toAmount = amount;
          } else if ((txInput.currency === 'USD' || txInput.currency === 'USDT') && toAcc.currency === 'VES') {
            toAmount = Number((amount * eq.appliedRate).toFixed(2));
          } else if (txInput.currency === 'VES' && (toAcc.currency === 'USD' || toAcc.currency === 'USDT')) {
            toAmount = eq.appliedRate > 0 ? Number((amount / eq.appliedRate).toFixed(2)) : amount;
          } else if (txInput.currency === 'EUR' && toAcc.currency === 'VES') {
            toAmount = Number((amount * eq.appliedRate).toFixed(2));
          } else if (txInput.currency === 'VES' && toAcc.currency === 'EUR') {
            toAmount = eq.appliedRate > 0 ? Number((amount / eq.appliedRate).toFixed(2)) : amount;
          } else {
            toAmount = eq.usdAmount;
          }
        }

        const newTx = {
          id: createId('tx'),
          type: txInput.type,
          amount,
          currency: txInput.currency || fromAcc?.currency || 'USD',
          toAmount: txInput.type === 'transfer' ? toAmount : undefined,
          toCurrency: txInput.type === 'transfer' ? toCurrency : undefined,
          feeUsd: txInput.type === 'transfer' ? Number(txInput.feeUsd) || 0 : undefined,
          effectiveRate: txInput.type === 'transfer' && txInput.effectiveRate ? Number(txInput.effectiveRate) : undefined,
          rateType,
          appliedRate:
            txInput.type === 'transfer' && txInput.effectiveRate && (txInput.currency === 'VES' || toCurrency === 'VES')
              ? Number(txInput.effectiveRate)
              : eq.appliedRate,
          usdAmount: eq.usdAmount,
          vesAmount: eq.vesAmount,
          accountId: txInput.accountId,
          toAccountId: txInput.type === 'transfer' ? txInput.toAccountId : null,
          categoryId: txInput.type === 'transfer' ? null : txInput.categoryId || null,
          date: txInput.date || toISODate(new Date()),
          note: (txInput.note || '').trim(),
          tag: (txInput.tag || '').trim(),
        };

        // Actualizar saldos de cuentas respetando la moneda de cada cuenta
        const nextAccounts = prev.accounts.map((acc) => {
          if (txInput.type === 'income' && acc.id === newTx.accountId) {
            const delta =
              acc.currency === newTx.currency
                ? amount
                : acc.currency === 'VES'
                  ? eq.vesAmount
                  : eq.usdAmount;
            return { ...acc, balance: Number((acc.balance + delta).toFixed(2)) };
          }
          if (txInput.type === 'expense' && acc.id === newTx.accountId) {
            const delta =
              acc.currency === newTx.currency
                ? amount
                : acc.currency === 'VES'
                  ? eq.vesAmount
                  : eq.usdAmount;
            return { ...acc, balance: Number((acc.balance - delta).toFixed(2)) };
          }
          if (txInput.type === 'transfer') {
            if (acc.id === newTx.accountId) {
              const outDelta =
                acc.currency === newTx.currency
                  ? amount
                  : acc.currency === 'VES'
                    ? eq.vesAmount
                    : eq.usdAmount;
              return { ...acc, balance: Number((acc.balance - outDelta).toFixed(2)) };
            }
            if (acc.id === newTx.toAccountId) {
              return { ...acc, balance: Number((acc.balance + toAmount).toFixed(2)) };
            }
          }
          return acc;
        });

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: [newTx, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
        };
      });

      const label =
        txInput.type === 'income'
          ? 'Ingreso registrado.'
          : txInput.type === 'transfer'
            ? 'Transferencia registrada.'
            : 'Gasto registrado.';
      showToast(label, 'success');
      return true;
    },
    [showToast]
  );

  const deleteTransaction = useCallback(
    (txId) => {
      setState((prev) => {
        const tx = prev.transactions.find((t) => t.id === txId);
        if (!tx) return prev;

        // Revertir efecto en saldos de cuentas
        const nextAccounts = prev.accounts.map((acc) => {
          if (tx.type === 'income' && acc.id === tx.accountId) {
            const delta = acc.currency === tx.currency ? tx.amount : acc.currency === 'VES' ? tx.vesAmount : tx.usdAmount;
            return { ...acc, balance: Number((acc.balance - delta).toFixed(2)) };
          }
          if (tx.type === 'expense' && acc.id === tx.accountId) {
            const delta = acc.currency === tx.currency ? tx.amount : acc.currency === 'VES' ? tx.vesAmount : tx.usdAmount;
            return { ...acc, balance: Number((acc.balance + delta).toFixed(2)) };
          }
          if (tx.type === 'transfer') {
            if (acc.id === tx.accountId) {
              const outDelta = acc.currency === tx.currency ? tx.amount : acc.currency === 'VES' ? tx.vesAmount : tx.usdAmount;
              return { ...acc, balance: Number((acc.balance + outDelta).toFixed(2)) };
            }
            if (acc.id === tx.toAccountId) {
              return { ...acc, balance: Number((acc.balance - (tx.toAmount ?? tx.amount)).toFixed(2)) };
            }
          }
          return acc;
        });

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: prev.transactions.filter((t) => t.id !== txId),
        };
      });
      showToast('Movimiento eliminado y saldo revertido.', 'warning');
    },
    [showToast]
  );

  // =========================================================
  // ACCIONES DE COMPROMISOS: CASHEA Y TARJETAS DE CRÉDITO
  // =========================================================
  const addCasheaPurchase = useCallback(
    ({
      title,
      totalAmount,
      initialPayment,
      purchaseDate,
      installmentsCount = 3,
      intervalDays = 14,
      alreadyPaidCount = 0,
      accountId,
      deductInitial = false,
    }) => {
      const total = Number(totalAmount) || 0;
      const initial = Math.min(total, Number(initialPayment) || 0);
      const count = Math.max(1, Math.min(12, Number(installmentsCount) || 3));
      const interval = Math.max(7, Number(intervalDays) || 14);
      const prePaid = Math.max(0, Math.min(count, Number(alreadyPaidCount) || 0));
      const financed = Math.max(0, total - initial);
      const baseInstallment = Math.round((financed / count) * 100) / 100;

      const installments = Array.from({ length: count }, (_, idx) => {
        const isLast = idx === count - 1;
        const amount = isLast
          ? Math.max(0, Math.round((financed - baseInstallment * (count - 1)) * 100) / 100)
          : baseInstallment;
        const dueDate = addDays(purchaseDate || toISODate(new Date()), interval * (idx + 1));
        const isPrePaid = idx < prePaid;
        return {
          number: idx + 1,
          amount,
          dueDate,
          status: isPrePaid ? 'paid' : 'pending',
          paidAt: isPrePaid ? dueDate : null,
          paidAccountId: null,
        };
      });

      const purchase = {
        id: createId('csh'),
        title: title.trim(),
        totalAmount: total,
        initialPayment: initial,
        purchaseDate: purchaseDate || toISODate(new Date()),
        installmentsCount: count,
        intervalDays: interval,
        accountId: accountId || null,
        installments,
      };

      setState((prev) => ({
        ...prev,
        casheaPurchases: [purchase, ...prev.casheaPurchases],
      }));

      if (deductInitial && initial > 0 && accountId) {
        addTransaction({
          type: 'expense',
          amount: initial,
          currency: 'USD',
          rateType: 'bcv',
          accountId,
          categoryId: 'cat_routine',
          date: purchase.purchaseDate,
          note: `Inicial Cashea: ${purchase.title}`,
          tag: 'Cashea',
        });
      } else {
        showToast(`Compra Cashea "${purchase.title}" registrada.`);
      }
      return purchase;
    },
    [addTransaction, showToast]
  );

  const payCasheaInstallment = useCallback(
    ({ purchaseId, installmentNumber, accountId, rateType = 'bcv', deductFromAccount = true }) => {
      const purchase = state.casheaPurchases.find((p) => p.id === purchaseId);
      const inst = purchase?.installments.find((i) => i.number === installmentNumber);
      if (!purchase || !inst || inst.status === 'paid') return;

      const acc = deductFromAccount ? state.accounts.find((a) => a.id === accountId) : null;
      const eq = computeEquivalents(inst.amount, 'USD', rateType, state.rates);
      const today = toISODate(new Date());

      // Solo descontar de la cuenta y crear gasto si el usuario marcó la opción
      if (deductFromAccount && acc) {
        addTransaction({
          type: 'expense',
          amount: acc.currency === 'VES' ? eq.vesAmount : inst.amount,
          currency: acc.currency === 'VES' ? 'VES' : 'USD',
          rateType,
          accountId: acc.id,
          categoryId: 'cat_routine',
          date: today,
          note: `Cuota Cashea #${inst.number}/${purchase.installments.length} · ${purchase.title}`,
          tag: 'Cashea',
        });
      }

      setState((prev) => ({
        ...prev,
        casheaPurchases: prev.casheaPurchases.map((p) => {
          if (p.id !== purchaseId) return p;
          return {
            ...p,
            installments: p.installments.map((i) =>
              i.number === installmentNumber
                ? {
                    ...i,
                    status: 'paid',
                    paidAt: today,
                    paidAccountId: deductFromAccount ? accountId || null : null,
                  }
                : i
            ),
          };
        }),
      }));

      showToast(
        deductFromAccount
          ? `Cuota #${inst.number} de "${purchase.title}" pagada y descontada.`
          : `Cuota #${inst.number} marcada como pagada (sin descontar saldo).`
      );
    },
    [state.casheaPurchases, state.accounts, state.rates, addTransaction, showToast]
  );

  const deleteCasheaPurchase = useCallback(
    (purchaseId) => {
      setState((prev) => ({
        ...prev,
        casheaPurchases: prev.casheaPurchases.filter((p) => p.id !== purchaseId),
      }));
      showToast('Registro de Cashea eliminado.', 'warning');
    },
    [showToast]
  );

  const addCreditCard = useCallback(
    (cardInput) => {
      const card = {
        id: createId('cc'),
        name: cardInput.name.trim(),
        currency: cardInput.currency || 'USD',
        limit: Number(cardInput.limit) || 0,
        consumed: Number(cardInput.consumed) || 0,
        cutoffDay: Math.max(1, Math.min(31, Number(cardInput.cutoffDay) || 15)),
        paymentDueDay: Math.max(1, Math.min(31, Number(cardInput.paymentDueDay) || 25)),
        history: [],
      };
      setState((prev) => ({ ...prev, creditCards: [...prev.creditCards, card] }));
      showToast(`Tarjeta "${card.name}" agregada.`);
      return card;
    },
    [showToast]
  );

  const recordCardMovement = useCallback(
    ({ cardId, kind, amount, note, accountId, rateType = 'bcv' }) => {
      const val = Number(amount) || 0;
      if (val <= 0) return;
      const card = state.creditCards.find((c) => c.id === cardId);
      if (!card) return;
      const today = toISODate(new Date());

      setState((prev) => ({
        ...prev,
        creditCards: prev.creditCards.map((c) => {
          if (c.id !== cardId) return c;
          const nextConsumed =
            kind === 'charge'
              ? Number((c.consumed + val).toFixed(2))
              : Math.max(0, Number((c.consumed - val).toFixed(2)));
          return {
            ...c,
            consumed: nextConsumed,
            history: [
              { id: createId('cch'), type: kind, amount: val, date: today, note: (note || '').trim() },
              ...(c.history || []),
            ],
          };
        }),
      }));

      // Si es pago de tarjeta desde una cuenta, descontarlo de esa cuenta
      if (kind === 'payment' && accountId) {
        const acc = state.accounts.find((a) => a.id === accountId);
        if (acc) {
          const eq = computeEquivalents(val, card.currency || 'USD', rateType, state.rates);
          addTransaction({
            type: 'expense',
            amount: acc.currency === 'VES' ? eq.vesAmount : val,
            currency: acc.currency === 'VES' ? 'VES' : card.currency || 'USD',
            rateType,
            accountId: acc.id,
            categoryId: 'cat_routine',
            date: today,
            note: `Pago tarjeta ${card.name}${note ? ` · ${note}` : ''}`,
            tag: 'Crédito',
          });
          return;
        }
      }

      showToast(kind === 'charge' ? 'Consumo registrado en tarjeta.' : 'Pago de tarjeta registrado.');
    },
    [state.creditCards, state.accounts, state.rates, addTransaction, showToast]
  );

  const deleteCreditCard = useCallback(
    (cardId) => {
      setState((prev) => ({
        ...prev,
        creditCards: prev.creditCards.filter((c) => c.id !== cardId),
      }));
      showToast('Tarjeta eliminada.', 'warning');
    },
    [showToast]
  );

  // =========================================================
  // ACCIONES DE METAS Y AHORROS
  // =========================================================
  const addGoal = useCallback(
    (goalInput) => {
      const targetAmount = Math.max(1, Number(goalInput.targetAmount) || 0);
      const currentAmount = Math.max(0, Number(goalInput.currentAmount) || 0);
      const targetDate = goalInput.targetDate || addDays(toISODate(new Date()), 120);

      // Si el usuario activa recordatorio quincenal y no trae calendario, calcular cuotas quincenales automáticamente
      let schedule = Array.isArray(goalInput.schedule) ? goalInput.schedule : [];
      if (goalInput.biweeklyReminder && schedule.length === 0) {
        const remaining = Math.max(0, targetAmount - currentAmount);
        const days = Math.max(15, daysBetween(toISODate(new Date()), targetDate));
        const estQuincenas = Math.max(1, Math.min(48, Math.round(days / 15)));
        const dates = generateBiweeklyDates(new Date(), estQuincenas);
        const perQ = Math.round((remaining / estQuincenas) * 100) / 100;
        schedule = dates.map((d, idx) => ({
          id: createId('q'),
          date: d.date,
          label: d.label,
          quincenaNumber: idx + 1,
          amount:
            idx === estQuincenas - 1
              ? Math.max(0.01, Math.round((remaining - perQ * (estQuincenas - 1)) * 100) / 100)
              : perQ,
          completed: false,
          completedAt: null,
        }));
      }

      const goal = {
        id: createId('goal'),
        name: goalInput.name.trim(),
        targetAmount,
        currentAmount,
        targetDate,
        accountId: goalInput.accountId || '',
        biweeklyReminder: Boolean(goalInput.biweeklyReminder),
        planType: goalInput.planType || 'fixed',
        color: goalInput.color || '#10B981',
        schedule,
      };

      setState((prev) => ({ ...prev, goals: [goal, ...prev.goals] }));
      showToast(`Meta "${goal.name}" creada.`);
      return goal;
    },
    [showToast]
  );

  const updateGoal = useCallback(
    (goalId, patch) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? { ...g, ...patch } : g)),
      }));
      showToast('Meta actualizada.');
    },
    [showToast]
  );

  const deleteGoal = useCallback(
    (goalId) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== goalId),
      }));
      showToast('Meta eliminada.', 'warning');
    },
    [showToast]
  );

  const contributeToGoal = useCallback(
    (goalId, amount) => {
      const val = Number(amount) || 0;
      if (val <= 0) return;
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? { ...g, currentAmount: Number((g.currentAmount + val).toFixed(2)) }
            : g
        ),
      }));
      showToast(`Abono de $${val.toFixed(2)} sumado a tu meta.`);
    },
    [showToast]
  );

  const toggleGoalScheduleItem = useCallback(
    (goalId, itemId) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          let delta = 0;
          const nextSchedule = (g.schedule || []).map((item) => {
            if (item.id !== itemId) return item;
            const nextCompleted = !item.completed;
            delta = nextCompleted ? item.amount : -item.amount;
            return {
              ...item,
              completed: nextCompleted,
              completedAt: nextCompleted ? toISODate(new Date()) : null,
            };
          });
          return {
            ...g,
            currentAmount: Math.max(0, Number((g.currentAmount + delta).toFixed(2))),
            schedule: nextSchedule,
          };
        }),
      }));
    },
    []
  );

  const applyPlanToGoal = useCallback(
    ({ goalId, newGoalName, accountId, plan }) => {
      if (goalId === '__new__') {
        const created = addGoal({
          name: newGoalName?.trim() || 'Nueva meta de ahorro',
          targetAmount: plan.total,
          currentAmount: 0,
          targetDate: plan.endDate,
          accountId: accountId || state.accounts[0]?.id || '',
          biweeklyReminder: true,
          planType: plan.id,
          schedule: plan.schedule,
        });
        showToast(`Plan "${plan.name}" aplicado a nueva meta "${created.name}".`);
        return created;
      }

      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          return {
            ...g,
            targetAmount: Math.max(g.targetAmount, Number((g.currentAmount + plan.total).toFixed(2))),
            targetDate: plan.endDate || g.targetDate,
            biweeklyReminder: true,
            planType: plan.id,
            schedule: plan.schedule,
          };
        }),
      }));
      showToast(`Plan "${plan.name}" aplicado al calendario quincenal de tu meta.`);
      return true;
    },
    [addGoal, state.accounts, showToast]
  );

  // =========================================================
  // ACCIONES DE SUSCRIPCIONES / GASTOS FIJOS
  // =========================================================
  const addSubscription = useCallback(
    (subInput) => {
      const sub = {
        id: createId('sub'),
        name: subInput.name.trim(),
        amount: Number(subInput.amount) || 0,
        currency: subInput.currency || 'USD',
        rateType: subInput.rateType || 'bcv',
        billingDay: Math.max(1, Math.min(31, Number(subInput.billingDay) || 1)),
        accountId: subInput.accountId || state.accounts[0]?.id || '',
        categoryId: subInput.categoryId || 'cat_services',
        lastPaidDate: null,
      };
      setState((prev) => ({ ...prev, subscriptions: [...prev.subscriptions, sub] }));
      showToast(`Suscripción "${sub.name}" guardada.`);
    },
    [state.accounts, showToast]
  );

  const deleteSubscription = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.filter((s) => s.id !== id),
      }));
      showToast('Suscripción eliminada.', 'warning');
    },
    [showToast]
  );

  const paySubscriptionNow = useCallback(
    (subId) => {
      const sub = state.subscriptions.find((s) => s.id === subId);
      if (!sub) return;
      const today = toISODate(new Date());
      addTransaction({
        type: 'expense',
        amount: sub.amount,
        currency: sub.currency,
        rateType: sub.rateType || 'bcv',
        accountId: sub.accountId,
        categoryId: sub.categoryId,
        date: today,
        note: `Gasto fijo · ${sub.name}`,
        tag: 'Suscripción',
      });
      setState((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) =>
          s.id === subId ? { ...s, lastPaidDate: today } : s
        ),
      }));
    },
    [state.subscriptions, addTransaction]
  );

  // =========================================================
  // RESPALDO JSON Y RESETEO DE DATOS DE EJEMPLO
  // =========================================================
  const resetToEmpty = useCallback(() => {
    setState((prev) => createEmptyState(prev.rates, prev.settings));
    showToast('Datos de ejemplo borrados. ¡Listo para empezar en cero!', 'success');
  }, [showToast]);

  const loadDemoData = useCallback(() => {
    setState((prev) => {
      const demo = createDemoState();
      return {
        ...demo,
        rates: prev.rates,
        settings: prev.settings,
      };
    });
    showToast('Datos de demostración cargados.', 'info');
  }, [showToast]);

  const importBackupJson = useCallback(
    (rawPayload) => {
      const result = validateBackupPayload(rawPayload);
      if (!result.valid) {
        showToast(result.error, 'error');
        return false;
      }
      setState(normalizeState(result.data));
      showToast('Respaldo JSON restaurado correctamente.', 'success');
      return true;
    },
    [showToast]
  );

  const exportBackupJson = useCallback(() => {
    const payload = {
      app: 'Caudal Finanzas VE',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `caudal-respaldo-${toISODate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON descargado.');
  }, [state, showToast]);

  // Métricas derivadas globales
  const totalNetWorthUsd = useMemo(
    () =>
      state.accounts.reduce(
        (sum, acc) => sum + accountBalanceToUsd(acc.balance, acc.currency, state.rates, state.settings.defaultVesRateType),
        0
      ),
    [state.accounts, state.rates, state.settings.defaultVesRateType]
  );

  const totalSavingsUsd = useMemo(
    () => state.goals.reduce((sum, g) => sum + (Number(g.currentAmount) || 0), 0),
    [state.goals]
  );

  const totalCasheaPendingUsd = useMemo(
    () =>
      state.casheaPurchases.reduce(
        (sum, p) =>
          sum +
          (p.installments || [])
            .filter((i) => i.status !== 'paid')
            .reduce((s, i) => s + (Number(i.amount) || 0), 0),
        0
      ),
    [state.casheaPurchases]
  );

  const totalCreditConsumedUsd = useMemo(
    () => state.creditCards.reduce((sum, c) => sum + (Number(c.consumed) || 0), 0),
    [state.creditCards]
  );

  const value = {
    state,
    hydrated,
    ratesLoading,
    toast,
    showToast,
    upcomingReminders,
    totalNetWorthUsd,
    totalSavingsUsd,
    totalCasheaPendingUsd,
    totalCreditConsumedUsd,
    refreshRates,
    updateManualRates,
    updateSettings,
    toggleTheme,
    togglePrivacyMode,
    addAccount,
    updateAccount,
    deleteAccount,
    addCategory,
    updateCategory,
    deleteCategory,
    addTransaction,
    deleteTransaction,
    addCasheaPurchase,
    payCasheaInstallment,
    deleteCasheaPurchase,
    addCreditCard,
    recordCardMovement,
    deleteCreditCard,
    addGoal,
    updateGoal,
    deleteGoal,
    contributeToGoal,
    toggleGoalScheduleItem,
    applyPlanToGoal,
    addSubscription,
    deleteSubscription,
    paySubscriptionNow,
    resetToEmpty,
    loadDemoData,
    importBackupJson,
    exportBackupJson,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
