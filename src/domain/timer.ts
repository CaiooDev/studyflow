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
import type { ActiveTimer, Segment, StudySession, TimerMode } from './types.ts';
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

// ------------------------------------------------------------ temporizador

/** O cronometro esta no modo regressivo, com uma duracao escolhida. */
export function isCountdown(timer: ActiveTimer): boolean {
  return timer.mode === 'countdown' && timer.targetMs !== null;
}

/**
 * Instante em que o temporizador chega a zero, ou null se ainda nao da para
 * saber (cronometro comum, ou temporizador pausado - parado, o zero nunca
 * chega).
 */
export function countdownEndsAt(timer: ActiveTimer): number | null {
  if (!isCountdown(timer) || timer.targetMs === null) return null;
  if (timer.status !== 'running' || timer.currentStart === null) return null;

  const closed = segmentsDuration(timer.segments);

  return timer.currentStart + Math.max(0, timer.targetMs - closed);
}

/** Quanto falta para zerar. Zero quando estourou; zero fora do temporizador. */
export function timerRemaining(timer: ActiveTimer, now: number): number {
  if (!isCountdown(timer) || timer.targetMs === null) return 0;

  return Math.max(0, timer.targetMs - timerElapsed(timer, now));
}

/** O temporizador chegou ao fim. */
export function isCountdownFinished(timer: ActiveTimer, now: number): boolean {
  if (!isCountdown(timer)) return false;

  return timerRemaining(timer, now) === 0;
}

/** Quanto do temporizador ja passou, de 0 a 1. Serve para o anel da tela. */
export function countdownRatio(timer: ActiveTimer, now: number): number {
  if (!isCountdown(timer) || timer.targetMs === null || timer.targetMs <= 0) return 0;

  return Math.min(1, Math.max(0, timerElapsed(timer, now) / timer.targetMs));
}

/** O numero que vai no visor: para frente no cronometro, para tras no outro. */
export function timerDisplayMs(timer: ActiveTimer, now: number): number {
  return isCountdown(timer) ? timerRemaining(timer, now) : timerElapsed(timer, now);
}

/**
 * "Continuar estudando" depois que o temporizador zerou: dali em diante ele
 * vira cronometro comum.
 *
 * O trecho aberto e fechado **no alvo** e um novo comeca agora. O tempo entre
 * o alvo e este instante (o app fechado, a tela bloqueada) nao e contado: nao
 * foi estudo, foi espera.
 */
export function continueAsStopwatch(timer: ActiveTimer, at: number): ActiveTimer {
  if (timer.mode !== 'countdown') return timer;

  const running = timer.status === 'running';

  return {
    ...timer,
    segments: closeTimer(timer, at),
    currentStart: running ? at : null,
    mode: 'stopwatch',
    targetMs: null,
    updatedAt: at,
  };
}

// ----------------------------------------------------------------- acoes

export function createTimer(
  subjectId: string | null,
  at: number,
  options: { mode?: TimerMode; targetMs?: number | null } = {},
): ActiveTimer {
  const mode = options.mode ?? 'stopwatch';

  return {
    id: ACTIVE_TIMER_ID,
    subjectId,
    segments: [],
    currentStart: at,
    status: 'running',
    mode,
    // O alvo so faz sentido no temporizador: no cronometro nao existe fim.
    targetMs: mode === 'countdown' ? (options.targetMs ?? null) : null,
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
 *
 * Se estava rodando, o trecho aberto e fechado nesse instante - **nunca depois
 * do alvo do temporizador**. Um celular esquecido duas horas no bolso com um
 * temporizador de 25 min gravaria duas horas de estudo; aqui ele grava 25 min.
 * O limite mora nesta funcao, e nao na tela, para valer tambem no aviso de
 * sessao esquecida e em qualquer caminho que venha depois.
 */
export function closeTimer(timer: ActiveTimer, at: number): Segment[] {
  if (timer.status !== 'running' || timer.currentStart === null) {
    return normalizeSegments(timer.segments);
  }

  const asked = Math.max(timer.currentStart, at);
  const limit = countdownEndsAt(timer);
  const end = limit === null ? asked : Math.min(asked, limit);

  return normalizeSegments([...timer.segments, { start: timer.currentStart, end }]);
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
