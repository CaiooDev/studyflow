import { describe, expect, it } from 'vitest';
import type { ActiveTimer, Segment } from './types.ts';
import { ACTIVE_TIMER_ID } from './types.ts';
import { HOUR_MS, MINUTE_MS, SECOND_MS } from './time.ts';
import {
  closeTimer,
  continueAsStopwatch,
  countdownEndsAt,
  countdownRatio,
  createTimer,
  isCountdown,
  isCountdownFinished,
  isStaleTimer,
  normalizeSegments,
  pauseTimer,
  resumeTimer,
  segmentsDuration,
  sessionRange,
  setTimerSubject,
  STALE_AFTER_MS,
  suggestedEnd,
  timerDisplayMs,
  timerElapsed,
  timerRemaining,
  timerStartedAt,
  validateManualSession,
} from './timer.ts';

/** 10:00 de um dia qualquer, para as contas ficarem legiveis. */
const T0 = new Date('2026-03-10T10:00:00Z').getTime();

function timer(partial: Partial<ActiveTimer> = {}): ActiveTimer {
  return {
    id: ACTIVE_TIMER_ID,
    subjectId: null,
    segments: [],
    currentStart: null,
    status: 'paused',
    mode: 'stopwatch',
    targetMs: null,
    updatedAt: T0,
    ...partial,
  };
}

describe('segmentsDuration', () => {
  it('soma os trechos', () => {
    const segments: Segment[] = [
      { start: T0, end: T0 + 10 * MINUTE_MS },
      { start: T0 + 20 * MINUTE_MS, end: T0 + 25 * MINUTE_MS },
    ];
    expect(segmentsDuration(segments)).toBe(15 * MINUTE_MS);
  });

  it('ignora trecho invertido', () => {
    expect(segmentsDuration([{ start: T0 + 5000, end: T0 }])).toBe(0);
  });

  it('lista vazia vale zero', () => {
    expect(segmentsDuration([])).toBe(0);
  });
});

describe('normalizeSegments', () => {
  it('tira trechos vazios e ordena pelo comeco', () => {
    const result = normalizeSegments([
      { start: T0 + 10 * MINUTE_MS, end: T0 + 12 * MINUTE_MS },
      { start: T0, end: T0 },
      { start: T0, end: T0 + 5 * MINUTE_MS },
    ]);

    expect(result).toEqual([
      { start: T0, end: T0 + 5 * MINUTE_MS },
      { start: T0 + 10 * MINUTE_MS, end: T0 + 12 * MINUTE_MS },
    ]);
  });
});

describe('timerElapsed', () => {
  it('rodando: soma os trechos fechados com o trecho aberto', () => {
    const running = timer({
      segments: [{ start: T0, end: T0 + 10 * MINUTE_MS }],
      currentStart: T0 + 15 * MINUTE_MS,
      status: 'running',
    });

    expect(timerElapsed(running, T0 + 20 * MINUTE_MS)).toBe(15 * MINUTE_MS);
  });

  it('pausado: so os trechos fechados, mesmo com o tempo passando', () => {
    const paused = timer({ segments: [{ start: T0, end: T0 + 7 * MINUTE_MS }] });

    expect(timerElapsed(paused, T0 + 3 * HOUR_MS)).toBe(7 * MINUTE_MS);
  });

  it('tela bloqueada por 10 minutos devolve o tempo cheio ao voltar', () => {
    // Nada e gravado enquanto a tela esta apagada: o tempo sai da conta com o
    // instante atual, entao os 10 minutos aparecem inteiros.
    const running = timer({ currentStart: T0, status: 'running' });

    expect(timerElapsed(running, T0 + 10 * MINUTE_MS)).toBe(10 * MINUTE_MS);
  });

  it('relogio do aparelho andando para tras nao vira tempo negativo', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(timerElapsed(running, T0 - 5 * MINUTE_MS)).toBe(0);
  });

  it('cronometro zerado vale zero', () => {
    expect(timerElapsed(timer(), T0 + HOUR_MS)).toBe(0);
  });
});

