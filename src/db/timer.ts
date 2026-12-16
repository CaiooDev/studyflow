/**
 * Repositorio do cronometro em andamento.
 *
 * Toda acao (iniciar, pausar, retomar, finalizar) grava no IndexedDB na hora.
 * E isso que faz o cronometro sobreviver a tela bloqueada, app fechado e ate
 * reinicio do aparelho: ao voltar, o estado e lido do banco e o tempo e
 * recalculado a partir dos instantes gravados.
 */
import { db } from './db.ts';
import { now } from './ids.ts';
import type { ActiveTimer, TimerMode } from '../domain/types.ts';
import { ACTIVE_TIMER_ID } from '../domain/types.ts';
import {
  closeTimer,
  continueAsStopwatch,
  createTimer,
  pauseTimer,
  resumeTimer,
  setTimerSubject,
} from '../domain/timer.ts';
import { createSession } from './sessions.ts';

export async function getActiveTimer(): Promise<ActiveTimer | undefined> {
  return db.activeTimer.get(ACTIVE_TIMER_ID);
}

/**
 * Comeca uma sessao. Se ja houver uma em andamento, ela e mantida.
 *
 * `mode` e `targetMs` so entram aqui, no comeco: trocar de modo no meio de uma
 * sessao deixaria sem resposta o que fazer com o tempo que ja passou.
 */
export async function startTimer(
  subjectId: string | null,
  options: { mode?: TimerMode; targetMs?: number | null } = {},
): Promise<void> {
  const at = now();

  await db.transaction('rw', db.activeTimer, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (current) return;

    await db.activeTimer.put(createTimer(subjectId, at, options));
  });
}

export async function pause(): Promise<void> {
  const at = now();

  await db.transaction('rw', db.activeTimer, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (!current) return;

    await db.activeTimer.put(pauseTimer(current, at));
  });
}

export async function resume(): Promise<void> {
  const at = now();

  await db.transaction('rw', db.activeTimer, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (!current) return;

    await db.activeTimer.put(resumeTimer(current, at));
  });
}

export async function chooseSubject(subjectId: string | null): Promise<void> {
  const at = now();

  await db.transaction('rw', db.activeTimer, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (!current) return;

    await db.activeTimer.put(setTimerSubject(current, subjectId, at));
  });
}

/**
 * Finaliza a sessao e guarda o historico, tudo de uma vez: ou as duas coisas
 * acontecem, ou nenhuma (transacao). `endAt` permite corrigir o fim de um
 * cronometro esquecido.
 *
 * Devolve o id da sessao criada, ou null se nao houve tempo para guardar.
 */
export async function finish(endAt?: number): Promise<string | null> {
  const at = endAt ?? now();
  let sessionId: string | null = null;

  await db.transaction('rw', db.activeTimer, db.sessions, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (!current) return;

    const segments = closeTimer(current, at);
    sessionId = await createSession({
      subjectId: current.subjectId,
      segments,
      source: 'timer',
    });

    await db.activeTimer.delete(ACTIVE_TIMER_ID);
  });

  return sessionId;
}

/** Joga a sessao fora sem guardar no historico. */
export async function discard(): Promise<void> {
  await db.activeTimer.delete(ACTIVE_TIMER_ID);
}

/**
 * "Continuar estudando" depois que o temporizador zerou: a sessao segue como
 * cronometro comum, sem perder o tempo ja marcado e sem contar a espera.
 */
export async function continueStudying(): Promise<void> {
  const at = now();

  await db.transaction('rw', db.activeTimer, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (!current) return;

    await db.activeTimer.put(continueAsStopwatch(current, at));
  });
}

/**
 * "Ainda estou estudando": fecha o trecho aberto e abre outro no mesmo
 * instante. O tempo total nao muda em nada, mas o relogio das 4 h recomeca,
 * entao o aviso de sessao esquecida so volta dali a 4 h.
 */
export async function keepGoing(): Promise<void> {
  const at = now();

  await db.transaction('rw', db.activeTimer, async () => {
    const current = await db.activeTimer.get(ACTIVE_TIMER_ID);
    if (!current) return;

    await db.activeTimer.put(resumeTimer(pauseTimer(current, at), at));
  });
}
