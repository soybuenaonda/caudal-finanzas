import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Target,
  Bell,
  ChevronRight,
  Plus,
  CheckCircle2,
  Repeat,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { accountBalanceToUsd } from '../utils/rates';
import {
  addDays,
  formatCurrency,
  formatShortDate,
  getPeriodRange,
  toISODate,
} from '../utils/format';
import { getIconComponent } from '../utils/icons';
import PeriodSelector from '../components/PeriodSelector';
import Modal from '../components/ui/Modal';

function ChartTooltip({ active, payload, label, privacy }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="surface-card rounded-xl px-3 py-2 shadow-xl border-strong text-xs space-y-1">
      {label && <p className="font-semibold text-primary">{label}</p>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-secondary">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.payload?.color }} />
            {entry.name}
          </span>
          <span className="font-semibold text-primary tabular-nums">
            {formatCurrency(entry.value, 'USD', { privacy })}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function OverviewPage({ onNavigate, onOpenQuickAdd }) {
  const {
    state,
    totalNetWorthUsd,
    totalSavingsUsd,
    totalCasheaPendingUsd,
    totalCreditConsumedUsd,
    upcomingReminders,
    addSubscription,
    deleteSubscription,
    paySubscriptionNow,
  } = useFinance();

  const { accounts, categories, transactions, goals, subscriptions, rates, settings } = state;
  const privacy = settings.privacyMode;

  const [period, setPeriod] = useState('month');
  const [customRange, setCustomRange] = useState({
    from: addDays(toISODate(new Date()), -30),
    to: toISODate(new Date()),
  });

  // Modal nueva suscripción
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subForm, setSubForm] = useState({
    name: '',
    amount: '',
    currency: 'USD',
    billingDay: '15',
    accountId: accounts[0]?.id || '',
    categoryId: 'cat_services',
  });

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  const periodTransactions = useMemo(
    () => transactions.filter((tx) => tx.date >= range.from && tx.date <= range.to),
    [transactions, range]
  );

  // Totales de flujo del período (excluyendo transferencias)
  const flowMetrics = useMemo(() => {
    let incomeUsd = 0;
    let expenseUsd = 0;
    let incomeVes = 0;
    let expenseVes = 0;

    periodTransactions.forEach((tx) => {
      if (tx.type === 'income') {
        incomeUsd += Number(tx.usdAmount) || 0;
        incomeVes += Number(tx.vesAmount) || 0;
      } else if (tx.type === 'expense') {
        expenseUsd += Number(tx.usdAmount) || 0;
        expenseVes += Number(tx.vesAmount) || 0;
      }
    });

    return {
      incomeUsd,
      expenseUsd,
      netUsd: incomeUsd - expenseUsd,
      incomeVes,
      expenseVes,
    };
  }, [periodTransactions]);

  // 1. Datos para Gráfico de Dona (Gastos por categoría en el período)
  const categoryChartData = useMemo(() => {
    const map = {};
    periodTransactions.forEach((tx) => {
      if (tx.type !== 'expense') return;
      const cat = categories.find((c) => c.id === tx.categoryId);
      const id = cat?.id || 'other';
      if (!map[id]) {
        map[id] = {
          id,
          name: cat?.name || 'Otros',
          color: cat?.color || '#64748B',
          value: 0,
        };
      }
      map[id].value = Number((map[id].value + (Number(tx.usdAmount) || 0)).toFixed(2));
    });
    return Object.values(map).sort((a, b) => b.value - a.value);
  }, [periodTransactions, categories]);

  // 2. Datos para Gráfico de Barras (Ingresos vs Gastos)
  const barChartData = useMemo(() => {
    const buckets = {};
    const groupByMonth = period === 'year';

    periodTransactions.forEach((tx) => {
      if (tx.type === 'transfer') return;
      const key = groupByMonth ? tx.date.slice(0, 7) : tx.date;
      if (!buckets[key]) {
        buckets[key] = {
          key,
          label: groupByMonth ? key.slice(5) + '/' + key.slice(2, 4) : formatShortDate(key),
          Ingresos: 0,
          Gastos: 0,
        };
      }
      if (tx.type === 'income') {
        buckets[key].Ingresos = Number((buckets[key].Ingresos + (Number(tx.usdAmount) || 0)).toFixed(2));
      } else if (tx.type === 'expense') {
        buckets[key].Gastos = Number((buckets[key].Gastos + (Number(tx.usdAmount) || 0)).toFixed(2));
      }
    });

    return Object.values(buckets).sort((a, b) => a.key.localeCompare(b.key)).slice(-12);
  }, [periodTransactions, period]);

  // 3. Datos para Gráfico de Línea/Área (Evolución de balance acumulado / ahorro)
  const evolutionData = useMemo(() => {
    const sorted = [...transactions]
      .filter((tx) => tx.type !== 'transfer')
      .sort((a, b) => a.date.localeCompare(b.date));

    const byDate = {};
    sorted.forEach((tx) => {
      if (!byDate[tx.date]) byDate[tx.date] = 0;
      byDate[tx.date] += tx.type === 'income' ? Number(tx.usdAmount) || 0 : -(Number(tx.usdAmount) || 0);
    });

    const dates = Object.keys(byDate).sort();
    // Calcular saldo histórico trabajando hacia atrás desde el patrimonio actual
    const totalDelta = dates.reduce((s, d) => s + byDate[d], 0);
    let running = Math.max(0, totalNetWorthUsd - totalDelta);

    return dates.slice(-14).map((d) => {
      running = Number((running + byDate[d]).toFixed(2));
      return {
        date: d,
        label: formatShortDate(d),
        Patrimonio: Math.max(0, running),
      };
    });
  }, [transactions, totalNetWorthUsd]);

  // 4. Distribución de patrimonio por cuenta
  const accountDistribution = useMemo(() => {
    const items = accounts.map((acc) => {
      const usdVal = accountBalanceToUsd(acc.balance, acc.currency, rates, settings.defaultVesRateType);
      return { ...acc, usdVal };
    });
    const totalPos = items.reduce((s, i) => s + Math.max(0, i.usdVal), 0) || 1;
    return items
      .map((i) => ({ ...i, share: Math.max(0, (i.usdVal / totalPos) * 100) }))
      .sort((a, b) => b.usdVal - a.usdVal);
  }, [accounts, rates, settings.defaultVesRateType]);

  // 5. Presupuestos mensuales por categoría (mes actual)
  const monthlyBudgets = useMemo(() => {
    const monthRange = getPeriodRange('month');
    const spentByCat = {};
    transactions
      .filter((tx) => tx.type === 'expense' && tx.date >= monthRange.from && tx.date <= monthRange.to)
      .forEach((tx) => {
        spentByCat[tx.categoryId] = (spentByCat[tx.categoryId] || 0) + (Number(tx.usdAmount) || 0);
      });

    return categories
      .filter((c) => c.type === 'expense' && Number(c.monthlyBudget) > 0)
      .map((c) => {
        const spent = Number((spentByCat[c.id] || 0).toFixed(2));
        const budget = Number(c.monthlyBudget);
        const pct = (spent / budget) * 100;
        return { ...c, spent, budget, pct };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [categories, transactions]);

  const totalVesNetWorth = totalNetWorthUsd * (Number(rates.bcvUsd) || 1);
  const totalGoalsTarget = goals.reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);

  const handleAddSubscription = (e) => {
    e.preventDefault();
    if (!subForm.name.trim() || !Number(subForm.amount)) return;
    addSubscription({
      ...subForm,
      amount: Number(subForm.amount),
      billingDay: Number(subForm.billingDay) || 1,
    });
    setSubForm({
      name: '',
      amount: '',
      currency: 'USD',
      billingDay: '15',
      accountId: accounts[0]?.id || '',
      categoryId: 'cat_services',
    });
    setSubModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Banner de próximos pagos (7 días) */}
      {upcomingReminders.length > 0 && (
        <div className="surface-card rounded-2xl p-3.5 border-amber-500/25 bg-amber-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-primary">
                {upcomingReminders.length} compromiso{upcomingReminders.length > 1 ? 's' : ''} en los próximos 7 días
              </p>
              <p className="text-xs text-secondary mt-0.5">
                {upcomingReminders[0].title} ·{' '}
                <span className="font-medium text-amber-500">
                  {upcomingReminders[0].daysLeft <= 0
                    ? 'Vence hoy / vencido'
                    : `En ${upcomingReminders[0].daysLeft} día${upcomingReminders[0].daysLeft > 1 ? 's' : ''}`}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('commitments')}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-surface border border-subtle text-xs font-medium text-primary hover:bg-elevated shrink-0"
          >
            Ver compromisos
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Encabezado de Sección 1: Finanzas vs Sección 2: Ahorros */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Patrimonio consolidado (Flujo Diario) */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                Finanzas · Patrimonio Consolidado
              </span>
              <p className="text-3xl sm:text-4xl font-bold text-primary tabular-nums mt-2 tracking-tight">
                {formatCurrency(totalNetWorthUsd, 'USD', { privacy })}
              </p>
              <p className="text-xs text-secondary tabular-nums mt-1">
                ≈ {formatCurrency(totalVesNetWorth, 'VES', { privacy })} (tasa BCV)
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => onOpenQuickAdd('income')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/12 text-emerald-500 text-xs font-semibold hover:bg-emerald-500/20 transition-colors"
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                Ingreso
              </button>
              <button
                type="button"
                onClick={() => onOpenQuickAdd('expense')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/12 text-rose-500 text-xs font-semibold hover:bg-rose-500/20 transition-colors"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Gasto
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-subtle">
            <div>
              <p className="text-[11px] text-muted">Ingresos ({period === 'month' ? 'mes' : 'período'})</p>
              <p className="text-sm sm:text-base font-semibold text-emerald-500 tabular-nums mt-0.5">
                {formatCurrency(flowMetrics.incomeUsd, 'USD', { privacy, showSign: true })}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Gastos ({period === 'month' ? 'mes' : 'período'})</p>
              <p className="text-sm sm:text-base font-semibold text-rose-500 tabular-nums mt-0.5">
                {formatCurrency(-flowMetrics.expenseUsd, 'USD', { privacy })}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Balance neto</p>
              <p
                className={`text-sm sm:text-base font-semibold tabular-nums mt-0.5 ${
                  flowMetrics.netUsd >= 0 ? 'text-primary' : 'text-rose-500'
                }`}
              >
                {formatCurrency(flowMetrics.netUsd, 'USD', { privacy, showSign: true })}
              </p>
            </div>
          </div>
        </div>

        {/* Tarjeta separada de Ahorros y Compromisos */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('savings')}
            className="surface-card rounded-2xl p-4 text-left hover:border-emerald-500/40 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <Target className="w-3.5 h-3.5 text-emerald-500" />
                Ahorros y Metas
              </span>
              <ChevronRight className="w-4 h-4 text-muted" />
            </div>
            <div className="flex items-baseline justify-between mt-2">
              <p className="text-2xl font-bold text-primary tabular-nums">
                {formatCurrency(totalSavingsUsd, 'USD', { privacy })}
              </p>
              <span className="text-xs text-muted tabular-nums">
                de {formatCurrency(totalGoalsTarget, 'USD', { privacy })}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-elevated overflow-hidden mt-3">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: `${totalGoalsTarget > 0 ? Math.min(100, (totalSavingsUsd / totalGoalsTarget) * 100) : 0}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-secondary mt-2">
              {goals.length} meta{goals.length !== 1 ? 's' : ''} activa{goals.length !== 1 ? 's' : ''} · Planificador quincenal
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('commitments')}
            className="surface-card rounded-2xl p-4 text-left hover:border-amber-500/40 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Compromisos · Cashea y Crédito
              </span>
              <ChevronRight className="w-4 h-4 text-muted" />
            </div>
            <div className="grid grid-cols-2 gap-3 mt-2.5">
              <div>
                <p className="text-[11px] text-muted">Cashea pendiente</p>
                <p className="text-lg font-bold text-primary tabular-nums">
                  {formatCurrency(totalCasheaPendingUsd, 'USD', { privacy })}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Tarjetas usadas</p>
                <p className="text-lg font-bold text-primary tabular-nums">
                  {formatCurrency(totalCreditConsumedUsd, 'USD', { privacy })}
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Selector de período para los gráficos y métricas */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h3 className="text-sm font-semibold text-primary">Análisis visual del período</h3>
          <p className="text-xs text-muted">
            Del {formatShortDate(range.from)} al {formatShortDate(range.to)} · Todo expresado en USD de referencia
          </p>
        </div>
        <PeriodSelector
          period={period}
          onChange={setPeriod}
          customRange={customRange}
          onCustomChange={setCustomRange}
        />
      </div>

      {/* Fila de Gráficos 1: Dona de Categorías + Barras Ingresos vs Gastos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Dona de gastos por categoría */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-4">
          <h4 className="text-sm font-semibold text-primary">Gastos por categoría</h4>
          <p className="text-xs text-muted mb-3">Distribución porcentual del período</p>

          {categoryChartData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-muted">
              No hay gastos registrados en este período.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 items-center gap-3">
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryChartData.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip privacy={privacy} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {categoryChartData.map((item) => {
                  const pct = flowMetrics.expenseUsd > 0 ? ((item.value / flowMetrics.expenseUsd) * 100).toFixed(0) : 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="text-secondary truncate">{item.name}</span>
                      </span>
                      <span className="font-semibold text-primary tabular-nums shrink-0">
                        {formatCurrency(item.value, 'USD', { privacy })}{' '}
                        <span className="text-muted font-normal">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Barras Ingresos vs Gastos */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-4">
          <h4 className="text-sm font-semibold text-primary">Ingresos vs. Gastos</h4>
          <p className="text-xs text-muted mb-3">Comparativa cronológica del período</p>
          {barChartData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-muted">
              Registra ingresos o gastos para ver la comparativa.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip privacy={privacy} />} />
                  <Bar dataKey="Ingresos" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Gastos" fill="#EF4444" radius={[5, 5, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Fila de Gráficos 2: Evolución de Patrimonio + Distribución por Cuenta */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 surface-card rounded-2xl p-4">
          <h4 className="text-sm font-semibold text-primary">Evolución del saldo consolidado</h4>
          <p className="text-xs text-muted mb-3">Trayectoria estimada en USD a lo largo del tiempo</p>
          {evolutionData.length < 2 ? (
            <div className="h-48 flex items-center justify-center text-xs text-muted">
              Se necesitan al menos 2 días con movimientos para graficar la evolución.
            </div>
          ) : (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolutionData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="caudalBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip privacy={privacy} />} />
                  <Area
                    type="monotone"
                    dataKey="Patrimonio"
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#caudalBalanceGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Distribución del patrimonio por cuenta */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h4 className="text-sm font-semibold text-primary">Patrimonio por cuenta</h4>
                <p className="text-xs text-muted">Distribución actual en USD</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('movements')}
                className="text-xs font-medium text-emerald-500 hover:underline"
              >
                Gestionar
              </button>
            </div>

            {/* Barra proporcional */}
            <div className="w-full h-2.5 rounded-full bg-elevated overflow-hidden flex gap-0.5 mb-4">
              {accountDistribution.map((acc) => (
                <div
                  key={acc.id}
                  style={{ width: `${acc.share}%`, backgroundColor: acc.color }}
                  title={`${acc.name}: ${acc.share.toFixed(1)}%`}
                />
              ))}
            </div>

            <div className="space-y-2.5">
              {accountDistribution.map((acc) => {
                const Icon = getIconComponent(acc.icon);
                return (
                  <div key={acc.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${acc.color}1F`, color: acc.color }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-primary truncate">{acc.name}</p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {formatCurrency(acc.balance, acc.currency, { privacy })}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold text-primary tabular-nums">
                        {formatCurrency(acc.usdVal, 'USD', { privacy })}
                      </p>
                      <p className="text-[10px] text-muted tabular-nums">{acc.share.toFixed(1)}%</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Fila inferior: Presupuestos Mensuales + Suscripciones y Gastos Fijos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Presupuesto mensual por categoría */}
        <div className="lg:col-span-6 surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-semibold text-primary">Presupuestos del mes</h4>
              <p className="text-xs text-muted">Alertas automáticas al 80% y 100%</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('movements')}
              className="text-xs font-medium text-emerald-500 hover:underline"
            >
              Editar límites
            </button>
          </div>

          {monthlyBudgets.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">
              Configura un presupuesto mensual en tus categorías para controlar tus límites.
            </p>
          ) : (
            <div className="space-y-3">
              {monthlyBudgets.slice(0, 6).map((b) => {
                const isOver = b.pct >= 100;
                const isWarn = b.pct >= 80 && b.pct < 100;
                const barColor = isOver ? '#EF4444' : isWarn ? '#F59E0B' : b.color;
                return (
                  <div key={b.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-primary">
                        {b.name}
                        {isOver && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-500 font-semibold">
                            <AlertTriangle className="w-2.5 h-2.5" /> Excedido
                          </span>
                        )}
                        {isWarn && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-500 font-semibold">
                            Cerca ({b.pct.toFixed(0)}%)
                          </span>
                        )}
                      </span>
                      <span className="text-secondary tabular-nums">
                        <strong className="text-primary">{formatCurrency(b.spent, 'USD', { privacy })}</strong> /{' '}
                        {formatCurrency(b.budget, 'USD', { privacy })}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, b.pct)}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Suscripciones y gastos fijos recurrentes (1 clic) */}
        <div className="lg:col-span-6 surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-semibold text-primary">Suscripciones y gastos fijos</h4>
              <p className="text-xs text-muted">Registra el pago mensual en 1 clic</p>
            </div>
            <button
              type="button"
              onClick={() => setSubModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-elevated border border-subtle text-xs font-medium text-primary hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar
            </button>
          </div>

          {subscriptions.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">
              Agrega tus gastos fijos (internet, telefonía, música) para registrarlos en un clic.
            </p>
          ) : (
            <div className="space-y-2">
              {subscriptions.map((sub) => {
                const paidThisMonth =
                  sub.lastPaidDate && sub.lastPaidDate.slice(0, 7) === toISODate(new Date()).slice(0, 7);
                return (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-elevated/60 border border-subtle"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-surface border border-subtle flex items-center justify-center text-secondary shrink-0">
                        <Repeat className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-primary truncate">{sub.name}</p>
                        <p className="text-[11px] text-muted tabular-nums">
                          Día {sub.billingDay} · {formatCurrency(sub.amount, sub.currency, { privacy })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => paySubscriptionNow(sub.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                          paidThisMonth
                            ? 'bg-emerald-500/12 text-emerald-500'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {paidThisMonth ? 'Pagado' : 'Registrar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubscription(sub.id)}
                        aria-label="Eliminar suscripción"
                        className="p-1.5 rounded-lg text-muted hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal nueva suscripción */}
      <Modal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title="Nueva suscripción o gasto fijo"
        subtitle="Podrás registrar su pago mensual con un solo clic desde el Resumen"
      >
        <form onSubmit={handleAddSubscription} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Nombre</label>
            <input
              type="text"
              required
              value={subForm.name}
              onChange={(e) => setSubForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ej. Fibra Óptica, Apple Music, Gimnasio"
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Monto</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={subForm.amount}
                onChange={(e) => setSubForm((p) => ({ ...p, amount: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Moneda</label>
              <select
                value={subForm.currency}
                onChange={(e) => setSubForm((p) => ({ ...p, currency: e.target.value }))}
                className="w-full input-base rounded-xl px-2.5 py-2 text-sm"
              >
                <option value="USD">USD</option>
                <option value="VES">VES (Bs)</option>
                <option value="USDT">USDT</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Día cobro</label>
              <input
                type="number"
                min="1"
                max="31"
                value={subForm.billingDay}
                onChange={(e) => setSubForm((p) => ({ ...p, billingDay: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Cuenta</label>
              <select
                value={subForm.accountId}
                onChange={(e) => setSubForm((p) => ({ ...p, accountId: e.target.value }))}
                className="w-full input-base rounded-xl px-2.5 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Categoría</label>
              <select
                value={subForm.categoryId}
                onChange={(e) => setSubForm((p) => ({ ...p, categoryId: e.target.value }))}
                className="w-full input-base rounded-xl px-2.5 py-2 text-sm"
              >
                {categories
                  .filter((c) => c.type === 'expense')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
          >
            Guardar gasto fijo
          </button>
        </form>
      </Modal>
    </div>
  );
}
