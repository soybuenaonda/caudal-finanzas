import { generateBiweeklyDates, createId } from './format.js';

/**
 * Genera y compara 4 métodos de ahorro quincenal (15 y último de cada mes):
 * 1. fixed: Cuota fija
 * 2. stepped: Escalonado creciente (empieza pequeño y sube gradualmente)
 * 3. percentage: Regla porcentual sobre ingresos quincenales
 * 4. inverse: Ahorro inverso (de mayor a menor, saliendo primero de montos grandes)
 */
export function buildSavingsPlans({
  targetAmount = 600,
  quincenas = 12,
  biweeklyIncome = 250,
  incomePercent = 20,
  startDate = new Date(),
}) {
  const target = Math.max(1, Number(targetAmount) || 0);
  const count = Math.max(2, Math.min(72, Math.round(Number(quincenas) || 6)));
  const income = Math.max(0, Number(biweeklyIncome) || 0);
  const pct = Math.max(1, Math.min(90, Number(incomePercent) || 20));

  const dates = generateBiweeklyDates(startDate, count);

  const normalizeSchedule = (rawAmounts, customDates = dates) => {
    const items = rawAmounts.map((amt, idx) => ({
      id: createId('q'),
      date: customDates[idx].date,
      label: customDates[idx].label,
      quincenaNumber: idx + 1,
      amount: Math.round(amt * 100) / 100,
      completed: false,
      completedAt: null,
    }));

    // Ajuste exacto de centavos en la última cuota para cuadrar el objetivo
    if (items.length > 0 && customDates === dates) {
      const currentSum = items.reduce((acc, i) => acc + i.amount, 0);
      const diff = Math.round((target - currentSum) * 100) / 100;
      items[items.length - 1].amount = Math.max(
        0.01,
        Math.round((items[items.length - 1].amount + diff) * 100) / 100
      );
    }

    let running = 0;
    return items.map((item) => {
      running = Math.round((running + item.amount) * 100) / 100;
      return { ...item, cumulative: running };
    });
  };

  // 1. Cuota fija
  const fixedRaw = Array.from({ length: count }, () => target / count);
  const fixedSchedule = normalizeSchedule(fixedRaw);

  // 2. Escalonado creciente (progresión aritmética de peso 0.5x hasta 1.5x)
  const weightsAsc = Array.from({ length: count }, (_, i) => 0.5 + (i / (count - 1)) * 1.0);
  const weightSumAsc = weightsAsc.reduce((a, b) => a + b, 0);
  const steppedRaw = weightsAsc.map((w) => (target * w) / weightSumAsc);
  const steppedSchedule = normalizeSchedule(steppedRaw);

  // 3. Regla porcentual sobre ingresos
  const perQuincenaByIncome = income > 0 ? Math.round(((income * pct) / 100) * 100) / 100 : Math.round((target / count) * 100) / 100;
  const neededQuincenasForPct = perQuincenaByIncome > 0 ? Math.max(1, Math.min(72, Math.ceil(target / perQuincenaByIncome))) : count;
  const pctDates = generateBiweeklyDates(startDate, neededQuincenasForPct);
  let remainingForPct = target;
  const pctRaw = pctDates.map((_, idx) => {
    if (idx === pctDates.length - 1) {
      return Math.max(0.01, Math.round(remainingForPct * 100) / 100);
    }
    const amt = Math.min(remainingForPct, perQuincenaByIncome);
    remainingForPct = Math.max(0, remainingForPct - amt);
    return amt;
  });
  const pctSchedule = normalizeSchedule(pctRaw, pctDates);
  const requiredPercentToHitDeadline = income > 0 ? Number((((target / count) / income) * 100).toFixed(1)) : 0;

  // 4. Ahorro inverso (de mayor a menor: de 1.5x bajando a 0.5x)
  const weightsDesc = [...weightsAsc].reverse();
  const inverseRaw = weightsDesc.map((w) => (target * w) / weightSumAsc);
  const inverseSchedule = normalizeSchedule(inverseRaw);

  return [
    {
      id: 'fixed',
      name: 'Cuota fija',
      tagline: 'Predecible y constante',
      description: 'Apartas exactamente el mismo monto cada 15 y último hasta completar la meta.',
      quincenasCount: fixedSchedule.length,
      firstAmount: fixedSchedule[0]?.amount || 0,
      lastAmount: fixedSchedule[fixedSchedule.length - 1]?.amount || 0,
      minAmount: Math.min(...fixedSchedule.map((i) => i.amount)),
      maxAmount: Math.max(...fixedSchedule.map((i) => i.amount)),
      total: target,
      endDate: fixedSchedule[fixedSchedule.length - 1]?.date,
      schedule: fixedSchedule,
    },
    {
      id: 'stepped',
      name: 'Escalonado creciente',
      tagline: 'Arranque ligero',
      description: 'Empiezas con cuotas bajas para crear el hábito y subes progresivamente cada quincena.',
      quincenasCount: steppedSchedule.length,
      firstAmount: steppedSchedule[0]?.amount || 0,
      lastAmount: steppedSchedule[steppedSchedule.length - 1]?.amount || 0,
      minAmount: Math.min(...steppedSchedule.map((i) => i.amount)),
      maxAmount: Math.max(...steppedSchedule.map((i) => i.amount)),
      total: target,
      endDate: steppedSchedule[steppedSchedule.length - 1]?.date,
      schedule: steppedSchedule,
    },
    {
      id: 'percentage',
      name: 'Regla porcentual',
      tagline: `${pct}% de tu ingreso quincenal`,
      description:
        income > 0
          ? `Apartando ${pct}% de $${income.toFixed(0)} ($${perQuincenaByIncome.toFixed(2)}/quincena) logras la meta en ${pctSchedule.length} quincenas. Para lograrla en ${count}, necesitas ${requiredPercentToHitDeadline}% de tu ingreso.`
          : 'Define tu ingreso quincenal para calcular el plazo exacto con un porcentaje fijo.',
      quincenasCount: pctSchedule.length,
      firstAmount: pctSchedule[0]?.amount || 0,
      lastAmount: pctSchedule[pctSchedule.length - 1]?.amount || 0,
      minAmount: Math.min(...pctSchedule.map((i) => i.amount)),
      maxAmount: Math.max(...pctSchedule.map((i) => i.amount)),
      total: target,
      endDate: pctSchedule[pctSchedule.length - 1]?.date,
      requiredPercentToHitDeadline,
      schedule: pctSchedule,
    },
    {
      id: 'inverse',
      name: 'Ahorro inverso',
      tagline: 'Lo más pesado primero',
      description: 'Aportas los montos más altos al inicio cuando tienes mayor impulso y cierras con cuotas suaves.',
      quincenasCount: inverseSchedule.length,
      firstAmount: inverseSchedule[0]?.amount || 0,
      lastAmount: inverseSchedule[inverseSchedule.length - 1]?.amount || 0,
      minAmount: Math.min(...inverseSchedule.map((i) => i.amount)),
      maxAmount: Math.max(...inverseSchedule.map((i) => i.amount)),
      total: target,
      endDate: inverseSchedule[inverseSchedule.length - 1]?.date,
      schedule: inverseSchedule,
    },
  ];
}
