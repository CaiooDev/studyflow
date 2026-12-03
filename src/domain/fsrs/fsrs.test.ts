import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RETENTION,
  FACTOR,
  FSRS_WEIGHTS,
  initialDifficulty,
  initialMemory,
  initialStability,
  intervalForRetention,
  MAX_DIFFICULTY,
  MIN_DIFFICULTY,
  MIN_INTERVAL_DAYS,
  nextDifficulty,
  nextInterval,
  nextStabilityOnLapse,
  nextStabilityOnRecall,
  planReviews,
  RATING_AGAIN,
  RATING_EASY,
  RATING_GOOD,
  RATING_HARD,
  RETENTION_OPTIONS,
  retrievability,
  review,
} from './fsrs.ts';
import { daysBetween, startOfDay } from '../time.ts';

const HOJE = new Date(2026, 2, 10, 15, 0).getTime();

describe('constantes', () => {
  it('amarra o FACTOR a definicao de estabilidade (19/81)', () => {
    expect(FACTOR).toBeCloseTo(19 / 81, 10);
  });

  it('oferece as quatro retencoes, com 90% entre elas', () => {
    expect(RETENTION_OPTIONS).toEqual([0.8, 0.85, 0.9, 0.95]);
    expect(RETENTION_OPTIONS).toContain(DEFAULT_RETENTION);
  });
});

describe('initialStability', () => {
  it('usa o peso da nota dada', () => {
    expect(initialStability(RATING_AGAIN)).toBeCloseTo(FSRS_WEIGHTS[0], 10);
    expect(initialStability(RATING_GOOD)).toBeCloseTo(FSRS_WEIGHTS[2], 10);
    expect(initialStability(RATING_EASY)).toBeCloseTo(FSRS_WEIGHTS[3], 10);
  });

  it('cresce conforme a nota melhora', () => {
    const stabilities = [RATING_AGAIN, RATING_HARD, RATING_GOOD, RATING_EASY].map((rating) =>
      initialStability(rating),
    );

    expect(stabilities).toEqual([...stabilities].sort((a, b) => a - b));
  });

  it('aceita pesos de fora e nunca devolve zero', () => {
    const zeros = new Array(19).fill(0) as number[];
    expect(initialStability(RATING_GOOD, zeros)).toBeGreaterThan(0);
  });
});

describe('initialDifficulty', () => {
  it('diminui conforme a nota melhora', () => {
    const difficulties = [RATING_AGAIN, RATING_HARD, RATING_GOOD, RATING_EASY].map((rating) =>
      initialDifficulty(rating),
    );

    expect(difficulties).toEqual([...difficulties].sort((a, b) => b - a));
  });

  it('fica entre 1 e 10', () => {
    for (const rating of [RATING_AGAIN, RATING_HARD, RATING_GOOD, RATING_EASY]) {
      const value = initialDifficulty(rating);
      expect(value).toBeGreaterThanOrEqual(MIN_DIFFICULTY);
      expect(value).toBeLessThanOrEqual(MAX_DIFFICULTY);
    }
  });

  it('prende no limite mesmo com pesos exagerados', () => {
    const huge = FSRS_WEIGHTS.map((w, index) => (index === 4 ? 99 : w));
    expect(initialDifficulty(RATING_GOOD, huge)).toBe(MAX_DIFFICULTY);
  });
});

describe('retrievability', () => {
  it('vale 1 no dia da revisao', () => {
    expect(retrievability(0, 10)).toBeCloseTo(1, 10);
  });

  it('vale 0,9 quando o tempo passado iguala a estabilidade', () => {
    expect(retrievability(10, 10)).toBeCloseTo(0.9, 10);
    expect(retrievability(3.173, 3.173)).toBeCloseTo(0.9, 10);
  });

  it('cai com o tempo e sobe com a estabilidade', () => {
    expect(retrievability(20, 10)).toBeLessThan(retrievability(10, 10));
    expect(retrievability(10, 30)).toBeGreaterThan(retrievability(10, 10));
  });
});

describe('intervalForRetention', () => {
  it('e o contrario da curva: no intervalo calculado a lembranca e a alvo', () => {
    for (const retention of RETENTION_OPTIONS) {
      const days = intervalForRetention(40, retention);
      expect(retrievability(days, 40)).toBeCloseTo(retention, 10);
    }
  });

  it('cresce junto com a estabilidade, na mesma proporcao', () => {
    const base = intervalForRetention(10, 0.9);
    expect(intervalForRetention(20, 0.9)).toBeCloseTo(base * 2, 10);
  });

  it('encurta quando se pede mais retencao', () => {
    const intervals = RETENTION_OPTIONS.map((retention) => intervalForRetention(30, retention));
    expect(intervals).toEqual([...intervals].sort((a, b) => b - a));
  });

  it('com 90% o intervalo e a propria estabilidade', () => {
    expect(intervalForRetention(12, 0.9)).toBeCloseTo(12, 8);
  });
});

describe('nextInterval', () => {
  it('arredonda para dias inteiros', () => {
    expect(nextInterval(3.173, 0.9)).toBe(3);
    expect(nextInterval(10.7, 0.9)).toBe(11);
  });

  it('nunca marca para hoje', () => {
    expect(nextInterval(0.2, 0.95)).toBe(MIN_INTERVAL_DAYS);
    expect(nextInterval(0, 0.95)).toBe(MIN_INTERVAL_DAYS);
  });
});

