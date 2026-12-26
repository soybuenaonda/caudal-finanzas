import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Pencil,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Wallet,
  Tags,
  ListFilter,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { accountBalanceToUsd } from '../utils/rates';
import {
  addDays,
  formatCurrency,
  formatFullDate,
  getPeriodRange,
  toISODate,
} from '../utils/format';
import {
  ACCOUNT_ICON_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  COLOR_PALETTE,
  getIconComponent,
} from '../utils/icons';
import PeriodSelector from '../components/PeriodSelector';
import Modal from '../components/ui/Modal';

export default function MovementsPage({ onOpenQuickAdd }) {
  const {
    state,
    deleteTransaction,
    addAccount,
    updateAccount,
    deleteAccount,
    addCategory,
    updateCategory,
    deleteCategory,
  } = useFinance();

  const { accounts, categories, transactions, rates, settings } = state;
  const privacy = settings.privacyMode;

  const [subTab, setSubTab] = useState('history'); // 'history' | 'accounts' | 'categories'

  // Filtros de movimientos
  const [period, setPeriod] = useState('month');
  const [customRange, setCustomRange] = useState({
    from: addDays(toISODate(new Date()), -30),
    to: toISODate(new Date()),
  });
  const [filterAccount, setFilterAccount] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [searchText, setSearchText] = useState('');

  // Modal de Cuenta
  const [accountModal, setAccountModal] = useState(null); // null | { mode: 'new' | 'edit', data }
  const [accForm, setAccForm] = useState({
    name: '',
    currency: 'USD',
    balance: '',
    icon: 'Wallet',
    color: '#10B981',
  });

  // Modal de Categoría
  const [categoryModal, setCategoryModal] = useState(null);
  const [catForm, setCatForm] = useState({
    name: '',
    type: 'expense',
    icon: 'Tag',
    color: '#10B981',
    monthlyBudget: '',
  });

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  const filteredTx = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (tx.date < range.from || tx.date > range.to) return false;
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (filterAccount !== 'all' && tx.accountId !== filterAccount && tx.toAccountId !== filterAccount) {
        return false;
      }
      if (filterCategory !== 'all' && tx.categoryId !== filterCategory) return false;
      if (q) {
        const catName = categories.find((c) => c.id === tx.categoryId)?.name || '';
        const accName = accounts.find((a) => a.id === tx.accountId)?.name || '';
        const haystack = `${tx.note || ''} ${tx.tag || ''} ${catName} ${accName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, range, filterType, filterAccount, filterCategory, searchText, categories, accounts]);

  const filteredTotals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    filteredTx.forEach((tx) => {
      if (tx.type === 'income') inc += Number(tx.usdAmount) || 0;
      if (tx.type === 'expense') exp += Number(tx.usdAmount) || 0;
    });
    return { inc, exp, net: inc - exp };
  }, [filteredTx]);

  // Handlers de cuentas
  const openNewAccount = () => {
    setAccForm({ name: '', currency: 'USD', balance: '0', icon: 'Wallet', color: '#10B981' });
    setAccountModal({ mode: 'new' });
  };

  const openEditAccount = (acc) => {
    setAccForm({
      name: acc.name,
      currency: acc.currency,
      balance: String(acc.balance),
      icon: acc.icon || 'Wallet',
      color: acc.color || '#10B981',
    });
    setAccountModal({ mode: 'edit', id: acc.id });
  };

  const handleSaveAccount = (e) => {
    e.preventDefault();
    if (!accForm.name.trim()) return;
    if (accountModal.mode === 'new') {
      addAccount(accForm);
    } else {
      updateAccount(accountModal.id, accForm);
    }
    setAccountModal(null);
  };

  // Handlers de categorías
  const openNewCategory = () => {
    setCatForm({ name: '', type: 'expense', icon: 'Tag', color: '#10B981', monthlyBudget: '' });
    setCategoryModal({ mode: 'new' });
  };

  const openEditCategory = (cat) => {
    setCatForm({
      name: cat.name,
      type: cat.type,
      icon: cat.icon || 'Tag',
      color: cat.color || '#10B981',
      monthlyBudget: cat.monthlyBudget ? String(cat.monthlyBudget) : '',
    });
    setCategoryModal({ mode: 'edit', id: cat.id });
  };

  const handleSaveCategory = (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    if (categoryModal.mode === 'new') {
      addCategory(catForm);
    } else {
      updateCategory(categoryModal.id, catForm);
    }
    setCategoryModal(null);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navegación: Historial / Cuentas / Categorías */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-surface border border-subtle">
          {[
            { id: 'history', label: 'Historial', icon: ListFilter },
            { id: 'accounts', label: `Cuentas (${accounts.length})`, icon: Wallet },
            { id: 'categories', label: `Categorías (${categories.length})`, icon: Tags },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active ? 'bg-emerald-600 text-white' : 'text-secondary hover:text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'history' && (
            <button
              type="button"
              onClick={() => onOpenQuickAdd('transfer')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-subtle text-xs font-medium text-primary hover:bg-elevated"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-blue-500" />
              Transferir
            </button>
          )}
          {subTab === 'accounts' && (
            <button
              type="button"
              onClick={openNewAccount}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva cuenta
            </button>
          )}
          {subTab === 'categories' && (
            <button
              type="button"
              onClick={openNewCategory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva categoría
            </button>
          )}
        </div>
      </div>

      {/* =======================================================
          SUB-VISTA 1: HISTORIAL Y FILTROS
         ======================================================= */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <PeriodSelector
                period={period}
                onChange={setPeriod}
                customRange={customRange}
                onCustomChange={setCustomRange}
              />

              <div className="flex items-center gap-3 text-xs tabular-nums">
                <span className="text-emerald-500 font-semibold">
                  +{formatCurrency(filteredTotals.inc, 'USD', { privacy })}
                </span>
                <span className="text-rose-500 font-semibold">
                  -{formatCurrency(filteredTotals.exp, 'USD', { privacy })}
                </span>
                <span className="text-primary font-semibold border-l border-subtle pl-3">
                  Neto {formatCurrency(filteredTotals.net, 'USD', { privacy, showSign: true })}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar nota, etiqueta..."
                  className="w-full input-base rounded-xl pl-8 pr-3 py-2 text-xs"
                />
              </div>

              <select
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="input-base rounded-xl px-3 py-2 text-xs"
              >
                <option value="all">Todas las cuentas</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="input-base rounded-xl px-3 py-2 text-xs"
              >
                <option value="all">Todos los tipos</option>
                <option value="expense">Solo gastos</option>
                <option value="income">Solo ingresos</option>
                <option value="transfer">Transferencias</option>
              </select>

              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="input-base rounded-xl px-3 py-2 text-xs"
              >
                <option value="all">Todas las categorías</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Lista de movimientos */}
          <div className="surface-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
            {filteredTx.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <p className="text-sm font-medium text-primary">Sin movimientos para estos filtros</p>
                <p className="text-xs text-muted mt-1">
                  Prueba ampliar el período o registra un nuevo movimiento con el botón +.
                </p>
              </div>
            ) : (
              filteredTx.map((tx) => {
                const cat = categories.find((c) => c.id === tx.categoryId);
                const acc = accounts.find((a) => a.id === tx.accountId);
                const toAcc = tx.toAccountId ? accounts.find((a) => a.id === tx.toAccountId) : null;
                const Icon =
                  tx.type === 'transfer'
                    ? ArrowLeftRight
                    : cat
                      ? getIconComponent(cat.icon)
                      : tx.type === 'income'
                        ? ArrowDownLeft
                        : ArrowUpRight;

                const iconColor =
                  tx.type === 'transfer'
                    ? '#3B82F6'
                    : cat?.color || (tx.type === 'income' ? '#10B981' : '#EF4444');

                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-elevated/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${iconColor}1D`, color: iconColor }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-primary truncate">
                            {tx.note || (tx.type === 'transfer' ? 'Transferencia entre cuentas' : cat?.name || 'Movimiento')}
                          </p>
                          {tx.tag && (
                            <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-elevated border border-subtle text-[10px] text-secondary">
                              {tx.tag}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted truncate mt-0.5">
                          {formatFullDate(tx.date)} ·{' '}
                          {tx.type === 'transfer'
                            ? `${acc?.name || 'Origen'} → ${toAcc?.name || 'Destino'}`
                            : `${cat?.name || 'Sin categoría'} · ${acc?.name || 'Cuenta'}`}
                          {tx.type === 'transfer' && tx.effectiveRate
                            ? ` · Tasa ${Number(tx.effectiveRate).toFixed(tx.currency === 'VES' || tx.toCurrency === 'VES' ? 2 : 4)}`
                            : tx.appliedRate
                              ? ` · Tasa Bs ${Number(tx.appliedRate).toFixed(2)}`
                              : ''}
                          {tx.type === 'transfer' && Math.abs(Number(tx.feeUsd) || 0) >= 0.01
                            ? ` · ${Number(tx.feeUsd) > 0 ? 'Comisión/Spread' : 'A favor'} ${formatCurrency(Math.abs(tx.feeUsd), 'USD', { privacy })}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <p
                          className={`text-sm font-semibold ${
                            tx.type === 'income'
                              ? 'text-emerald-500'
                              : tx.type === 'expense'
                                ? 'text-rose-500'
                                : 'text-blue-500'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '-'}
                          {formatCurrency(tx.amount, tx.currency, { privacy })}
                        </p>
                        <p className="text-[11px] text-muted">
                          {tx.type === 'transfer' && tx.toAmount !== undefined
                            ? `→ +${formatCurrency(tx.toAmount, tx.toCurrency || tx.currency, { privacy })}`
                            : tx.currency === 'VES'
                              ? formatCurrency(tx.usdAmount, 'USD', { privacy })
                              : formatCurrency(tx.vesAmount, 'VES', { privacy })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTransaction(tx.id)}
                        title="Eliminar movimiento"
                        className="p-1.5 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =======================================================
          SUB-VISTA 2: GESTIÓN DE CUENTAS
         ======================================================= */}
      {subTab === 'accounts' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {accounts.map((acc) => {
            const Icon = getIconComponent(acc.icon);
            const usdVal = accountBalanceToUsd(acc.balance, acc.currency, rates, settings.defaultVesRateType);
            return (
              <div key={acc.id} className="surface-card rounded-2xl p-4 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${acc.color}20`, color: acc.color }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-primary">{acc.name}</p>
                      <span className="text-[11px] text-muted uppercase">{acc.currency}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditAccount(acc)}
                      className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-elevated"
                      aria-label="Editar cuenta"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {accounts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteAccount(acc.id)}
                        className="p-1.5 rounded-lg text-secondary hover:text-rose-500 hover:bg-rose-500/10"
                        aria-label="Eliminar cuenta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-2xl font-bold text-primary tabular-nums">
                    {formatCurrency(acc.balance, acc.currency, { privacy })}
                  </p>
                  {acc.currency !== 'USD' && (
                    <p className="text-xs text-muted tabular-nums mt-0.5">
                      ≈ {formatCurrency(usdVal, 'USD', { privacy })}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =======================================================
          SUB-VISTA 3: GESTOR DE CATEGORÍAS Y PRESUPUESTOS
         ======================================================= */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {categories.map((cat) => {
            const Icon = getIconComponent(cat.icon);
            return (
              <div
                key={cat.id}
                className="surface-card rounded-2xl p-3.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-primary truncate">{cat.name}</p>
                    <p className="text-[11px] text-muted">
                      {cat.type === 'income' ? 'Ingreso' : 'Gasto'}
                      {cat.type === 'expense' && Number(cat.monthlyBudget) > 0
                        ? ` · Presupuesto ${formatCurrency(cat.monthlyBudget, 'USD', { privacy })}/mes`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-elevated"
                    aria-label="Editar categoría"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCategory(cat.id)}
                    className="p-1.5 rounded-lg text-secondary hover:text-rose-500 hover:bg-rose-500/10"
                    aria-label="Eliminar categoría"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Cuenta */}
      <Modal
        open={Boolean(accountModal)}
        onClose={() => setAccountModal(null)}
        title={accountModal?.mode === 'edit' ? 'Editar cuenta' : 'Nueva cuenta'}
        subtitle="Soporta USD, Bolívares (VES), Euros y USDT"
      >
        <form onSubmit={handleSaveAccount} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Nombre de la cuenta</label>
            <input
              type="text"
              required
              value={accForm.name}
              onChange={(e) => setAccForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ej. Banesco Bs, Facebank USD, Binance"
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Moneda</label>
              <select
                value={accForm.currency}
                onChange={(e) => setAccForm((p) => ({ ...p, currency: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm"
              >
                <option value="USD">USD ($)</option>
                <option value="VES">Bolívares (Bs)</option>
                <option value="USDT">USDT</option>
                <option value="EUR">Euro (€)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Saldo actual</label>
              <input
                type="number"
                step="0.01"
                value={accForm.balance}
                onChange={(e) => setAccForm((p) => ({ ...p, balance: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Ícono</label>
            <div className="flex flex-wrap gap-1.5">
              {ACCOUNT_ICON_OPTIONS.map((iconName) => {
                const Icon = getIconComponent(iconName);
                const selected = accForm.icon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setAccForm((p) => ({ ...p, icon: iconName }))}
                    className={`p-2 rounded-xl border ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                        : 'border-subtle bg-elevated text-secondary'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Color</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccForm((p) => ({ ...p, color: hex }))}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    accForm.color === hex ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-emerald-500 scale-110' : ''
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
            Guardar cuenta
          </button>
        </form>
      </Modal>

      {/* Modal Categoría */}
      <Modal
        open={Boolean(categoryModal)}
        onClose={() => setCategoryModal(null)}
        title={categoryModal?.mode === 'edit' ? 'Editar categoría' : 'Nueva categoría'}
        subtitle="Personaliza nombre, color, ícono y presupuesto mensual opcional"
      >
        <form onSubmit={handleSaveCategory} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Nombre</label>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ej. Educación, Mascotas"
                className="w-full input-base rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Tipo</label>
              <select
                value={catForm.type}
                onChange={(e) => setCatForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full input-base rounded-xl px-3 py-2 text-sm"
              >
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
              </select>
            </div>
          </div>

          {catForm.type === 'expense' && (
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">
                Presupuesto mensual en USD (opcional, 0 = sin límite)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={catForm.monthlyBudget}
                onChange={(e) => setCatForm((p) => ({ ...p, monthlyBudget: e.target.value }))}
                placeholder="Ej. 150"
                className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Ícono</label>
            <div className="grid grid-cols-7 gap-1.5">
              {CATEGORY_ICON_OPTIONS.map((iconName) => {
                const Icon = getIconComponent(iconName);
                const selected = catForm.icon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setCatForm((p) => ({ ...p, icon: iconName }))}
                    className={`p-2 rounded-xl border flex items-center justify-center ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                        : 'border-subtle bg-elevated text-secondary'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Color</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCatForm((p) => ({ ...p, color: hex }))}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    catForm.color === hex ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-emerald-500 scale-110' : ''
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
            Guardar categoría
          </button>
        </form>
      </Modal>
    </div>
  );
}
