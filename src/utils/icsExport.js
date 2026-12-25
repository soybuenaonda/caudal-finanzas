// Exportador de recordatorios a formato iCalendar (.ics) compatible con Google Calendar / Apple Calendar
// + Utilidades de Web Notifications API

import { formatCurrency, getNextMonthlyDayDate, parseISODate, toISODate } from './format';

function escapeIcsText(text = '') {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsDate(isoDate) {
  const clean = String(isoDate).slice(0, 10).replace(/-/g, '');
  return clean;
}

function nextDayIcs(isoDate) {
  const d = parseISODate(isoDate);
  d.setDate(d.getDate() + 1);
  return toIcsDate(toISODate(d));
}

function nowStampUtc() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

/**
 * Recopila eventos recordatorios desde Cashea, Tarjetas de Crédito y Metas Quincenales
 */
export function buildReminderEvents({ casheaPurchases = [], creditCards = [], goals = [] }) {
  const events = [];

  // 1. Cuotas Cashea pendientes
  casheaPurchases.forEach((purchase) => {
    (purchase.installments || []).forEach((inst) => {
      if (inst.status === 'paid') return;
      events.push({
        uid: `cashea-${purchase.id}-${inst.number}@caudal.local`,
        date: inst.dueDate,
        title: `Cuota Cashea #${inst.number}: ${purchase.title} (${formatCurrency(inst.amount, 'USD')})`,
        description: `Pago de cuota ${inst.number} de ${purchase.installments.length} por ${purchase.title}. Monto: ${formatCurrency(inst.amount, 'USD')}.`,
        kind: 'cashea',
      });
    });
  });

  // 2. Fechas límite de pago de tarjetas de crédito
  creditCards.forEach((card) => {
    const nextDue = getNextMonthlyDayDate(card.paymentDueDay || 25);
    events.push({
      uid: `card-${card.id}-${nextDue}@caudal.local`,
      date: nextDue,
      title: `Pago Tarjeta ${card.name} (${formatCurrency(card.consumed, card.currency || 'USD')})`,
      description: `Fecha límite de pago de ${card.name}. Saldo consumido actual: ${formatCurrency(card.consumed, card.currency || 'USD')}. Fecha de corte: día ${card.cutoffDay}.`,
      kind: 'credit_card',
    });
  });

  // 3. Aportes quincenales de metas con recordatorio activo
  goals.forEach((goal) => {
    if (!goal.biweeklyReminder) return;
    (goal.schedule || [])
      .filter((item) => !item.completed)
      .slice(0, 12)
      .forEach((item) => {
        events.push({
          uid: `goal-${goal.id}-${item.date}@caudal.local`,
          date: item.date,
          title: `Aporte quincenal: ${goal.name} (${formatCurrency(item.amount, 'USD')})`,
          description: `Recordatorio de quincena #${item.quincenaNumber} para tu meta "${goal.name}". Monto sugerido: ${formatCurrency(item.amount, 'USD')}.`,
          kind: 'goal',
        });
      });
  });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export function generateIcsContent(events = []) {
  const stamp = nowStampUtc();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Caudal Finanzas VE//Recordatorios 1.0//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Caudal · Pagos y Ahorros',
  ];

  events.forEach((ev) => {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(ev.date)}`,
      `DTEND;VALUE=DATE:${nextDayIcs(ev.date)}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `DESCRIPTION:${escapeIcsText(ev.description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-PT12H',
      `DESCRIPTION:${escapeIcsText(ev.title)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(events, filename = 'caudal-recordatorios.ics') {
  const content = generateIcsContent(events);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function triggerBrowserNotification(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
    });
    return true;
  } catch {
    return false;
  }
}
