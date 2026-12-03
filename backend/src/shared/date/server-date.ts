const MILLISECONDS_PER_DAY = 86_400_000;
const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Converte uma string de data pura `YYYY-MM-DD` para timestamp UTC (00:00:00.000Z),
 * validando rigorosamente a existência real da data no calendário gregoriano
 * (incluindo anos bissextos) sem qualquer deslocamento de fuso horário local.
 */
export function parsePureDateToUtcMs(dateStr: string): number {
  if (!ISO_DATE_ONLY_REGEX.test(dateStr)) {
    throw new Error(`Formato de data inválido: "${dateStr}". Esperado YYYY-MM-DD.`);
  }

  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const utcMs = Date.UTC(year, month - 1, day);
  const parsed = new Date(utcMs);

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`Data de calendário inexistente: "${dateStr}".`);
  }

  return utcMs;
}

/**
 * Formata um timestamp UTC (meia-noite UTC) para string pura `YYYY-MM-DD`.
 */
export function formatUtcMsToPureDate(utcMs: number): string {
  const date = new Date(utcMs);
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converte um `Date` para string de data pura `YYYY-MM-DD`, descartando o componente
 * de horário em UTC (evita deslocamento de fuso — RN01, RN10, RN16).
 */
export function toPureDate(date: Date): string {
  return formatUtcMsToPureDate(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * Calcula a diferença inteira em dias de calendário entre duas datas puras `YYYY-MM-DD`:
 * `targetDate - referenceDate`.
 */
export function diffPureDays(targetDate: string, referenceDate: string): number {
  const targetMs = parsePureDateToUtcMs(targetDate);
  const referenceMs = parsePureDateToUtcMs(referenceDate);
  return Math.round((targetMs - referenceMs) / MILLISECONDS_PER_DAY);
}

/**
 * Soma um número inteiro de dias a uma data pura `YYYY-MM-DD` usando aritmética UTC pura.
 */
export function addPureDays(baseDate: string, daysToAdd: number): string {
  const baseMs = parsePureDateToUtcMs(baseDate);
  return formatUtcMsToPureDate(baseMs + daysToAdd * MILLISECONDS_PER_DAY);
}

/**
 * Obtém a data de referência oficial do servidor no formato estrito `YYYY-MM-DD` (RN16),
 * sem depender do relógio ou fuso horário enviados pelo navegador/cliente.
 */
export function obterDataReferenciaServidor(now: Date = new Date()): string {
  return formatUtcMsToPureDate(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