describe('createTimer, pauseTimer e resumeTimer', () => {
  it('comeca rodando, sem trechos fechados', () => {
    const started = createTimer('mat-1', T0);

    expect(started.status).toBe('running');
    expect(started.currentStart).toBe(T0);
    expect(started.segments).toEqual([]);
    expect(started.subjectId).toBe('mat-1');
  });

  it('pausar fecha o trecho atual', () => {
    const paused = pauseTimer(createTimer(null, T0), T0 + 5 * MINUTE_MS);

    expect(paused.status).toBe('paused');
    expect(paused.currentStart).toBeNull();
    expect(paused.segments).toEqual([{ start: T0, end: T0 + 5 * MINUTE_MS }]);
  });

  it('pausar duas vezes nao muda nada', () => {
    const paused = pauseTimer(createTimer(null, T0), T0 + 5 * MINUTE_MS);

    expect(pauseTimer(paused, T0 + 9 * MINUTE_MS)).toBe(paused);
  });

  it('retomar abre um trecho novo e nao mexe no que ja passou', () => {
    const paused = pauseTimer(createTimer(null, T0), T0 + 5 * MINUTE_MS);
    const resumed = resumeTimer(paused, T0 + 30 * MINUTE_MS);

    expect(resumed.status).toBe('running');
    expect(resumed.currentStart).toBe(T0 + 30 * MINUTE_MS);
    expect(timerElapsed(resumed, T0 + 32 * MINUTE_MS)).toBe(7 * MINUTE_MS);
  });

  it('retomar um cronometro que ja roda nao muda nada', () => {
    const running = createTimer(null, T0);

    expect(resumeTimer(running, T0 + MINUTE_MS)).toBe(running);
  });

  it('a pausa nao conta tempo', () => {
    let state = createTimer(null, T0);
    state = pauseTimer(state, T0 + 10 * MINUTE_MS);
    state = resumeTimer(state, T0 + 50 * MINUTE_MS);
    state = pauseTimer(state, T0 + 55 * MINUTE_MS);

    // 10 min + 5 min de estudo; os 40 min de pausa ficam de fora.
    expect(timerElapsed(state, T0 + 2 * HOUR_MS)).toBe(15 * MINUTE_MS);
  });
});

describe('"ainda estou estudando" (pausar e retomar no mesmo instante)', () => {
  it('reinicia a contagem das 4 h sem perder nenhum minuto', () => {
    const esquecido = timer({ currentStart: T0, status: 'running' });
    const volta = T0 + 9 * HOUR_MS;

    expect(isStaleTimer(esquecido, volta)).toBe(true);
    const antes = timerElapsed(esquecido, volta);

    const retomado = resumeTimer(pauseTimer(esquecido, volta), volta);

    expect(timerElapsed(retomado, volta)).toBe(antes);
    expect(isStaleTimer(retomado, volta)).toBe(false);
    expect(isStaleTimer(retomado, volta + STALE_AFTER_MS + MINUTE_MS)).toBe(true);
  });
});

describe('setTimerSubject', () => {
  it('troca a materia sem mexer no tempo', () => {
    const running = createTimer(null, T0);
    const withSubject = setTimerSubject(running, 'mat-2', T0 + MINUTE_MS);

    expect(withSubject.subjectId).toBe('mat-2');
    expect(timerElapsed(withSubject, T0 + 2 * MINUTE_MS)).toBe(2 * MINUTE_MS);
  });
});

describe('closeTimer', () => {
  it('rodando: fecha o trecho aberto no instante informado', () => {
    const segments = closeTimer(createTimer(null, T0), T0 + 25 * MINUTE_MS);

    expect(segments).toEqual([{ start: T0, end: T0 + 25 * MINUTE_MS }]);
  });

  it('pausado: entrega os trechos como estao', () => {
    const paused = pauseTimer(createTimer(null, T0), T0 + 25 * MINUTE_MS);

    expect(closeTimer(paused, T0 + 3 * HOUR_MS)).toEqual([{ start: T0, end: T0 + 25 * MINUTE_MS }]);
  });

  it('finalizar sem tempo nenhum nao gera trecho', () => {
    expect(closeTimer(createTimer(null, T0), T0)).toEqual([]);
  });
});

describe('timerStartedAt', () => {
  it('usa o comeco do primeiro trecho', () => {
    const state = pauseTimer(createTimer(null, T0), T0 + 5 * MINUTE_MS);

    expect(timerStartedAt(resumeTimer(state, T0 + HOUR_MS))).toBe(T0);
  });

  it('sem trechos, usa o trecho aberto', () => {
    expect(timerStartedAt(createTimer(null, T0))).toBe(T0);
  });

  it('cronometro zerado nao tem inicio', () => {
    expect(timerStartedAt(timer())).toBeNull();
  });
});

describe('isStaleTimer e suggestedEnd', () => {
  it('menos de 4 h rodando nao e esquecido', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(isStaleTimer(running, T0 + 3 * HOUR_MS)).toBe(false);
  });

  it('mais de 4 h rodando e esquecido', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(isStaleTimer(running, T0 + STALE_AFTER_MS + MINUTE_MS)).toBe(true);
  });

  it('pausado nunca e esquecido', () => {
    const paused = timer({ segments: [{ start: T0, end: T0 + 10 * MINUTE_MS }] });

    expect(isStaleTimer(paused, T0 + 20 * HOUR_MS)).toBe(false);
  });

  it('sugere fechar 4 h depois do inicio do trecho', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(suggestedEnd(running, T0 + 9 * HOUR_MS)).toBe(T0 + STALE_AFTER_MS);
  });

  it('nunca sugere um fim no futuro', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(suggestedEnd(running, T0 + 30 * MINUTE_MS)).toBe(T0 + 30 * MINUTE_MS);
  });
});

