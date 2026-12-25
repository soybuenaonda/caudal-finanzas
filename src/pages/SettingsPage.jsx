import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  KeyRound,
  Trash2,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Check,
  RefreshCw,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { exportWorkbookToExcel } from '../utils/excelExport';
import { RATE_TYPE_OPTIONS } from '../utils/rates';

export default function SettingsPage({ installPrompt, onInstallPwa }) {
  const {
    state,
    ratesLoading,
    refreshRates,
    updateSettings,
    updateManualRates,
    exportBackupJson,
    importBackupJson,
    resetToEmpty,
    loadDemoData,
    showToast,
  } = useFinance();

  const { settings, rates } = state;
  const fileInputRef = useRef(null);

  const [cotizaveKey, setCotizaveKey] = useState(settings.apiKeys?.cotizaveKey || '');
  const [dolarVzlaKey, setDolarVzlaKey] = useState(settings.apiKeys?.dolarVzlaKey || '');
  const [manualBinance, setManualBinance] = useState(String(rates.binanceP2P || ''));
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSaveKeys = (e) => {
    e.preventDefault();
    updateSettings({
      apiKeys: {
        cotizaveKey: cotizaveKey.trim(),
        dolarVzlaKey: dolarVzlaKey.trim(),
      },
    });
    showToast('Claves guardadas localmente en tu dispositivo.');
    refreshRates({ silent: false });
  };

  const handleSaveBinanceManual = (e) => {
    e.preventDefault();
    const val = Number(manualBinance);
    if (val > 0) {
      updateManualRates({ binanceP2P: val, manualBinance: true });
    }
  };

  const handleExportExcel = () => {
    try {
      const filename = exportWorkbookToExcel({
        accounts: state.accounts,
        categories: state.categories,
        transactions: state.transactions,
        goals: state.goals,
        casheaPurchases: state.casheaPurchases,
        creditCards: state.creditCards,
        rates: state.rates,
        defaultVesRateType: state.settings.defaultVesRateType,
      });
      showToast(`Archivo Excel "${filename}" generado con 5 hojas.`);
    } catch {
      showToast('Ocurrió un error al generar el archivo Excel.', 'error');
    }
  };

  const handleImportJsonChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importBackupJson(parsed);
      } catch {
        showToast('No se pudo leer el archivo JSON seleccionado.', 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      {/* 1. Exportación a Excel (.xlsx) y Respaldo Local JSON */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-primary">Exportación a Excel (.xlsx) y Respaldo Local</h3>
            <p className="text-xs text-muted mt-0.5">
              Tus datos viven 100% en este dispositivo (IndexedDB + localStorage). Exporta tu libro de Excel organizado en 5 hojas o haz copias JSON cuando cambies de teléfono.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Descargar Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={exportBackupJson}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-elevated border border-subtle text-primary text-xs font-semibold hover:opacity-90"
          >
            <Download className="w-4 h-4 text-blue-500" />
            Exportar respaldo JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-elevated border border-subtle text-primary text-xs font-semibold hover:opacity-90"
          >
            <Upload className="w-4 h-4 text-amber-500" />
            Importar respaldo JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJsonChange}
            className="hidden"
          />
        </div>

        <div className="text-[11px] text-muted bg-elevated/60 border border-subtle rounded-xl px-3.5 py-2.5">
          Hojas incluidas en el Excel: <strong className="text-secondary">Resumen</strong>,{' '}
          <strong className="text-secondary">Movimientos</strong>,{' '}
          <strong className="text-secondary">Metas y Ahorros</strong>,{' '}
          <strong className="text-secondary">Cashea y Credito</strong> y{' '}
          <strong className="text-secondary">Categorias</strong>.
        </div>
      </section>

      {/* 2. Tasas de Cambio: Binance P2P Manual + API Keys Opcionales */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-primary">Tasas de cambio y proveedores opcionales</h3>
            <p className="text-xs text-muted mt-0.5">
              Por defecto se consulta BCV (`bcv.today`) y Paralelo (`ve.dolarapi.com`) sin API key. Agrega una clave gratuita de Cotizave o DolarVZLA si deseas consultar Binance P2P en vivo.
            </p>
          </div>
        </div>

        {/* Tasa Binance P2P manual rápida */}
        <form onSubmit={handleSaveBinanceManual} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-secondary mb-1">
              Tasa Binance P2P manual / personalizada (Bs)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={manualBinance}
              onChange={(e) => setManualBinance(e.target.value)}
              className="w-full input-base rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-secondary mb-1">Tasa predeterminada en movimientos</label>
            <select
              value={settings.defaultRateType || 'bcv'}
              onChange={(e) => updateSettings({ defaultRateType: e.target.value })}
              className="w-full input-base rounded-xl px-3 py-2 text-sm"
            >
              {RATE_TYPE_OPTIONS.filter((o) => o.id !== 'custom').map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold h-[38px]"
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar P2P
            </button>
          </div>
        </form>

        {/* API Keys opcionales */}
        <form onSubmit={handleSaveKeys} className="pt-3 border-t border-subtle space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">
                API Key de Cotizave (opcional · ve-bcv, ve-paralelo, P2P)
              </label>
              <input
                type="password"
                value={cotizaveKey}
                onChange={(e) => setCotizaveKey(e.target.value)}
                placeholder="Pega tu clave gratuita de Cotizave"
                className="w-full input-base rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">
                API Key de DolarVZLA (opcional · Binance P2P USDT/VES)
              </label>
              <input
                type="password"
                value={dolarVzlaKey}
                onChange={(e) => setDolarVzlaKey(e.target.value)}
                placeholder="Pega tu clave gratuita de DolarVZLA"
                className="w-full input-base rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-muted flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Las claves se guardan únicamente en tu navegador.
            </span>
            <button
              type="submit"
              disabled={ratesLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-elevated border border-subtle text-xs font-semibold text-primary hover:opacity-90"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
              Guardar claves y probar
            </button>
          </div>
        </form>
      </section>

      {/* 3. Instalar como App (PWA) */}
      <section className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-elevated border border-subtle text-primary flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-primary">Instalar en Android o iOS (PWA Offline)</h3>
            <p className="text-xs text-muted mt-0.5">
              En <strong>Android (Chrome)</strong>: menú ⋮ → "Instalar aplicación". En <strong>iOS (Safari)</strong>: botón Compartir → "Agregar a pantalla de inicio". Funciona sin internet.
            </p>
          </div>
        </div>
        {installPrompt && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
          >
            Instalar app ahora
          </button>
        )}
      </section>

      {/* 4. Gestión de Datos de Demostración y Reinicio */}
      <section className="surface-card rounded-2xl p-5 space-y-3 border-rose-500/20">
        <h3 className="text-sm font-semibold text-primary">Datos de ejemplo y reinicio</h3>
        <p className="text-xs text-muted">
          Borra los datos de demostración para iniciar con tus cuentas limpias en cero (manteniendo tus categorías base y tasas actuales).
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 text-xs font-semibold hover:bg-rose-500/20 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Borrar datos de ejemplo y empezar en cero
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-rose-500 font-medium">¿Seguro? Se limpiarán movimientos, metas y compromisos:</span>
              <button
                type="button"
                onClick={() => {
                  resetToEmpty();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Sí, empezar en cero
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-elevated border border-subtle text-xs text-secondary"
              >
                Cancelar
              </button>
            </div>
          )}

          {!state.isDemo && (
            <button
              type="button"
              onClick={loadDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-elevated border border-subtle text-secondary hover:text-primary text-xs font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Cargar datos de demostración
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