describe('nextDifficulty', () => {
  it('sobe ao errar e desce no fácil', () => {
    expect(nextDifficulty(5, RATING_AGAIN)).toBeGreaterThan(5);
    expect(nextDifficulty(5, RATING_HARD)).toBeGreaterThan(5);
    expect(nextDifficulty(5, RATING_EASY)).toBeLessThan(5);
  });

  it('quase nao muda com a nota "bom"', () => {
    expect(nextDifficulty(5, RATING_GOOD)).toBeCloseTo(5, 1);
  });

  it('fica presa entre 1 e 10', () => {
    expect(nextDifficulty(10, RATING_AGAIN)).toBeLessThanOrEqual(MAX_DIFFICULTY);
    expect(nextDifficulty(1, RATING_EASY)).toBeGreaterThanOrEqual(MIN_DIFFICULTY);
  });
});

describe('estabilidade depois da revisao', () => {
  const state = { stability: 10, difficulty: 5 };

  it('cresce quando a pessoa lembrou', () => {
    const recalled = retrievability(10, state.stability);
    expect(nextStabilityOnRecall(state, recalled, RATING_GOOD)).toBeGreaterThan(state.stability);
  });

  it('cresce mais com "fácil" e menos com "difícil"', () => {
    const recalled = retrievability(10, state.stability);
    const hard = nextStabilityOnRecall(state, recalled, RATING_HARD);
    const good = nextStabilityOnRecall(state, recalled, RATING_GOOD);
    const easy = nextStabilityOnRecall(state, recalled, RATING_EASY);

    expect(hard).toBeLessThan(good);
    expect(easy).toBeGreaterThan(good);
  });

  it('cresce mais quando se espera mais (lembranca mais baixa)', () => {
    const cedo = nextStabilityOnRecall(state, 0.95, RATING_GOOD);
    const tarde = nextStabilityOnRecall(state, 0.7, RATING_GOOD);

    expect(tarde).toBeGreaterThan(cedo);
  });

  it('nunca sobe depois de errar', () => {
    const lapsed = nextStabilityOnLapse(state, retrievability(10, state.stability));

    expect(lapsed).toBeLessThanOrEqual(state.stability);
    expect(lapsed).toBeGreaterThan(0);
  });

  it('errar derruba a estabilidade; acertar levanta', () => {
    const errou = review(state, { rating: RATING_AGAIN, elapsedDays: 10 });
    const acertou = review(state, { rating: RATING_GOOD, elapsedDays: 10 });

    expect(errou.stability).toBeLessThan(state.stability);
    expect(acertou.stability).toBeGreaterThan(state.stability);
    expect(errou.difficulty).toBeGreaterThan(acertou.difficulty);
  });
});

describe('planReviews', () => {
  it('planeja a quantidade pedida, sempre para frente', () => {
    const plan = planReviews({ from: HOJE, count: 3 });

    expect(plan).toHaveLength(3);
    expect(plan.map((step) => step.index)).toEqual([1, 2, 3]);

    for (const step of plan) {
      expect(step.intervalDays).toBeGreaterThanOrEqual(MIN_INTERVAL_DAYS);
      expect(step.dueAt).toBeGreaterThan(HOJE);
      // Agendado para a meia-noite do dia, no fuso do aparelho.
      expect(step.dueAt).toBe(startOfDay(step.dueAt));
      expect(daysBetween(HOJE, step.dueAt)).toBe(step.afterDays);
    }
  });

  it('espaca cada vez mais, porque a estabilidade cresce', () => {
    const plan = planReviews({ from: HOJE, count: 4 });
    const intervals = plan.map((step) => step.intervalDays);

    expect(intervals).toEqual([...intervals].sort((a, b) => a - b));
    expect(new Set(intervals).size).toBeGreaterThan(1);
  });

  it('da os intervalos conhecidos do FSRS para 90% a partir de uma aula nova', () => {
    const plan = planReviews({ from: HOJE, count: 3, targetRetention: 0.9 });

    expect(plan.map((step) => step.intervalDays)).toEqual([3, 11, 35]);
    expect(plan.map((step) => step.afterDays)).toEqual([3, 14, 49]);
  });

  it('aproxima as revisoes quando se pede mais retencao', () => {
    const primeiros = RETENTION_OPTIONS.map(
      (targetRetention) =>
        planReviews({ from: HOJE, count: 1, targetRetention })[0]?.afterDays ?? 0,
    );

    expect(primeiros).toEqual([...primeiros].sort((a, b) => b - a));
    expect(primeiros.at(-1)).toBe(1);
  });

  it('parte de um estado que ja existia, em vez de comecar do zero', () => {
    const novo = planReviews({ from: HOJE, count: 1 });
    const antigo = planReviews({
      from: HOJE,
      count: 1,
      state: { stability: 40, difficulty: 5 },
    });

    expect(antigo[0]?.afterDays).toBeGreaterThan(novo[0]?.afterDays ?? 0);
  });

  it('nota pior encurta o plano', () => {
    const bom = planReviews({ from: HOJE, count: 1, rating: RATING_GOOD });
    const errou = planReviews({ from: HOJE, count: 1, rating: RATING_AGAIN });

    expect(errou[0]?.afterDays).toBeLessThan(bom[0]?.afterDays ?? 0);
  });

  it('guarda a memoria de cada passo e nao planeja nada com count zero', () => {
    const plan = planReviews({ from: HOJE, count: 2 });

    expect(plan[0]?.state).toEqual(initialMemory(RATING_GOOD));
    expect(plan[1]?.state.stability).toBeGreaterThan(plan[0]?.state.stability ?? 0);
    expect(planReviews({ from: HOJE, count: 0 })).toEqual([]);
  });
});