describe('sessionRange', () => {
  it('vai do comeco do primeiro ao fim do ultimo trecho', () => {
    const range = sessionRange({
      segments: [
        { start: T0 + 30 * MINUTE_MS, end: T0 + 40 * MINUTE_MS },
        { start: T0, end: T0 + 10 * MINUTE_MS },
      ],
    });

    expect(range).toEqual({ start: T0, end: T0 + 40 * MINUTE_MS });
  });

  it('sessao sem trechos nao tem intervalo', () => {
    expect(sessionRange({ segments: [] })).toBeNull();
  });
});

describe('validateManualSession', () => {
  const now = T0 + 5 * HOUR_MS;

  it('aceita uma sessao normal', () => {
    expect(validateManualSession({ start: T0, end: T0 + HOUR_MS, now })).toBeNull();
  });

  it('recusa fim antes do inicio', () => {
    expect(validateManualSession({ start: T0 + HOUR_MS, end: T0, now })).toContain('depois');
  });

  it('recusa sessao no futuro', () => {
    expect(validateManualSession({ start: now + HOUR_MS, end: now + 2 * HOUR_MS, now })).toContain(
      'futuro',
    );
  });

  it('recusa fim no futuro', () => {
    expect(validateManualSession({ start: T0, end: now + MINUTE_MS, now })).toContain('futuro');
  });

  it('recusa sessao de menos de um segundo', () => {
    expect(validateManualSession({ start: T0, end: T0 + 500, now })).toContain('curta');
  });

  it('recusa campo vazio', () => {
    expect(validateManualSession({ start: Number.NaN, end: T0, now })).toContain('Preencha');
  });

  it('aceita exatamente um segundo', () => {
    expect(validateManualSession({ start: T0, end: T0 + SECOND_MS, now })).toBeNull();
  });
});

// ------------------------------------------------------------ temporizador

/** Temporizador de 25 min rodando desde T0. */
function countdown(partial: Partial<ActiveTimer> = {}): ActiveTimer {
  return timer({
    mode: 'countdown',
    targetMs: 25 * MINUTE_MS,
    currentStart: T0,
    status: 'running',
    ...partial,
  });
}

describe('isCountdown', () => {
  it('o cronometro comum nao e temporizador', () => {
    expect(isCountdown(timer())).toBe(false);
  });

  it('modo regressivo sem alvo nao conta', () => {
    expect(isCountdown(timer({ mode: 'countdown', targetMs: null }))).toBe(false);
  });

  it('modo regressivo com alvo conta', () => {
    expect(isCountdown(countdown())).toBe(true);
  });
});

describe('timerRemaining', () => {
  it('conta para tras a partir do alvo', () => {
    expect(timerRemaining(countdown(), T0 + 10 * MINUTE_MS)).toBe(15 * MINUTE_MS);
  });

  it('para no zero quando o alvo passa', () => {
    expect(timerRemaining(countdown(), T0 + 2 * HOUR_MS)).toBe(0);
  });

  it('pausado, o que falta congela', () => {
    const paused = pauseTimer(countdown(), T0 + 5 * MINUTE_MS);

    expect(timerRemaining(paused, T0 + 3 * HOUR_MS)).toBe(20 * MINUTE_MS);
  });

  it('soma os trechos ja fechados', () => {
    const resumed = resumeTimer(pauseTimer(countdown(), T0 + 5 * MINUTE_MS), T0 + HOUR_MS);

    expect(timerRemaining(resumed, T0 + HOUR_MS + 5 * MINUTE_MS)).toBe(15 * MINUTE_MS);
  });

  it('no cronometro comum nao ha o que faltar', () => {
    expect(timerRemaining(timer({ currentStart: T0, status: 'running' }), T0 + MINUTE_MS)).toBe(0);
  });

  it('relogio do aparelho para tras nao cria tempo', () => {
    expect(timerRemaining(countdown(), T0 - HOUR_MS)).toBe(25 * MINUTE_MS);
  });
});

describe('isCountdownFinished', () => {
  it('ainda rodando, nao terminou', () => {
    expect(isCountdownFinished(countdown(), T0 + 24 * MINUTE_MS)).toBe(false);
  });

  it('no instante exato do alvo, terminou', () => {
    expect(isCountdownFinished(countdown(), T0 + 25 * MINUTE_MS)).toBe(true);
  });

  it('o cronometro comum nunca termina sozinho', () => {
    expect(
      isCountdownFinished(timer({ currentStart: T0, status: 'running' }), T0 + 9 * HOUR_MS),
    ).toBe(false);
  });
});

