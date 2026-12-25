import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Target,
  Plus,
  Calculator,
  CheckCircle2,
  Circle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Trash2,
  CalendarPlus,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  addDays,
  daysBetween,
  formatCurrency,
  formatFullDate,
  toISODate,
} from '../utils/format';
import { buildSavingsPlans } from '../utils/savingsPlans';
import { buildReminderEvents, downloadIcsFile } from '../utils/icsExport';
import { COLOR_PALETTE } from '../utils/icons';
import Modal from '../components/ui/Modal';

export default function SavingsPage() {
  const {
    state,
    totalSavingsUsd,
    addGoal,
    deleteGoal,
    contributeToGoal,
    toggleGoalScheduleItem,
    applyPlanToGoal,
    showToast,
  } = useFinance();

  const { goals, accounts, settings } = state;
  const privacy = settings.privacyMode;
  const today = toISODate(new Date());

  const [subTab, setSubTab] = useState('goals'); // 'goals' | 'simulator'
  const [expandedGoalId, setExpandedGoalId] = useState(goals[0]?.id || null);

  // Modal nueva meta
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalForm, setGoalForm] = useState({
    name: '',
    targetAmount: '',
    currentAmount: '0',
    targetDate: addDays(today, 150),
    accountId: accounts.find((a) => a.currency === 'USDT' || a.currency === 'USD')?.id || accounts[0]?.id || '',
    biweeklyReminder: true,
    color: '#10B981',
  });

  // Modal abono rápido
  const [depositGoal, setDepositGoal] = useState(null);
  const [depositAmount, setDepositAmount] = useState('');

  // Estado del Simulador / Generador de Planes de Ahorro
  const [simTarget, setSimTarget] = useState('600');
  const [simUnit, setSimUnit] = useState('quincenas'); // 'months' | 'quincenas'
  const [simDuration, setSimDuration] = useState('12');
  const [simIncome, setSimIncome] = useState('300');
  const [simPercent, setSimPercent] = useState('20');
  const [selectedPlanId, setSelectedPlanId] = useState('fixed');

  // Modal "Aplicar este plan a mi meta"
  const [applyModalPlan, setApplyModalPlan] = useState(null);
  const [applyTargetGoalId, setApplyTargetGoalId] = useState(goals[0]?.id || '__new__');
  const [applyNewGoalName, setApplyNewGoalName] = useState('');
  const [applyAccountId, setApplyAccountId] = useState(accounts[0]?.id || '');

  const effectiveQuincenas = useMemo(() => {
    const val = Math.max(1, Number(simDuration) || 1);
    return simUnit === 'months' ? val * 2 : val;
  }, [simDuration, simUnit]);

  const comparedPlans = useMemo(
    () =>
      buildSavingsPlans({
        targetAmount: Number(simTarget) || 100,
        quincenas: effectiveQuincenas,
        biweeklyIncome: Number(simIncome) || 0,
        incomePercent: Number(simPercent) || 20,
      }),
    [simTarget, effectiveQuincenas, simIncome, simPercent]
  );

  const selectedPlan = comparedPlans.find((p) => p.id === selectedPlanId) || comparedPlans[0];

  const totalTargetUsd = goals.reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);

  const handleCreateGoal = (e) => {
    e.preventDefault();
    if (!goalForm.name.trim() || !Number(goalForm.targetAmount)) return;
    const created = addGoal(goalForm);
    setExpandedGoalId(created.id);
    setGoalForm({
      name: '',
      targetAmount: '',
      currentAmount: '0',
      targetDate: addDays(today, 150),
      accountId: accounts[0]?.id || '',
      biweeklyReminder: true,
      color: '#10B981',
    });
    setGoalModalOpen(false);
  };

  const handleDeposit = (e) => {
    e.preventDefault();
    if (!depositGoal || !Number(depositAmount)) return;
    contributeToGoal(depositGoal.id, Number(depositAmount));
    setDepositGoal(null);
    setDepositAmount('');
  };

  const openApplyPlan = (plan) => {
    setApplyModalPlan(plan);
    setApplyTargetGoalId(goals[0]?.id || '__new__');
    setApplyNewGoalName('');
    setApplyAccountId(accounts[0]?.id || '');
  };

  const handleConfirmApplyPlan = (e) => {
    e.preventDefault();
    if (!applyModalPlan) return;
    const res = applyPlanToGoal({
      goalId: applyTargetGoalId,
      newGoalName: applyNewGoalName,
      accountId: applyAccountId,
      plan: applyModalPlan,
    });
    setApplyModalPlan(null);
    setSubTab('goals');
    if (res && typeof res === 'object' && res.id) {
      setExpandedGoalId(res.id);
    } else if (applyTargetGoalId !== '__new__') {
      setExpandedGoalId(applyTargetGoalId);
    }
  };

  const handleExportSavingsIcs = () => {
    const events = buildReminderEvents({ goals });
    if (events.length === 0) {
      showToast('Activa recordatorios quincenales en alguna meta para exportar al calendario.', 'warning');
      return;
    }
    downloadIcsFile(events, 'caudal-ahorro-quincenal.ics');
    showToast(`Exportados ${events.length} recordatorios quincenales (15 y último).`);
  };

  return (
    <div className="space-y-5">
      {/* Encabezado de Ahorros separado del Flujo Diario */}
      <div className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
            <Target className="w-3.5 h-3.5 text-emerald-500" />
            Ahorros y Metas Independientes
          </span>
          <div className="flex items-baseline gap-2.5 mt-1.5">
            <p className="text-3xl font-bold text-primary tabular-nums">
              {formatCurrency(totalSavingsUsd, 'USD', { privacy })}
            </p>
            <span className="text-xs text-muted tabular-nums">
              de {formatCurrency(totalTargetUsd, 'USD', { privacy })} en metas
            </span>
          </div>
          <p className="text-xs text-secondary mt-1">
            Calendario quincenal automático los días <strong>15 y último</strong> de cada mes (28, 29, 30 o 31).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSavingsIcs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-elevated border border-subtle text-xs font-medium text-primary hover:opacity-90"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-emerald-500" />
            Exportar quincenas (.ics)
          </button>
          <button
            type="button"
            onClick={() => setGoalModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Nueva meta
          </button>
        </div>
      </div>

      {/* Pestañas: Mis Metas vs Generador de Planes */}
      <div className="inline-flex p-1 rounded-xl bg-surface border border-subtle">
        <button
          type="button"
          onClick={() => setSubTab('goals')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'goals' ? 'bg-emerald-600 text-white' : 'text-secondary hover:text-primary'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          Mis metas ({goals.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('simulator')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'simulator' ? 'bg-emerald-600 text-white' : 'text-secondary hover:text-primary'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          Generador de planes
        </button>
      </div>

      {/* =======================================================
          SUB-VISTA 1: METAS DE AHORRO Y CHECKLIST QUINCENAL
         ======================================================= */}
      {subTab === 'goals' && (
        <div className="space-y-4">
          {goals.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-primary">Aún no tienes metas de ahorro</p>
              <p className="text-xs text-muted max-w-md mx-auto">
                Crea una meta como "Fondo de emergencia" o prueba el Generador de planes para comparar 4 estrategias quincenales.
              </p>
              <div className="pt-2 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  Crear meta
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('simulator')}
                  className="px-3.5 py-2 rounded-xl bg-elevated border border-subtle text-primary text-xs font-semibold"
                >
                  Abrir simulador
                </button>
              </div>
            </div>
          ) : (
            goals.map((goal) => {
              const target = Number(goal.targetAmount) || 1;
              const saved = Number(goal.currentAmount) || 0;
              const pct = Math.min(100, (saved / target) * 100);
              const remaining = Math.max(0, target - saved);
              const daysLeft = goal.targetDate ? daysBetween(today, goal.targetDate) : null;
              const account = accounts.find((a) => a.id === goal.accountId);
              const isExpanded = expandedGoalId === goal.id;
              const nextPending = (goal.schedule || []).find((q) => !q.completed);

              return (
                <div key={goal.id} className="surface-card rounded-2xl overflow-hidden">
                  <div className="p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: goal.color || '#10B981' }}
                          />
                          <h4 className="text-base font-semibold text-primary">{goal.name}</h4>
                          {goal.biweeklyReminder && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/12 text-emerald-500">
                              <CalendarClock className="w-3 h-3" />
                              15 y último
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted">
                          {account ? `Guardado en ${account.name}` : 'Sin cuenta asignada'}
                          {goal.targetDate ? ` · Meta: ${formatFullDate(goal.targetDate)}` : ''}
                          {daysLeft !== null
                            ? daysLeft >= 0
                              ? ` (${daysLeft} días restantes)`
                              : ' (plazo cumplido)'
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDepositGoal(goal);
                            setDepositAmount(nextPending ? String(nextPending.amount) : '');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                        >
                          + Abonar
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteGoal(goal.id)}
                          aria-label="Eliminar meta"
                          className="p-1.5 rounded-xl text-muted hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progreso */}
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs tabular-nums">
                        <span>
                          <strong className="text-lg font-bold text-primary">
                            {formatCurrency(saved, 'USD', { privacy })}
                          </strong>{' '}
                          <span className="text-muted">de {formatCurrency(target, 'USD', { privacy })}</span>
                        </span>
                        <span className="font-semibold text-emerald-500">{pct.toFixed(1)}%</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: goal.color || '#10B981' }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted pt-0.5">
                        <span className="tabular-nums">
                          Faltan {formatCurrency(remaining, 'USD', { privacy })}
                        </span>
                        {nextPending && (
                          <span className="text-secondary">
                            Próxima quincena ({nextPending.label}):{' '}
                            <strong className="text-primary tabular-nums">
                              {formatCurrency(nextPending.amount, 'USD', { privacy })}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Toggle calendario quincenal */}
                    {goal.schedule && goal.schedule.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-elevated/70 border border-subtle text-xs font-medium text-secondary hover:text-primary"
                      >
                        <span>
                          Calendario quincenal ({goal.schedule.filter((q) => q.completed).length}/
                          {goal.schedule.length} cumplidas)
                        </span>
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    )}
                  </div>

                  {/* Lista interactiva de aportes quincenales */}
                  {isExpanded && goal.schedule && goal.schedule.length > 0 && (
                    <div className="border-t border-subtle bg-elevated/30 px-4 sm:px-5 py-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {goal.schedule.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleGoalScheduleItem(goal.id, item.id)}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
                              item.completed
                                ? 'bg-emerald-500/10 border-emerald-500/25'
                                : 'bg-surface border-subtle hover:border-strong'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {item.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-muted shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-primary truncate">
                                  Q{item.quincenaNumber} · {item.label}
                                </p>
                                <p className="text-[10px] text-muted">
                                  {item.completed ? 'Cumplida' : 'Pendiente'}
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-semibold text-primary tabular-nums shrink-0">
                              {formatCurrency(item.amount, 'USD', { privacy })}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =======================================================
          SUB-VISTA 2: GENERADOR / SIMULADOR DE PLANES DE AHORRO
         ======================================================= */}
      {subTab === 'simulator' && (
        <div className="space-y-4">
          {/* Parámetros del simulador */}
          <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-primary">Simulador y comparador de planes quincenales</h3>
              <p className="text-xs text-muted mt-0.5">
                Compara 4 estrategias reales para llegar a tu objetivo ahorrando los días 15 y último de cada mes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Monto objetivo (USD)</label>
                <input
                  type="number"
                  min="10"
                  step="10"
                  value={simTarget}
                  onChange={(e) => setSimTarget(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Plazo deseado</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="2"
                    max="36"
                    value={simDuration}
                    onChange={(e) => setSimDuration(e.target.value)}
                    className="w-20 input-base rounded-xl px-3 py-2 text-sm font-semibold tabular-nums"
                  />
                  <select
                    value={simUnit}
                    onChange={(e) => setSimUnit(e.target.value)}
                    className="flex-1 input-base rounded-xl px-2.5 py-2 text-xs font-medium"
                  >
                    <option value="quincenas">Quincenas</option>
                    <option value="months">Meses</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-secondary mb-1">
                  Ingreso quincenal (USD)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={simIncome}
                  onChange={(e) => setSimIncome(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-secondary mb-1">
                  % para regla porcentual
                </label>
                <input
                  type="number"
                  min="5"
                  max="80"
                  value={simPercent}
                  onChange={(e) => setSimPercent(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Tarjetas comparativas de los 4 métodos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {comparedPlans.map((plan) => {
              const active = selectedPlan.id === plan.id;
              return (
                <div
                  key={plan.id}
                  onClick={() => setSelectedPlanId(plan.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedPlanId(plan.id);
                  }}
                  className={`rounded-2xl p-4 border cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                    active
                      ? 'surface-card border-emerald-500 ring-1 ring-emerald-500/40'
                      : 'surface-card hover:border-strong'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-primary">{plan.name}</h4>
                      {active && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-emerald-500 mt-0.5">{plan.tagline}</p>
                    <p className="text-xs text-muted mt-2 leading-relaxed">{plan.description}</p>
                  </div>

                  <div className="pt-3 border-t border-subtle space-y-1 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-muted">Primera quincena</span>
                      <span className="font-semibold text-primary">
                        {formatCurrency(plan.firstAmount, 'USD', { privacy })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Última quincena</span>
                      <span className="font-semibold text-primary">
                        {formatCurrency(plan.lastAmount, 'USD', { privacy })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Duración</span>
                      <span className="font-medium text-secondary">{plan.quincenasCount} quincenas</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detalle visual + botón Aplicar este plan a mi meta */}
          {selectedPlan && (
            <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-primary flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-500" />
                    Curva de aportes · {selectedPlan.name}
                  </h4>
                  <p className="text-xs text-muted mt-0.5">
                    Meta de {formatCurrency(selectedPlan.total, 'USD', { privacy })} completada el{' '}
                    <strong>{formatFullDate(selectedPlan.endDate)}</strong> ({selectedPlan.quincenasCount} quincenas).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openApplyPlan(selectedPlan)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  Aplicar este plan a mi meta
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={selectedPlan.schedule.map((s) => ({
                      label: `Q${s.quincenaNumber}`,
                      Aporte: s.amount,
                      fecha: s.label,
                    }))}
                    margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const p = payload[0].payload;
                        return (
                          <div className="surface-card rounded-xl px-3 py-2 text-xs shadow-lg border-strong">
                            <p className="font-semibold text-primary">{p.label} · {p.fecha}</p>
                            <p className="text-emerald-500 font-semibold tabular-nums mt-0.5">
                              {formatCurrency(p.Aporte, 'USD', { privacy })}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="Aporte" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Calendario previo */}
              <div className="max-h-56 overflow-y-auto rounded-xl border border-subtle divide-y divide-[var(--border-subtle)]">
                {selectedPlan.schedule.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3.5 py-2 text-xs tabular-nums"
                  >
                    <span className="text-secondary">
                      <strong className="text-primary">Quincena #{item.quincenaNumber}</strong> · {item.label}
                    </span>
                    <div className="flex items-center gap-4">
                      <span className="font-semibold text-emerald-500">
                        +{formatCurrency(item.amount, 'USD', { privacy })}
                      </span>
                      <span className="text-muted w-24 text-right">
                        Acum. {formatCurrency(item.cumulative, 'USD', { privacy })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Nueva Meta */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Nueva meta de ahorro"
        subtitle="Separa tus objetivos de ahorro de tu gasto diario"
      >
        <form onSubmit={handleCreateGoal} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Nombre de la meta</label>
            <input
              type="text"
              required
              value={goalForm.name}
              onChange={(e) => setGoalForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ej. Gráfica RTX / PC, Fondo de emergencia, Viaje"
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Monto objetivo (USD)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={goalForm.targetAmount}
                onChange={(e) => setGoalForm((p) => ({ ...p, targetAmount: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Ahorro inicial (USD)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={goalForm.currentAmount}
                onChange={(e) => setGoalForm((p) => ({ ...p, currentAmount: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Fecha límite deseada</label>
              <input
                type="date"
                value={goalForm.targetDate}
                onChange={(e) => setGoalForm((p) => ({ ...p, targetDate: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Cuenta donde se guarda</label>
              <select
                value={goalForm.accountId}
                onChange={(e) => setGoalForm((p) => ({ ...p, accountId: e.target.value }))}
                className="w-full input-base rounded-xl px-2.5 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-elevated/70 border border-subtle cursor-pointer">
            <input
              type="checkbox"
              checked={goalForm.biweeklyReminder}
              onChange={(e) => setGoalForm((p) => ({ ...p, biweeklyReminder: e.target.checked }))}
              className="mt-0.5 rounded accent-emerald-600"
            />
            <div>
              <p className="text-xs font-semibold text-primary">Activar recordatorios quincenales (15 y último)</p>
              <p className="text-[11px] text-muted mt-0.5">
                Genera automáticamente tu calendario exacto (28, 29, 30 o 31) con el monto a apartar cada quincena.
              </p>
            </div>
          </label>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Color identificador</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setGoalForm((p) => ({ ...p, color: hex }))}
                  className={`w-6 h-6 rounded-full ${
                    goalForm.color === hex ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-emerald-500' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Crear meta
          </button>
        </form>
      </Modal>

      {/* Modal Abono Rápido */}
      <Modal
        open={Boolean(depositGoal)}
        onClose={() => setDepositGoal(null)}
        title="Abonar a meta"
        subtitle={depositGoal?.name || ''}
      >
        <form onSubmit={handleDeposit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Monto del aporte (USD)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              className="w-full input-base rounded-xl px-3.5 py-2.5 text-lg font-semibold tabular-nums"
              placeholder="0.00"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Sumar aporte
          </button>
        </form>
      </Modal>

      {/* Modal Aplicar Plan a Meta */}
      <Modal
        open={Boolean(applyModalPlan)}
        onClose={() => setApplyModalPlan(null)}
        title="Aplicar plan de ahorro"
        subtitle={
          applyModalPlan
            ? `${applyModalPlan.name} · ${applyModalPlan.quincenasCount} quincenas (${formatCurrency(applyModalPlan.total, 'USD')})`
            : ''
        }
      >
        <form onSubmit={handleConfirmApplyPlan} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">¿A qué meta deseas aplicarlo?</label>
            <select
              value={applyTargetGoalId}
              onChange={(e) => setApplyTargetGoalId(e.target.value)}
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            >
              <option value="__new__">+ Crear una meta nueva con este plan</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} (actual: {formatCurrency(g.currentAmount, 'USD')})
                </option>
              ))}
            </select>
          </div>

          {applyTargetGoalId === '__new__' && (
            <>
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Nombre de la nueva meta</label>
                <input
                  type="text"
                  required
                  value={applyNewGoalName}
                  onChange={(e) => setApplyNewGoalName(e.target.value)}
                  placeholder="Ej. Laptop nueva, Viaje"
                  className="w-full input-base rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-secondary mb-1">Cuenta donde ahorrarás</label>
                <select
                  value={applyAccountId}
                  onChange={(e) => setApplyAccountId(e.target.value)}
                  className="w-full input-base rounded-xl px-3 py-2 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Confirmar y generar calendario quincenal
          </button>
        </form>
      </Modal>
    </div>
  );
}
