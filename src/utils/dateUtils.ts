/**
 * Utilitários de data sincronizados com o Horário de Brasília (America/Sao_Paulo - UTC-3)
 * Todas as operações de calendário usam UTC-noon (12:00Z) para serem imunes ao fuso local do navegador/servidor.
 */

export function normalizeDateStr(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const compactMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }
  const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (brMatch) {
    const year = brMatch[3].length === 2 ? `20${brMatch[3]}` : brMatch[3];
    return `${year}-${brMatch[2].padStart(2, '0')}-${brMatch[1].padStart(2, '0')}`;
  }
  return trimmed;
}

export function getBrasiliaTodayStr(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date()); // Formato YYYY-MM-DD
  } catch {
    // Fallback manual para UTC-3 caso Intl falhe
    const brDate = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const y = brDate.getUTCFullYear();
    const m = String(brDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(brDate.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

export function formatUtcToBrasiliaDateTime(
  utcTime?: string | number | Date | null
): { date: string; time: string; timestampMs: number } | null {
  if (!utcTime) return null;
  const ts =
    utcTime instanceof Date
      ? utcTime.getTime()
      : typeof utcTime === 'number'
      ? utcTime
      : Date.parse(String(utcTime));
  if (!Number.isFinite(ts)) return null;

  const dt = new Date(ts);
  try {
    const date = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);

    let time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);

    if (time.startsWith('24:')) {
      time = `00:${time.slice(3)}`;
    }
    return { date, time, timestampMs: ts };
  } catch {
    const brDate = new Date(ts - 3 * 60 * 60 * 1000);
    const y = brDate.getUTCFullYear();
    const m = String(brDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(brDate.getUTCDate()).padStart(2, '0');
    const hh = String(brDate.getUTCHours()).padStart(2, '0');
    const mm = String(brDate.getUTCMinutes()).padStart(2, '0');
    return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, timestampMs: ts };
  }
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const norm = normalizeDateStr(dateStr) || getBrasiliaTodayStr();
  const [y, m, d] = norm.split('-').map(Number);
  if (!y || !m || !d) return getBrasiliaTodayStr();
  const date = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const nextY = date.getUTCFullYear();
  const nextM = String(date.getUTCMonth() + 1).padStart(2, '0');
  const nextD = String(date.getUTCDate()).padStart(2, '0');
  return `${nextY}-${nextM}-${nextD}`;
}

export function formatBrasiliaDateLabel(targetDateStr: string, referenceTodayStr = getBrasiliaTodayStr()): string {
  const normTarget = normalizeDateStr(targetDateStr) || referenceTodayStr;
  const yesterdayStr = addDaysToDateStr(referenceTodayStr, -1);
  const tomorrowStr = addDaysToDateStr(referenceTodayStr, 1);

  if (normTarget === referenceTodayStr) return 'Hoje';
  if (normTarget === tomorrowStr) return 'Amanhã';
  if (normTarget === yesterdayStr) return 'Ontem';

  const [y, m, d] = normTarget.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const dayName = dayNames[date.getUTCDay()] || 'Dia';
  const dayNum = String(d).padStart(2, '0');
  const monthNum = String(m).padStart(2, '0');
  return `${dayName} ${dayNum}/${monthNum}`;
}

export function formatBrasiliaDateHeader(targetDateStr: string, referenceTodayStr = getBrasiliaTodayStr()): string {
  const normTarget = normalizeDateStr(targetDateStr) || referenceTodayStr;
  const [y, m, d] = normTarget.split('-').map(Number);
  const months = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const monthName = months[m - 1] || 'dez.';
  const dayPad = String(d).padStart(2, '0');

  const yesterdayStr = addDaysToDateStr(referenceTodayStr, -1);
  const tomorrowStr = addDaysToDateStr(referenceTodayStr, 1);

  if (normTarget === referenceTodayStr) {
    return `Hoje (${dayPad} de ${monthName})`;
  }
  if (normTarget === tomorrowStr) {
    return `Amanhã (${dayPad} de ${monthName})`;
  }
  if (normTarget === yesterdayStr) {
    return `Ontem (${dayPad} de ${monthName})`;
  }

  return `${dayPad} de ${monthName} de ${y}`;
}

export function formatBrasiliaRowDate(targetDateStr: string): string {
  const normTarget = normalizeDateStr(targetDateStr);
  if (!normTarget) return '';
  const parts = normTarget.split('-');
  if (parts.length === 3) {
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const mIdx = parseInt(parts[1], 10) - 1;
    return `${parseInt(parts[2], 10)} ${months[mIdx] || ''}`.trim();
  }
  return targetDateStr;
}

export function parseSortableDateMs(dateStr?: string): number {
  const norm = normalizeDateStr(dateStr);
  if (!norm) return 0;
  const ms = Date.parse(`${norm}T12:00:00Z`);
  return Number.isFinite(ms) ? ms : 0;
}