describe('countdownEndsAt', () => {
  it('rodando, e o inicio mais o que falta', () => {
    expect(countdownEndsAt(countdown())).toBe(T0 + 25 * MINUTE_MS);
  });

  it('depois de uma pausa, desconta o que ja passou', () => {
    const resumed = resumeTimer(pauseTimer(countdown(), T0 + 10 * MINUTE_MS), T0 + HOUR_MS);

    expect(countdownEndsAt(resumed)).toBe(T0 + HOUR_MS + 15 * MINUTE_MS);
  });

  it('pausado nao tem fim marcado', () => {
    expect(countdownEndsAt(pauseTimer(countdown(), T0 + MINUTE_MS))).toBeNull();
  });

  it('o cronometro comum nao tem fim', () => {
    expect(countdownEndsAt(timer({ currentStart: T0, status: 'running' }))).toBeNull();
  });
});

describe('countdownRatio', () => {
  it('comeca em zero', () => {
    expect(countdownRatio(countdown(), T0)).toBe(0);
  });

  it('na metade do alvo vale meio', () => {
    expect(countdownRatio(countdown(), T0 + 12.5 * MINUTE_MS)).toBeCloseTo(0.5);
  });

  it('nao passa de um, mesmo muito depois', () => {
    expect(countdownRatio(countdown(), T0 + 5 * HOUR_MS)).toBe(1);
  });

  it('o cronometro comum nao tem anel', () => {
    expect(countdownRatio(timer({ currentStart: T0, status: 'running' }), T0 + HOUR_MS)).toBe(0);
  });
});

describe('timerDisplayMs', () => {
  it('cronometro mostra o tempo decorrido', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(timerDisplayMs(running, T0 + 3 * MINUTE_MS)).toBe(3 * MINUTE_MS);
  });

  it('temporizador mostra o que falta', () => {
    expect(timerDisplayMs(countdown(), T0 + 3 * MINUTE_MS)).toBe(22 * MINUTE_MS);
  });
});

describe('closeTimer no temporizador', () => {
  it('nao grava alem do alvo, mesmo voltando horas depois', () => {
    const segments = closeTimer(countdown(), T0 + 3 * HOUR_MS);

    expect(segmentsDuration(segments)).toBe(25 * MINUTE_MS);
    expect(segments[0]?.end).toBe(T0 + 25 * MINUTE_MS);
  });

  it('finalizar antes do alvo grava so o que passou', () => {
    expect(segmentsDuration(closeTimer(countdown(), T0 + 10 * MINUTE_MS))).toBe(10 * MINUTE_MS);
  });

  it('o cronometro comum nao tem teto', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(segmentsDuration(closeTimer(running, T0 + 3 * HOUR_MS))).toBe(3 * HOUR_MS);
  });
});

describe('continueAsStopwatch', () => {
  it('vira cronometro sem alvo', () => {
    const next = continueAsStopwatch(countdown(), T0 + 2 * HOUR_MS);

    expect(next.mode).toBe('stopwatch');
    expect(next.targetMs).toBeNull();
  });

  it('guarda o tempo ate o alvo e nao a espera', () => {
    const next = continueAsStopwatch(countdown(), T0 + 2 * HOUR_MS);

    expect(segmentsDuration(next.segments)).toBe(25 * MINUTE_MS);
    expect(next.currentStart).toBe(T0 + 2 * HOUR_MS);
    expect(timerElapsed(next, T0 + 2 * HOUR_MS + MINUTE_MS)).toBe(26 * MINUTE_MS);
  });

  it('pausado continua pausado', () => {
    const paused = pauseTimer(countdown(), T0 + 5 * MINUTE_MS);
    const next = continueAsStopwatch(paused, T0 + HOUR_MS);

    expect(next.status).toBe('paused');
    expect(next.currentStart).toBeNull();
    expect(timerElapsed(next, T0 + 2 * HOUR_MS)).toBe(5 * MINUTE_MS);
  });

  it('nao mexe num cronometro comum', () => {
    const running = timer({ currentStart: T0, status: 'running' });

    expect(continueAsStopwatch(running, T0 + HOUR_MS)).toBe(running);
  });
});

describe('createTimer com modo', () => {
  it('sem opcoes, e cronometro comum', () => {
    const created = createTimer(null, T0);

    expect(created.mode).toBe('stopwatch');
    expect(created.targetMs).toBeNull();
  });

  it('guarda o alvo do temporizador', () => {
    const created = createTimer(null, T0, { mode: 'countdown', targetMs: 25 * MINUTE_MS });

    expect(created.mode).toBe('countdown');
    expect(created.targetMs).toBe(25 * MINUTE_MS);
  });

  it('cronometro comum ignora o alvo', () => {
    const created = createTimer(null, T0, { mode: 'stopwatch', targetMs: 25 * MINUTE_MS });

    expect(created.targetMs).toBeNull();
  });
});
