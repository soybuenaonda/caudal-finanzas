// Exportación a Excel (.xlsx) 100% en el cliente usando SheetJS
// Genera 5 hojas bien estructuradas: Resumen, Movimientos, Metas y Ahorros, Cashea y Credito, Categorias

import * as XLSX from 'xlsx';
import { accountBalanceToUsd } from './rates';
import { toISODate } from './format';

function applyColumnWidths(ws, widths) {
  ws['!cols'] = widths.map((wch) => ({ wch }));
}

export function exportWorkbookToExcel({
  accounts = [],
  categories = [],
  transactions = [],
  goals = [],
  casheaPurchases = [],
  creditCards = [],
  rates = {},
  periodLabel = 'Todo el historial',
  defaultVesRateType = 'bcv',
}) {
  const wb = XLSX.utils.book_new();
  const accountMap = Object.fromEntries(accounts.map((a) => [a.id, a]));
  const categoryMap = Object.fromEntries(categories.map((c) => [c.id, c]));

  // Totales del período
  let totalIncomeUsd = 0;
  let totalExpenseUsd = 0;
  let totalIncomeVes = 0;
  let totalExpenseVes = 0;

  transactions.forEach((tx) => {
    if (tx.type === 'income') {
      totalIncomeUsd += Number(tx.usdAmount) || 0;
      totalIncomeVes += Number(tx.vesAmount) || 0;
    } else if (tx.type === 'expense') {
      totalExpenseUsd += Number(tx.usdAmount) || 0;
      totalExpenseVes += Number(tx.vesAmount) || 0;
    }
  });

  const totalNetWorthUsd = accounts.reduce(
    (sum, acc) => sum + accountBalanceToUsd(acc.balance, acc.currency, rates, defaultVesRateType),
    0
  );

  // =========================================================
  // HOJA 1: Resumen
  // =========================================================
  const resumenRows = [
    ['CAUDAL — REPORTE FINANCIERO PERSONAL'],
    ['Fecha de generación', toISODate(new Date())],
    ['Período incluido', periodLabel],
    [],
    ['TASAS DE CAMBIO DE REFERENCIA', 'Valor (Bs)', 'Fuente'],
    ['BCV (USD/VES)', Number(rates.bcvUsd) || 0, rates.sources?.bcv || 'Local'],
    ['BCV (EUR/VES)', Number(rates.bcvEur) || 0, rates.sources?.bcv || 'Local'],
    ['Paralelo (USD/VES)', Number(rates.paralelo) || 0, rates.sources?.paralelo || 'Local'],
    ['Binance P2P (USDT/VES)', Number(rates.binanceP2P) || 0, rates.sources?.binance || 'Manual'],
    [],
    ['RESUMEN DE FLUJO DEL PERÍODO', 'USD', 'Bolívares (VES)'],
    ['Total Ingresos', Number(totalIncomeUsd.toFixed(2)), Number(totalIncomeVes.toFixed(2))],
    ['Total Gastos', Number(totalExpenseUsd.toFixed(2)), Number(totalExpenseVes.toFixed(2))],
    [
      'Balance Neto del Período',
      Number((totalIncomeUsd - totalExpenseUsd).toFixed(2)),
      Number((totalIncomeVes - totalExpenseVes).toFixed(2)),
    ],
    [],
    ['PATRIMONIO POR CUENTA', 'Moneda', 'Saldo en Moneda', 'Equivalente USD'],
    ...accounts.map((acc) => [
      acc.name,
      acc.currency,
      Number((Number(acc.balance) || 0).toFixed(2)),
      Number(accountBalanceToUsd(acc.balance, acc.currency, rates, defaultVesRateType).toFixed(2)),
    ]),
    ['PATRIMONIO CONSOLIDADO TOTAL', 'USD', '', Number(totalNetWorthUsd.toFixed(2))],
  ];

  const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
  applyColumnWidths(wsResumen, [34, 18, 20, 20]);
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen');

  // =========================================================
  // HOJA 2: Movimientos
  // =========================================================
  const movRows = [
    [
      'Fecha',
      'Tipo',
      'Categoría',
      'Cuenta Origen',
      'Cuenta Destino',
      'Monto Original',
      'Moneda',
      'Monto Recibido (Transf.)',
      'Moneda Destino',
      'Comisión / Spread (USD)',
      'Tasa Aplicada',
      'Tipo Tasa',
      'Equivalente USD',
      'Equivalente Bs',
      'Nota',
      'Etiqueta',
    ],
    ...transactions.map((tx) => {
      const tipoLabel =
        tx.type === 'income' ? 'Ingreso' : tx.type === 'expense' ? 'Gasto' : 'Transferencia';
      const catName =
        tx.type === 'transfer' ? 'Transferencia' : categoryMap[tx.categoryId]?.name || 'Sin categoría';
      const fromAcc = accountMap[tx.accountId]?.name || '—';
      const toAcc = tx.toAccountId ? accountMap[tx.toAccountId]?.name || '—' : '—';
      return [
        tx.date,
        tipoLabel,
        catName,
        fromAcc,
        toAcc,
        Number(tx.amount) || 0,
        tx.currency,
        tx.type === 'transfer' ? Number(tx.toAmount) || 0 : '',
        tx.type === 'transfer' ? tx.toCurrency || '' : '',
        tx.type === 'transfer' ? Number(tx.feeUsd) || 0 : '',
        Number(tx.effectiveRate || tx.appliedRate) || 0,
        tx.rateType || 'bcv',
        Number(tx.usdAmount) || 0,
        Number(tx.vesAmount) || 0,
        tx.note || '',
        tx.tag || '',
      ];
    }),
  ];

  const wsMov = XLSX.utils.aoa_to_sheet(movRows);
  applyColumnWidths(wsMov, [13, 14, 18, 20, 20, 15, 9, 20, 14, 20, 15, 12, 16, 18, 30, 14]);
  XLSX.utils.book_append_sheet(wb, wsMov, 'Movimientos');

  // =========================================================
  // HOJA 3: Metas y Ahorros
  // =========================================================
  const metasRows = [
    ['METAS DE AHORRO'],
    [
      'Meta',
      'Objetivo (USD)',
      'Ahorrado (USD)',
      'Restante (USD)',
      'Avance (%)',
      'Fecha Límite',
      'Cuenta Asociada',
      'Plan Activo',
      'Recordatorio Quincenal',
    ],
    ...goals.map((g) => {
      const target = Number(g.targetAmount) || 0;
      const saved = Number(g.currentAmount) || 0;
      const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
      return [
        g.name,
        Number(target.toFixed(2)),
        Number(saved.toFixed(2)),
        Number(Math.max(0, target - saved).toFixed(2)),
        Number(pct.toFixed(1)),
        g.targetDate || '—',
        accountMap[g.accountId]?.name || 'Sin asignar',
        g.planType || 'Manual',
        g.biweeklyReminder ? 'Sí (15 y último)' : 'No',
      ];
    }),
    [],
    ['CALENDARIO DE APORTES QUINCENALES'],
    ['Meta', 'Quincena #', 'Fecha Programada', 'Monto Sugerido (USD)', 'Estado', 'Fecha Cumplida'],
  ];

  goals.forEach((g) => {
    (g.schedule || []).forEach((item) => {
      metasRows.push([
        g.name,
        item.quincenaNumber,
        item.date,
        Number(item.amount) || 0,
        item.completed ? 'Cumplida' : 'Pendiente',
        item.completedAt ? String(item.completedAt).slice(0, 10) : '—',
      ]);
    });
  });

  const wsMetas = XLSX.utils.aoa_to_sheet(metasRows);
  applyColumnWidths(wsMetas, [28, 15, 16, 18, 12, 16, 20, 18, 22]);
  XLSX.utils.book_append_sheet(wb, wsMetas, 'Metas y Ahorros');

  // =========================================================
  // HOJA 4: Cashea y Credito
  // =========================================================
  const compromisosRows = [
    ['CUOTAS CASHEA'],
    [
      'Compra / Comercio',
      'Fecha Compra',
      'Total Compra (USD)',
      'Inicial Pagada (USD)',
      'Cuota #',
      'Monto Cuota (USD)',
      'Fecha Vencimiento',
      'Estado',
      'Fecha de Pago',
    ],
  ];

  casheaPurchases.forEach((p) => {
    (p.installments || []).forEach((inst) => {
      compromisosRows.push([
        p.title,
        p.purchaseDate,
        Number(p.totalAmount) || 0,
        Number(p.initialPayment) || 0,
        `${inst.number}/${p.installments.length}`,
        Number(inst.amount) || 0,
        inst.dueDate,
        inst.status === 'paid' ? 'Pagada' : 'Pendiente',
        inst.paidAt ? String(inst.paidAt).slice(0, 10) : '—',
      ]);
    });
  });

  compromisosRows.push(
    [],
    ['TARJETAS DE CRÉDITO'],
    [
      'Tarjeta',
      'Moneda',
      'Límite de Crédito',
      'Saldo Consumido',
      'Disponible Real',
      'Día de Corte',
      'Día Límite de Pago',
    ],
    ...creditCards.map((c) => [
      c.name,
      c.currency || 'USD',
      Number(c.limit) || 0,
      Number(c.consumed) || 0,
      Number(Math.max(0, (Number(c.limit) || 0) - (Number(c.consumed) || 0)).toFixed(2)),
      c.cutoffDay,
      c.paymentDueDay,
    ])
  );

  const wsCompromisos = XLSX.utils.aoa_to_sheet(compromisosRows);
  applyColumnWidths(wsCompromisos, [26, 14, 18, 18, 12, 18, 18, 13, 15]);
  XLSX.utils.book_append_sheet(wb, wsCompromisos, 'Cashea y Credito');

  // =========================================================
  // HOJA 5: Categorias
  // =========================================================
  const catStats = {};
  transactions.forEach((tx) => {
    if (tx.type === 'transfer') return;
    const key = tx.categoryId || 'other';
    if (!catStats[key]) {
      catStats[key] = { count: 0, usd: 0, ves: 0 };
    }
    catStats[key].count += 1;
    catStats[key].usd += Number(tx.usdAmount) || 0;
    catStats[key].ves += Number(tx.vesAmount) || 0;
  });

  const catRows = [
    [
      'Categoría',
      'Tipo',
      'Movimientos',
      'Total Acumulado (USD)',
      'Total Acumulado (Bs)',
      'Presupuesto Mensual (USD)',
      'Uso del Presupuesto (%)',
    ],
    ...categories.map((cat) => {
      const s = catStats[cat.id] || { count: 0, usd: 0, ves: 0 };
      const budget = Number(cat.monthlyBudget) || 0;
      const pct = budget > 0 ? Number(((s.usd / budget) * 100).toFixed(1)) : 0;
      return [
        cat.name,
        cat.type === 'income' ? 'Ingreso' : 'Gasto',
        s.count,
        Number(s.usd.toFixed(2)),
        Number(s.ves.toFixed(2)),
        budget > 0 ? budget : 'Sin límite',
        budget > 0 ? pct : '—',
      ];
    }),
  ];

  const wsCats = XLSX.utils.aoa_to_sheet(catRows);
  applyColumnWidths(wsCats, [24, 12, 14, 22, 22, 24, 22]);
  XLSX.utils.book_append_sheet(wb, wsCats, 'Categorias');

  const filename = `Caudal_Finanzas_${toISODate(new Date())}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}
