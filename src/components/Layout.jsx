import React from 'react';
import {
  LayoutDashboard,
  ArrowUpDown,
  Target,
  CreditCard,
  Settings,
  Eye,
  EyeOff,
  Moon,
  Sun,
  Plus,
  Bell,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import RatesBar from './RatesBar';

const NAV_ITEMS = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard, section: 'finanzas' },
  { id: 'movements', label: 'Movimientos', icon: ArrowUpDown, section: 'finanzas' },
  { id: 'savings', label: 'Ahorros', icon: Target, section: 'ahorros' },
  { id: 'commitments', label: 'Compromisos', icon: CreditCard, section: 'finanzas' },
  { id: 'settings', label: 'Ajustes', icon: Settings, section: 'sistema' },
];

export default function Layout({ activeTab, onTabChange, onOpenQuickAdd, children }) {
  const {
    state,
    toggleTheme,
    togglePrivacyMode,
    upcomingReminders,
    resetToEmpty,
    toast,
  } = useFinance();

  const { theme, privacyMode } = state.settings;
  const urgentCount = upcomingReminders.length;

  return (
    <div className="min-h-screen bg-canvas text-primary flex">
      {/* Sidebar fijo en escritorio */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-subtle bg-surface sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-subtle flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0F1115] border border-white/10 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none">
              <path d="M8 21C8 14.5 12.5 10 19 10H23.5" stroke="#10B981" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M9 23.5H21.5C23.2 23.5 24.5 22.2 24.5 20.5V16.5" stroke="#F4F6FA" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="23.5" cy="10" r="2" fill="#10B981" />
            </svg>
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight text-primary">Caudal</h1>
            <p className="text-[11px] text-muted">Finanzas Personales · VE</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {/* Bloque 1: Finanzas (Flujo Diario) */}
          <div>
            <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Finanzas · Flujo Diario
            </p>
            <div className="space-y-1">
              {NAV_ITEMS.filter((i) => i.section === 'finanzas').map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-emerald-500/12 text-emerald-500'
                        : 'text-secondary hover:text-primary hover:bg-elevated'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.id === 'commitments' && urgentCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-500/15 text-amber-500 tabular-nums">
                        {urgentCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bloque 2: Ahorros y Metas */}
          <div>
            <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Ahorros y Metas
            </p>
            <div className="space-y-1">
              {NAV_ITEMS.filter((i) => i.section === 'ahorros').map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-emerald-500/12 text-emerald-500'
                        : 'text-secondary hover:text-primary hover:bg-elevated'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bloque 3: Sistema */}
          <div>
            <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Sistema
            </p>
            {NAV_ITEMS.filter((i) => i.section === 'sistema').map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-emerald-500/12 text-emerald-500'
                      : 'text-secondary hover:text-primary hover:bg-elevated'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-subtle">
          <button
            type="button"
            onClick={() => onOpenQuickAdd('expense')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nuevo movimiento
          </button>
        </div>
      </aside>

      {/* Contenido principal centrado */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header superior */}
        <header className="sticky top-0 z-30 bg-canvas/90 backdrop-blur-md border-b border-subtle pt-safe">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="lg:hidden w-8 h-8 rounded-lg bg-[#0F1115] border border-white/10 flex items-center justify-center">
                <svg viewBox="0 0 32 32" className="w-4 h-4" fill="none">
                  <path d="M8 21C8 14.5 12.5 10 19 10H23.5" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
                  <path d="M9 23.5H21.5C23.2 23.5 24.5 22.2 24.5 20.5V16.5" stroke="#F4F6FA" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="23.5" cy="10" r="2.2" fill="#10B981" />
                </svg>
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-primary leading-tight">
                  {NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Caudal'}
                </h2>
                <p className="text-[11px] text-muted hidden sm:block">
                  {activeTab === 'savings'
                    ? 'Sección Ahorros y Metas · Planificación independiente'
                    : 'Sección Finanzas · Flujo diario y patrimonio 100% local'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {urgentCount > 0 && (
                <button
                  type="button"
                  onClick={() => onTabChange('commitments')}
                  title={`${urgentCount} pagos próximos en los siguientes 7 días`}
                  className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/12 text-amber-500 text-xs font-medium hover:bg-amber-500/20 transition-colors"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{urgentCount} próximo{urgentCount > 1 ? 's' : ''}</span>
                  <span className="sm:hidden tabular-nums">{urgentCount}</span>
                </button>
              )}

              <button
                type="button"
                onClick={togglePrivacyMode}
                title={privacyMode ? 'Mostrar montos' : 'Modo discreto (ocultar montos)'}
                aria-label="Modo discreto"
                className={`p-2 rounded-xl border transition-colors ${
                  privacyMode
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                    : 'bg-surface border-subtle text-secondary hover:text-primary'
                }`}
              >
                {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label="Cambiar tema"
                className="p-2 rounded-xl bg-surface border border-subtle text-secondary hover:text-primary transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Cuerpo scrolleable */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 pb-28 lg:pb-10 space-y-4">
          {/* Aviso claro si los datos de demostración están activos */}
          {state.isDemo && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs">
              <span className="text-secondary">
                <strong className="text-primary">Modo demostración:</strong> estás viendo datos de ejemplo. Todo se guarda localmente en tu dispositivo.
              </span>
              <button
                type="button"
                onClick={resetToEmpty}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-subtle text-primary font-medium hover:bg-elevated transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                Empezar en cero
              </button>
            </div>
          )}

          {/* Panel superior de tasas en tiempo real */}
          <RatesBar />

          {/* Vista activa */}
          {children}
        </main>
      </div>

      {/* Botón flotante (+) de acción rápida en móvil/tablet (en escritorio el CTA está fijo en el sidebar) */}
      <button
        type="button"
        onClick={() => onOpenQuickAdd('expense')}
        aria-label="Registrar movimiento rápido"
        title="Registrar gasto, ingreso o transferencia"
        className="lg:hidden fixed z-40 right-4 bottom-20 w-13 h-13 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-lg shadow-emerald-950/30 flex items-center justify-center transition-all"
      >
        <Plus className="w-6 h-6" strokeWidth={2.4} />
      </button>

      {/* Barra de navegación inferior fija en móvil */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-subtle pb-safe">
        <div className="grid grid-cols-5 max-w-lg mx-auto px-1 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                  active ? 'text-emerald-500' : 'text-muted hover:text-primary'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                  {item.id === 'commitments' && urgentCount > 0 && (
                    <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-amber-500" />
                  )}
                </div>
                <span className="text-[10px] font-medium mt-0.5 leading-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast discreto */}
      {toast && (
        <div className="fixed top-16 right-4 z-50 max-w-xs surface-card shadow-xl rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border-strong">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              toast.tone === 'error'
                ? 'bg-rose-500'
                : toast.tone === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
            }`}
          />
          <span className="text-primary">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
