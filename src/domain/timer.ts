/**
 * Regras do cronometro. Funcoes puras: nada de React, de banco ou de relogio
 * proprio - o instante atual sempre chega por parametro.
 *
 * REGRA CRITICA: o tempo nunca e contado somando "tiques" de um `setInterval`.
 * No iOS o JavaScript congela quando o app sai da frente, e os tiques somem.
 * O tempo e sempre calculado a partir de instantes gravados:
 *
 *     total = soma dos trechos fechados + (rodando ? agora - inicio atual : 0)
 */
import type { ActiveTimer, Segment, StudySession } from './types.ts';
import { ACTIVE_TIMER_ID } from './types.ts';
import { HOUR_MS } from './time.ts';

/** Acima disso, ao voltar ao app, o cronometro e tratado como esquecido. */
export const STALE_AFTER_MS = 4 * HOUR_MS;

/** Duracao de um trecho. Trecho invertido ou vazio vale zero. */
export function segmentDuration(segment: Segment): number {
  return Math.max(0, segment.end - segment.start);
}

export function segmentsDuration(segments: readonly Segment[]): number {
  return segments.reduce((total, segment) => total + segmentDuration(segment), 0);
}

/** Tira trechos vazios ou invertidos e deixa tudo em ordem de comeco. */
export function normalizeSegments(segments: readonly Segment[]): Segment[] {
  return segments
    .filter((segment) => segment.end > segment.start)
    .sort((a, b) => a.start - b.start);
}

/** Tempo total do cronometro neste instante. */
export function timerElapsed(timer: ActiveTimer, now: number): number {
  const closed = segmentsDuration(timer.segments);
  if (timer.status !== 'running' || timer.currentStart === null) return closed;

  // Se o relogio do aparelho andou para tras, o trecho atual vale zero.
  return closed + Math.max(0, now - timer.currentStart);
}

/** Instante em que a sessao comecou, ou null se o cronometro esta zerado. */
export function timerStartedAt(timer: ActiveTimer): number | null {
  const first = normalizeSegments(timer.segments)[0];
  if (first) return first.start;
  return timer.currentStart;
}

export function createTimer(subjectId: string | null, at: number): ActiveTimer {
  return {
    id: ACTIVE_TIMER_ID,
    subjectId,
    segments: [],
    currentStart: at,
    status: 'running',
    updatedAt: at,
  };
}

/** Pausa: fecha o trecho atual. Ja pausado, nao muda nada. */
export function pauseTimer(timer: ActiveTimer, at: number): ActiveTimer {
  if (timer.status !== 'running' || timer.currentStart === null) return timer;

  const closed = { start: timer.currentStart, end: Math.max(timer.currentStart, at) };

  return {
    ...timer,
    segments: normalizeSegments([...timer.segments, closed]),
    currentStart: null,
    status: 'paused',
    updatedAt: at,
  };
}

/** Retoma: abre um trecho novo. Ja rodando, nao muda nada. */
export function resumeTimer(timer: ActiveTimer, at: number): ActiveTimer {
  if (timer.status === 'running') return timer;

  return { ...timer, currentStart: at, status: 'running', updatedAt: at };
}

/** Troca a materia da sessao em andamento, sem mexer no tempo. */
export function setTimerSubject(
  timer: ActiveTimer,
  subjectId: string | null,
  at: number,
): ActiveTimer {
  return { ...timer, subjectId, updatedAt: at };
}

/**
 * Trechos finais da sessao ao finalizar em `at`.
 * Se estava rodando, o trecho aberto e fechado nesse instante.
 */
export function closeTimer(timer: ActiveTimer, at: number): Segment[] {
  if (timer.status !== 'running' || timer.currentStart === null) {
    return normalizeSegments(timer.segments);
  }

  return normalizeSegments([
    ...timer.segments,
    { start: timer.currentStart, end: Math.max(timer.currentStart, at) },
  ]);
}

/**
 * Cronometro esquecido: ficou rodando por mais de 4 h sem ninguem mexer.
 * Acontece quando o app e fechado com a sessao aberta.
 */
export function isStaleTimer(timer: ActiveTimer, now: number): boolean {
  if (timer.status !== 'running' || timer.currentStart === null) return false;
  return now - timer.currentStart > STALE_AFTER_MS;
}

/** Fim sugerido para um cronometro esquecido: 4 h depois do inicio do trecho. */
export function suggestedEnd(timer: ActiveTimer, now: number): number {
  if (timer.currentStart === null) return now;
  return Math.min(now, timer.currentStart + STALE_AFTER_MS);
}

// ---------------------------------------------------------------- sessoes

export function sessionDuration(session: Pick<StudySession, 'segments'>): number {
  return segmentsDuration(session.segments);
}

/** Comeco e fim de uma sessao, do primeiro ao ultimo trecho. */
export function sessionRange(session: Pick<StudySession, 'segments'>): Segment | null {
  const segments = normalizeSegments(session.segments);
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last) return null;

  return { start: first.start, end: last.end };
}

export const MIN_SESSION_MS = 1000;

/** Mensagem de erro de uma sessao escrita a mao, ou null se estiver boa. */
export function validateManualSession(input: {
  start: number;
  end: number;
  now: number;
}): string | null {
  if (!Number.isFinite(input.start) || !Number.isFinite(input.end)) {
    return 'Preencha o início e o fim.';
  }
  if (input.end <= input.start) return 'O fim precisa vir depois do início.';
  if (input.end - input.start < MIN_SESSION_MS) return 'A sessão ficou curta demais.';
  if (input.start > input.now) return 'O início não pode estar no futuro.';
  if (input.end > input.now) return 'O fim não pode estar no futuro.';
  return null;
}
