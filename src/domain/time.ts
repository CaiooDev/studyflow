/**
 * Funcoes puras de tempo, usadas pelo cronometro e pelas estatisticas.
 * Nada aqui conhece React nem o banco.
 */

export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * Relogio do cronometro: "MM:SS" ate uma hora, depois "H:MM:SS".
 * Valores negativos viram zero.
 */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / SECOND_MS));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Duracao em texto curto para listas e totais: "2h 05min", "45min", "0min".
 * Arredonda para baixo: 59 segundos ainda sao "0min".
 */
export function formatDuration(ms: number): string {
  const total = Math.max(0, ms);
  const hours = Math.floor(total / HOUR_MS);
  const minutes = Math.floor((total % HOUR_MS) / MINUTE_MS);

  return hours > 0 ? `${hours}h ${pad(minutes)}min` : `${minutes}min`;
}

export const DAY_MS = 24 * HOUR_MS;

/** Meia-noite do dia de `ts`, no fuso do aparelho. */
export function startOfDay(ts: number): number {
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Quantos dias de calendario separam dois instantes (b - a). */
export function daysBetween(a: number, b: number): number {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

/** Hora do dia: "14:05". */
export function formatTimeOfDay(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(ts);
}

/** Dia por extenso, curto: "10 de mar.". */
export function formatDate(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(ts);
}

/** Rotulo do dia para listas: "Hoje", "Ontem" ou a data. */
export function formatDayLabel(ts: number, now: number): string {
  const diff = daysBetween(ts, now);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return formatDate(ts);
}

/**
 * Dia relativo a hoje, em texto: "hoje", "amanhã", "em 6 dias", "há 2 dias".
 * Serve para a previa de agendamento e para a lista de tarefas do dia.
 */
export function formatRelativeDay(days: number): string {
  if (days === 0) return 'hoje';
  if (days === 1) return 'amanhã';
  if (days === -1) return 'ontem';
  if (days > 1) return `em ${days} dias`;

  return `há ${Math.abs(days)} dias`;
}

/** Valor para um <input type="date">: "2026-03-10", no fuso do aparelho. */
export function toDateInputValue(ts: number): string {
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Valor para um <input type="time">: "14:05", no fuso do aparelho. */
export function toTimeInputValue(ts: number): string {
  const date = new Date(ts);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Junta os valores de um <input type="date"> e de um <input type="time"> num
 * instante, no fuso do aparelho. Devolve null se algo estiver incompleto.
 */
export function fromDateTimeInput(dateValue: string, timeValue: string): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(timeValue);
  if (!dateMatch || !timeMatch) return null;

  const [, year, month, day] = dateMatch;
  const [, hour, minute] = timeMatch;

  const result = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    0,
    0,
  );

  return Number.isNaN(result.getTime()) ? null : result.getTime();
}

/**
 * Meia-noite do dia que fica `days` dias depois do dia de `ts` (ou antes, com
 * numero negativo). Anda de dia em dia pelo calendario, nao somando 24 h, para
 * nao tropecar em horario de verao.
 */
export function shiftDay(ts: number, days: number): number {
  const date = new Date(startOfDay(ts));
  date.setDate(date.getDate() + days);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/**
 * Meia-noite da segunda-feira da semana de `ts`.
 *
 * A semana comeca na segunda porque e assim que o calendario em fita aparece na
 * tela (Seg a Dom). O `getDay()` do JavaScript comeca no domingo (0), entao o
 * domingo precisa voltar seis dias, nao zero.
 */
export function startOfWeek(ts: number): number {
  const weekday = new Date(ts).getDay();
  const backDays = weekday === 0 ? 6 : weekday - 1;

  return shiftDay(ts, -backDays);
}

/** Os 7 dias (meia-noite de cada um) da semana de `ts`, de segunda a domingo. */
export function weekDays(ts: number): number[] {
  const monday = startOfWeek(ts);

  return Array.from({ length: 7 }, (_, index) => shiftDay(monday, index));
}

/** Mes e ano por extenso, minusculo: "marco de 2026". */
export function formatMonthYear(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(ts);
}

/** Dia da semana curto e minusculo, para rotulos de grafico: "seg", "ter". */
export function formatWeekdayShort(ts: number): string {
  const text = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(ts);
  return text.replace('.', '').toLowerCase();
}

/** Dia da semana por extenso: "terca-feira". */
export function formatWeekdayLong(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(ts);
}
