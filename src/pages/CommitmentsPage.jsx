import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CreditCard,
  CalendarPlus,
  Bell,
  BellRing,
  Trash2,
  ShoppingBag,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  daysBetween,
  formatCurrency,
  formatFullDate,
  getNextMonthlyDayDate,
  toISODate,
} from '../utils/format';
import { computeEquivalents, RATE_TYPE_OPTIONS } from '../utils/rates';
import {
  buildReminderEvents,
  downloadIcsFile,
  requestNotificationPermission,
  triggerBrowserNotification,
} from '../utils/icsExport';
import Modal from '../components/ui/Modal';

export default function CommitmentsPage() {
  const {
    state,
    upcomingReminders,
    addCasheaPurchase,
    payCasheaInstallment,
    deleteCasheaPurchase,
    addCreditCard,
    recordCardMovement,
    deleteCreditCard,
    updateSettings,
    showToast,
  } = useFinance();

  const { accounts, casheaPurchases, creditCards, goals, rates, settings } = state;
  const privacy = settings.privacyMode;
  const today = toISODate(new Date());

  // Modales Cashea
  const [casheaModalOpen, setCasheaModalOpen] = useState(false);
  const [casheaForm, setCasheaForm] = useState({
    title: '',
    totalAmount: '',
    initialPayment: '',
    purchaseDate: today,
    installmentsCount: '3',
    intervalDays: '14',
    alreadyPaidCount: '0',
    accountId: accounts[0]?.id || '',
    deductInitial: false,
  });

  // Modal pagar cuota Cashea
  const [payInstModal, setPayInstModal] = useState(null); // { purchase, inst }
  const [payInstAccount, setPayInstAccount] = useState(accounts[0]?.id || '');
  const [payInstRateType, setPayInstRateType] = useState('bcv');
  const [payInstDeduct, setPayInstDeduct] = useState(true);

  // Modal nueva tarjeta
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardForm, setCardForm] = useState({
    name: '',
    currency: 'USD',
    limit: '',
    consumed: '0',
    cutoffDay: '15',
    paymentDueDay: '25',
  });

  // Modal consumo / pago tarjeta
  const [cardMoveModal, setCardMoveModal] = useState(null); // { card, kind: 'charge' | 'payment' }
  const [cardMoveForm, setCardMoveForm] = useState({
    amount: '',
    note: '',
    accountId: accounts[0]?.id || '',
    rateType: 'bcv',
  });

  const casheaSummary = useMemo(() => {
    let pending = 0;
    let paid = 0;
    let pendingCount = 0;
    casheaPurchases.forEach((p) => {
      (p.installments || []).forEach((i) => {
        if (i.status === 'paid') paid += Number(i.amount) || 0;
        else {
          pending += Number(i.amount) || 0;
          pendingCount += 1;
        }
      });
    });
    return { pending, paid, pendingCount };
  }, [casheaPurchases]);

  const handleAddCashea = (e) => {
    e.preventDefault();
    if (!casheaForm.title.trim() || !Number(casheaForm.totalAmount)) return;
    addCasheaPurchase({
      ...casheaForm,
      totalAmount: Number(casheaForm.totalAmount),
      initialPayment: Number(casheaForm.initialPayment) || 0,
      installmentsCount: Number(casheaForm.installmentsCount) || 3,
      intervalDays: Number(casheaForm.intervalDays) || 14,
      alreadyPaidCount: Number(casheaForm.alreadyPaidCount) || 0,
    });
    setCasheaForm({
      title: '',
      totalAmount: '',
      initialPayment: '',
      purchaseDate: today,
      installmentsCount: '3',
      intervalDays: '14',
      alreadyPaidCount: '0',
      accountId: accounts[0]?.id || '',
      deductInitial: false,
    });
    setCasheaModalOpen(false);
  };

  const openPayInstallment = (purchase, inst) => {
    setPayInstAccount(purchase.accountId || accounts[0]?.id || '');
    setPayInstRateType('bcv');
    setPayInstDeduct(true);
    setPayInstModal({ purchase, inst });
  };

  const handleConfirmPayInstallment = (e) => {
    e.preventDefault();
    if (!payInstModal) return;
    payCasheaInstallment({
      purchaseId: payInstModal.purchase.id,
      installmentNumber: payInstModal.inst.number,
      accountId: payInstAccount,
      rateType: payInstRateType,
      deductFromAccount: payInstDeduct,
    });
    setPayInstModal(null);
  };

  const handleAddCard = (e) => {
    e.preventDefault();
    if (!cardForm.name.trim() || !Number(cardForm.limit)) return;
    addCreditCard(cardForm);
    setCardForm({
      name: '',
      currency: 'USD',
      limit: '',
      consumed: '0',
      cutoffDay: '15',
      paymentDueDay: '25',
    });
    setCardModalOpen(false);
  };

  const openCardMove = (card, kind) => {
    setCardMoveForm({
      amount: kind === 'payment' ? String(card.consumed || '') : '',
      note: '',
      accountId: accounts[0]?.id || '',
      rateType: 'bcv',
    });
    setCardMoveModal({ card, kind });
  };

  const handleConfirmCardMove = (e) => {
    e.preventDefault();
    if (!cardMoveModal || !Number(cardMoveForm.amount)) return;
    recordCardMovement({
      cardId: cardMoveModal.card.id,
      kind: cardMoveModal.kind,
      amount: Number(cardMoveForm.amount),
      note: cardMoveForm.note,
      accountId: cardMoveModal.kind === 'payment' ? cardMoveForm.accountId : null,
      rateType: cardMoveForm.rateType,
    });
    setCardMoveModal(null);
  };

  const handleExportIcs = () => {
    const events = buildReminderEvents({ casheaPurchases, creditCards, goals });
    if (events.length === 0) {
      showToast('No hay pagos o recordatorios pendientes para exportar.', 'warning');
      return;
    }
    downloadIcsFile(events, 'caudal-compromisos.ics');
    showToast(`Exportados ${events.length} recordatorios (.ics) para Google Calendar.`);
  };

  const handleEnableNotifications = async () => {
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      updateSettings({ notificationsEnabled: true });
      triggerBrowserNotification(
        'Caudal · Recordatorios activos',
        'Te avisaremos mientras la app esté abierta cuando se acerquen tus cuotas o pagos.'
      );
      showToast('Notificaciones del navegador activadas.');
    } else if (perm === 'unsupported') {
      showToast('Este navegador no soporta Web Notifications. Usa la exportación .ics.', 'warning');
    } else {
      showToast('Permiso de notificaciones denegado en el navegador.', 'warning');
    }
  };

  const previewCasheaInstallment = useMemo(() => {
    const total = Number(casheaForm.totalAmount) || 0;
    const init = Math.min(total, Number(casheaForm.initialPayment) || 0);
    const count = Math.max(1, Number(casheaForm.installmentsCount) || 3);
    return (total - init) / count;
  }, [casheaForm.totalAmount, casheaForm.initialPayment, casheaForm.installmentsCount]);

  return (
    <div className="space-y-5">
      {/* Barra superior de recordatorios (.ics y Web Notifications) */}
      <div className="surface-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-primary">Recordatorios de pagos</h3>
            <p className="text-xs text-muted mt-0.5">
              {upcomingReminders.length > 0
                ? `Tienes ${upcomingReminders.length} compromiso${upcomingReminders.length > 1 ? 's' : ''} en los próximos 7 días.`
                : 'Sin vencimientos urgentes en los próximos 7 días.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-elevated border border-subtle text-xs font-medium text-primary hover:opacity-90"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-emerald-500" />
            Exportar .ics (Google Calendar)
          </button>
          <button
            type="button"
            onClick={handleEnableNotifications}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              settings.notificationsEnabled
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-500'
                : 'bg-elevated border-subtle text-secondary hover:text-primary'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            {settings.notificationsEnabled ? 'Alertas activas' : 'Activar alertas web'}
          </button>
        </div>
      </div>

      {/* Lista de próximos 7 días si existen */}
      {upcomingReminders.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {upcomingReminders.slice(0, 6).map((rem) => {
            const overdue = rem.daysLeft < 0;
            const urgent = rem.daysLeft <= 2;
            return (
              <div
                key={rem.uid}
                className={`rounded-xl px-3.5 py-2.5 border text-xs ${
                  overdue
                    ? 'bg-rose-500/10 border-rose-500/25'
                    : urgent
                      ? 'bg-amber-500/10 border-amber-500/25'
                      : 'surface-card'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-primary truncate">{rem.title}</span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      overdue
                        ? 'bg-rose-500/20 text-rose-500'
                        : urgent
                          ? 'bg-amber-500/20 text-amber-500'
                          : 'bg-elevated text-secondary'
                    }`}
                  >
                    {overdue ? `Vencido (${Math.abs(rem.daysLeft)}d)` : rem.daysLeft === 0 ? 'Hoy' : `En ${rem.daysLeft}d`}
                  </span>
                </div>
                <p className="text-[11px] text-muted mt-1">{formatFullDate(rem.date)}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* =========================================================
          SECCIÓN 1: CONTROL DE CUOTAS CASHEA
         ========================================================= */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-primary flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-500" />
              Cuotas Cashea
            </h3>
            <p className="text-xs text-muted">
              Pendiente:{' '}
              <strong className="text-primary tabular-nums">
                {formatCurrency(casheaSummary.pending, 'USD', { privacy })}
              </strong>{' '}
              ({casheaSummary.pendingCount} cuota{casheaSummary.pendingCount !== 1 ? 's' : ''})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCasheaModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Nueva compra Cashea
          </button>
        </div>

        {casheaPurchases.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-primary">No tienes compras de Cashea registradas</p>
            <p className="text-xs text-muted mt-1">
              Registra una compra con su inicial y calcularemos automáticamente las 3 cuotas cada 14 días.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {casheaPurchases.map((purchase) => {
              const paidCount = purchase.installments.filter((i) => i.status === 'paid').length;
              const totalCount = purchase.installments.length;
              const allPaid = paidCount === totalCount;

              return (
                <div key={purchase.id} className="surface-card rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-primary">{purchase.title}</h4>
                        {allPaid && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                            Completada
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted mt-0.5 tabular-nums">
                        Compra {formatFullDate(purchase.purchaseDate)} · Total{' '}
                        {formatCurrency(purchase.totalAmount, 'USD', { privacy })} · Inicial{' '}
                        {formatCurrency(purchase.initialPayment, 'USD', { privacy })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCasheaPurchase(purchase.id)}
                      className="p-1.5 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10"
                      aria-label="Eliminar compra Cashea"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Lista de cuotas */}
                  <div className="space-y-2">
                    {purchase.installments.map((inst) => {
                      const isPaid = inst.status === 'paid';
                      const dLeft = daysBetween(today, inst.dueDate);
                      const isOverdue = !isPaid && dLeft < 0;
                      const isSoon = !isPaid && dLeft >= 0 && dLeft <= 5;

                      return (
                        <div
                          key={inst.number}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${
                            isPaid
                              ? 'bg-emerald-500/5 border-emerald-500/20'
                              : isOverdue
                                ? 'bg-rose-500/8 border-rose-500/25'
                                : isSoon
                                  ? 'bg-amber-500/8 border-amber-500/25'
                                  : 'bg-elevated/60 border-subtle'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isPaid ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : isOverdue ? (
                              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                            ) : (
                              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-primary">
                                Cuota {inst.number} de {totalCount} ·{' '}
                                <span className="tabular-nums">{formatCurrency(inst.amount, 'USD', { privacy })}</span>
                              </p>
                              <p className="text-[11px] text-muted">
                                {isPaid
                                  ? `Pagada el ${formatFullDate(inst.paidAt)}`
                                  : `Vence ${formatFullDate(inst.dueDate)}${
                                      isOverdue
                                        ? ` (vencida hace ${Math.abs(dLeft)}d)`
                                        : dLeft === 0
                                          ? ' (hoy)'
                                          : ` (en ${dLeft}d)`
                                    }`}
                              </p>
                            </div>
                          </div>

                          {isPaid ? (
                            <span className="text-[11px] font-medium text-emerald-500 shrink-0">Pagada</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openPayInstallment(purchase, inst)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0 transition-colors"
                            >
                              Marcar pagada
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* =========================================================
          SECCIÓN 2: TARJETAS DE CRÉDITO
         ========================================================= */}
      <section className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-primary flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-blue-500" />
              Tarjetas de Crédito
            </h3>
            <p className="text-xs text-muted">Control de límite, consumido, disponible real y fechas de corte y pago</p>
          </div>
          <button
            type="button"
            onClick={() => setCardModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface border border-subtle hover:bg-elevated text-primary text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar tarjeta
          </button>
        </div>

        {creditCards.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-primary">Sin tarjetas de crédito registradas</p>
            <p className="text-xs text-muted mt-1">
              Agrega tu tarjeta para recibir alertas visuales antes de la fecha límite de pago.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {creditCards.map((card) => {
              const limit = Number(card.limit) || 0;
              const consumed = Number(card.consumed) || 0;
              const available = Math.max(0, limit - consumed);
              const usedPct = limit > 0 ? Math.min(100, (consumed / limit) * 100) : 0;
              const nextDueDate = getNextMonthlyDayDate(card.paymentDueDay);
              const daysToDue = daysBetween(today, nextDueDate);
              const dueWarning = consumed > 0 && daysToDue <= 7;

              return (
                <div key={card.id} className="surface-card rounded-2xl p-4 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-primary">{card.name}</h4>
                        {dueWarning && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-500">
                            <AlertTriangle className="w-3 h-3" />
                            Pagar en {daysToDue === 0 ? 'hoy' : `${daysToDue}d`}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        Corte día {card.cutoffDay} · Límite de pago día {card.paymentDueDay} (próximo{' '}
                        {formatFullDate(nextDueDate)})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCreditCard(card.id)}
                      className="p-1.5 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10"
                      aria-label="Eliminar tarjeta"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-elevated/70 border border-subtle">
                      <p className="text-muted text-[11px]">Límite</p>
                      <p className="font-semibold text-primary tabular-nums mt-0.5">
                        {formatCurrency(limit, card.currency, { privacy })}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-elevated/70 border border-subtle">
                      <p className="text-muted text-[11px]">Consumido</p>
                      <p className="font-semibold text-rose-500 tabular-nums mt-0.5">
                        {formatCurrency(consumed, card.currency, { privacy })}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-elevated/70 border border-subtle">
                      <p className="text-muted text-[11px]">Disponible</p>
                      <p className="font-semibold text-emerald-500 tabular-nums mt-0.5">
                        {formatCurrency(available, card.currency, { privacy })}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted tabular-nums">
                      <span>Uso de línea</span>
                      <span>{usedPct.toFixed(0)}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${usedPct}%`,
                          backgroundColor: usedPct >= 85 ? '#EF4444' : usedPct >= 60 ? '#F59E0B' : '#3B82F6',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCardMove(card, 'charge')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-elevated border border-subtle text-xs font-semibold text-primary hover:opacity-90"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
                      Registrar consumo
                    </button>
                    <button
                      type="button"
                      onClick={() => openCardMove(card, 'payment')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      Pagar tarjeta
                    </button>
                  </div>

                  {card.history && card.history.length > 0 && (
                    <div className="pt-2 border-t border-subtle space-y-1.5">
                      <p className="text-[11px] font-medium text-muted">Últimos movimientos</p>
                      {card.history.slice(0, 3).map((h) => (
                        <div key={h.id} className="flex items-center justify-between text-xs">
                          <span className="text-secondary truncate">
                            {h.note || (h.type === 'charge' ? 'Consumo' : 'Pago')} ·{' '}
                            <span className="text-muted">{formatFullDate(h.date)}</span>
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              h.type === 'charge' ? 'text-rose-500' : 'text-emerald-500'
                            }`}
                          >
                            {h.type === 'charge' ? '+' : '-'}
                            {formatCurrency(h.amount, card.currency, { privacy })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Nueva Compra Cashea */}
      <Modal
        open={casheaModalOpen}
        onClose={() => setCasheaModalOpen(false)}
        title="Registrar compra Cashea"
        subtitle="Calcula automáticamente las cuotas cada 14 días y sus fechas de vencimiento"
      >
        <form onSubmit={handleAddCashea} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Producto / Comercio</label>
            <input
              type="text"
              required
              value={casheaForm.title}
              onChange={(e) => setCasheaForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Ej. Zapatos, Teléfono, Mercado"
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Monto total (USD)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={casheaForm.totalAmount}
                onChange={(e) => setCasheaForm((p) => ({ ...p, totalAmount: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Inicial pagada (USD)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={casheaForm.initialPayment}
                onChange={(e) => setCasheaForm((p) => ({ ...p, initialPayment: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Fecha compra</label>
              <input
                type="date"
                value={casheaForm.purchaseDate}
                onChange={(e) => setCasheaForm((p) => ({ ...p, purchaseDate: e.target.value }))}
                className="w-full input-base rounded-xl px-2.5 py-2 text-xs tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Cuotas</label>
              <input
                type="number"
                min="1"
                max="12"
                value={casheaForm.installmentsCount}
                onChange={(e) => setCasheaForm((p) => ({ ...p, installmentsCount: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Cada (días)</label>
              <input
                type="number"
                min="7"
                max="31"
                value={casheaForm.intervalDays}
                onChange={(e) => setCasheaForm((p) => ({ ...p, intervalDays: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {Number(casheaForm.totalAmount) > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-elevated border border-subtle text-xs text-secondary">
              Quedarán <strong className="text-primary">{casheaForm.installmentsCount} cuotas</strong> de aprox.{' '}
              <strong className="text-emerald-500 tabular-nums">
                {formatCurrency(Math.max(0, previewCasheaInstallment), 'USD')}
              </strong>{' '}
              cada {casheaForm.intervalDays} días.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Cuotas ya pagadas antes</label>
              <input
                type="number"
                min="0"
                max={Number(casheaForm.installmentsCount) || 3}
                value={casheaForm.alreadyPaidCount}
                onChange={(e) => setCasheaForm((p) => ({ ...p, alreadyPaidCount: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Cuenta para pagos</label>
              <select
                value={casheaForm.accountId}
                onChange={(e) => setCasheaForm((p) => ({ ...p, accountId: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={casheaForm.deductInitial}
              onChange={(e) => setCasheaForm((p) => ({ ...p, deductInitial: e.target.checked }))}
              className="rounded border-subtle accent-emerald-600"
            />
            Descontar la inicial de esta cuenta ahora mismo
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Crear calendario Cashea
          </button>
        </form>
      </Modal>

      {/* Modal Pagar Cuota Cashea */}
      <Modal
        open={Boolean(payInstModal)}
        onClose={() => setPayInstModal(null)}
        title="Confirmar pago de cuota Cashea"
        subtitle={
          payInstModal
            ? `${payInstModal.purchase.title} · Cuota #${payInstModal.inst.number}`
            : ''
        }
      >
        {payInstModal && (
          <form onSubmit={handleConfirmPayInstallment} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-elevated border border-subtle text-center">
              <p className="text-xs text-muted">Monto de la cuota</p>
              <p className="text-2xl font-bold text-primary tabular-nums mt-0.5">
                {formatCurrency(payInstModal.inst.amount, 'USD')}
              </p>
              <p className="text-xs text-secondary tabular-nums mt-0.5">
                ≈{' '}
                {formatCurrency(
                  computeEquivalents(payInstModal.inst.amount, 'USD', payInstRateType, rates).vesAmount,
                  'VES'
                )}
              </p>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-elevated/70 border border-subtle cursor-pointer">
              <input
                type="checkbox"
                checked={payInstDeduct}
                onChange={(e) => setPayInstDeduct(e.target.checked)}
                className="mt-0.5 rounded accent-emerald-600"
              />
              <div>
                <p className="text-xs font-semibold text-primary">Descontar este pago de una cuenta</p>
                <p className="text-[11px] text-muted mt-0.5">
                  Desmárcalo si esta cuota ya la habías pagado antes y tu saldo actual ya refleja ese descuento.
                </p>
              </div>
            </label>

            {payInstDeduct && (
              <>
                <div>
                  <label className="block text-xs font-medium text-secondary mb-1">
                    Descontar automáticamente de la cuenta
                  </label>
                  <select
                    value={payInstAccount}
                    onChange={(e) => setPayInstAccount(e.target.value)}
                    className="w-full input-base rounded-xl px-3 py-2 text-sm"
                    required
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatCurrency(a.balance, a.currency, { privacy })})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-secondary mb-1">Tasa aplicada</label>
                  <select
                    value={payInstRateType}
                    onChange={(e) => setPayInstRateType(e.target.value)}
                    className="w-full input-base rounded-xl px-3 py-2 text-sm"
                  >
                    {RATE_TYPE_OPTIONS.filter((o) => o.id !== 'custom').map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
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
              {payInstDeduct ? 'Confirmar y descontar' : 'Solo marcar como pagada'}
            </button>
          </form>
        )}
      </Modal>

      {/* Modal Nueva Tarjeta de Crédito */}
      <Modal
        open={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        title="Agregar tarjeta de crédito"
        subtitle="Controla disponible real, fecha de corte y fecha límite de pago"
      >
        <form onSubmit={handleAddCard} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Nombre de la tarjeta</label>
            <input
              type="text"
              required
              value={cardForm.name}
              onChange={(e) => setCardForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ej. Visa Banesco, Mastercard Bancamiga"
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Moneda</label>
              <select
                value={cardForm.currency}
                onChange={(e) => setCardForm((p) => ({ ...p, currency: e.target.value }))}
                className="w-full input-base rounded-xl px-2.5 py-2 text-sm"
              >
                <option value="USD">USD</option>
                <option value="VES">VES (Bs)</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Límite</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={cardForm.limit}
                onChange={(e) => setCardForm((p) => ({ ...p, limit: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Consumido</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={cardForm.consumed}
                onChange={(e) => setCardForm((p) => ({ ...p, consumed: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Día de corte (1-31)</label>
              <input
                type="number"
                min="1"
                max="31"
                value={cardForm.cutoffDay}
                onChange={(e) => setCardForm((p) => ({ ...p, cutoffDay: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Día límite de pago (1-31)</label>
              <input
                type="number"
                min="1"
                max="31"
                value={cardForm.paymentDueDay}
                onChange={(e) => setCardForm((p) => ({ ...p, paymentDueDay: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Guardar tarjeta
          </button>
        </form>
      </Modal>

      {/* Modal Consumo / Pago de Tarjeta */}
      <Modal
        open={Boolean(cardMoveModal)}
        onClose={() => setCardMoveModal(null)}
        title={cardMoveModal?.kind === 'charge' ? 'Registrar consumo en tarjeta' : 'Registrar pago de tarjeta'}
        subtitle={cardMoveModal?.card?.name || ''}
      >
        {cardMoveModal && (
          <form onSubmit={handleConfirmCardMove} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">
                Monto ({cardMoveModal.card.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                autoFocus
                value={cardMoveForm.amount}
                onChange={(e) => setCardMoveForm((p) => ({ ...p, amount: e.target.value }))}
                className="w-full input-base rounded-xl px-3.5 py-2.5 text-lg font-semibold tabular-nums"
              />
            </div>

            {cardMoveModal.kind === 'payment' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-secondary mb-1">Pagar desde cuenta</label>
                  <select
                    value={cardMoveForm.accountId}
                    onChange={(e) => setCardMoveForm((p) => ({ ...p, accountId: e.target.value }))}
                    className="w-full input-base rounded-xl px-3 py-2 text-sm"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-secondary mb-1">Tasa aplicada</label>
                  <select
                    value={cardMoveForm.rateType}
                    onChange={(e) => setCardMoveForm((p) => ({ ...p, rateType: e.target.value }))}
                    className="w-full input-base rounded-xl px-3 py-2 text-sm"
                  >
                    {RATE_TYPE_OPTIONS.filter((o) => o.id !== 'custom').map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Nota</label>
              <input
                type="text"
                value={cardMoveForm.note}
                onChange={(e) => setCardMoveForm((p) => ({ ...p, note: e.target.value }))}
                placeholder={cardMoveModal.kind === 'charge' ? 'Ej. Compra online' : 'Ej. Pago total del mes'}
                className="w-full input-base rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
            >
              {cardMoveModal.kind === 'charge' ? 'Sumar consumo' : 'Confirmar pago'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
