import { describe, expect, it } from 'vitest';
import {
  describeDue,
  forecastCard,
  formatIntervalDays,
  fromFsrsCard,
  gradeCard,
  newCardState,
} from './scheduler.ts';
import { CARD_NEW, CARD_REVIEW } from '../types.ts';
import { DAY_MS } from '../time.ts';

/** Um instante fixo, para as contas serem sempre as mesmas. */
const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);

function days(from: number, to: number): number {
  return Math.round((to - from) / DAY_MS);
}

describe('newCardState', () => {
  it('nasce novo e vencendo na hora', () => {
    const state = newCardState(NOW);

    expect(state.state).toBe(CARD_NEW);
    expect(state.due).toBe(NOW);
    expect(state.reps).toBe(0);
    expect(state.lapses).toBe(0);
    expect(state.last_review).toBeNull();
  });
});

describe('gradeCard', () => {
  it('marca o cartao para o futuro em qualquer nota', () => {
    const state = newCardState(NOW);

    for (const rating of [1, 2, 3, 4] as const) {
      const { next } = gradeCard({ id: 'card-1', state, rating, now: NOW });

      expect(next.due).toBeGreaterThan(NOW);
      expect(next.reps).toBe(1);
      expect(next.last_review).toBe(NOW);
      expect(next.scheduled_days).toBeGreaterThanOrEqual(1);
    }
  });

  it('da intervalos crescentes de "errei" para "facil"', () => {
    const state = newCardState(NOW);
    const intervals = ([1, 2, 3, 4] as const).map(
      (rating) => gradeCard({ id: 'card-1', state, rating, now: NOW }).next.scheduled_days,
    );

    expect(intervals[0]).toBeLessThan(intervals[1] as number);
    expect(intervals[1]).toBeLessThan(intervals[2] as number);
    expect(intervals[2]).toBeLessThan(intervals[3] as number);
  });

  it('errar nao aumenta a estabilidade de um cartao ja estudado', () => {
    const first = gradeCard({ id: 'card-1', state: newCardState(NOW), rating: 3, now: NOW }).next;
    const later = first.due;

    const good = gradeCard({ id: 'card-1', state: first, rating: 3, now: later }).next;
    const again = gradeCard({ id: 'card-1', state: first, rating: 1, now: later }).next;

    expect(good.stability).toBeGreaterThan(first.stability);
    expect(again.stability).toBeLessThanOrEqual(first.stability);
    expect(again.lapses).toBe(1);
    expect(good.lapses).toBe(0);
  });

  it('guarda no historico o estado de ANTES da resposta', () => {
    const state = newCardState(NOW);
    const first = gradeCard({ id: 'card-1', state, rating: 3, now: NOW });

    // A primeira resposta pega o cartao novo, com estabilidade zerada.
    expect(first.entry.state).toBe(CARD_NEW);
    expect(first.entry.stability).toBe(0);
    expect(first.entry.rating).toBe(3);
    expect(first.entry.reviewedAt).toBe(NOW);

    const second = gradeCard({ id: 'card-1', state: first.next, rating: 3, now: first.next.due });

    expect(second.entry.state).toBe(CARD_REVIEW);
    expect(second.entry.stability).toBe(first.next.stability);
    // Dias de verdade entre uma resposta e a outra.
    expect(second.entry.elapsed_days).toBe(first.next.scheduled_days);
  });

  it('respeita a retencao alvo: pedir mais aproxima a revisao', () => {
    const state = newCardState(NOW);

    const folgado = gradeCard({
      id: 'card-1',
      state,
      rating: 3,
      now: NOW,
      targetRetention: 0.75,
    }).next;
    const exigente = gradeCard({
      id: 'card-1',
      state,
      rating: 3,
      now: NOW,
      targetRetention: 0.95,
    }).next;

    expect(exigente.due).toBeLessThan(folgado.due);
  });

  it('e deterministico: a mesma entrada da sempre a mesma data', () => {
    const state = newCardState(NOW);
    const a = gradeCard({ id: 'card-1', state, rating: 3, now: NOW }).next;
    const b = gradeCard({ id: 'card-1', state, rating: 3, now: NOW }).next;

    expect(a.due).toBe(b.due);
    expect(a.stability).toBe(b.stability);
  });

  it('espalha cartoes diferentes respondidos no mesmo instante', () => {
    /*
     * O embaralhamento (_fuzz_) do FSRS so atua em intervalos de alguns dias
     * para cima, entao o teste parte de um cartao com meses de estabilidade -
     * que e o caso que importa: 90 cartoes importados juntos nao podem vencer
     * todos no mesmo dia.
     */
    const base = {
      ...newCardState(NOW),
      state: CARD_REVIEW,
      stability: 60,
      difficulty: 5,
      reps: 3,
      scheduled_days: 60,
      last_review: NOW - 60 * DAY_MS,
      due: NOW,
    };

    const dues = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f'].map(
        (id) => gradeCard({ id, state: base, rating: 3, now: NOW }).next.due,
      ),
    );

    expect(dues.size).toBeGreaterThan(1);

    // E, ainda assim, repetir o mesmo cartao da o mesmo dia.
    const once = gradeCard({ id: 'a', state: base, rating: 3, now: NOW }).next.due;
    const twice = gradeCard({ id: 'a', state: base, rating: 3, now: NOW }).next.due;
    expect(once).toBe(twice);
  });
});

describe('forecastCard', () => {
  it('promete nos botoes a data que a resposta grava', () => {
    const state = newCardState(NOW);
    const forecast = forecastCard({ id: 'card-1', state, now: NOW });

    expect(forecast.map((item) => item.rating)).toEqual([1, 2, 3, 4]);

    for (const item of forecast) {
      const graded = gradeCard({ id: 'card-1', state, rating: item.rating, now: NOW });

      expect(item.dueAt).toBe(graded.next.due);
      expect(item.intervalDays).toBe(graded.next.scheduled_days);
      expect(days(NOW, item.dueAt)).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('fromFsrsCard', () => {
  it('traduz as datas para milissegundos', () => {
    const state = fromFsrsCard({
      due: new Date(NOW),
      stability: 2,
      difficulty: 5,
      elapsed_days: 1,
      scheduled_days: 3,
      learning_steps: 0,
      reps: 1,
      lapses: 0,
      state: CARD_REVIEW,
      last_review: new Date(NOW - DAY_MS),
    });

    expect(state.due).toBe(NOW);
    expect(state.last_review).toBe(NOW - DAY_MS);
  });
});

describe('formatIntervalDays', () => {
  it('escreve dias, meses e anos', () => {
    expect(formatIntervalDays(1)).toBe('1 dia');
    expect(formatIntervalDays(3)).toBe('3 dias');
    expect(formatIntervalDays(29)).toBe('29 dias');
    expect(formatIntervalDays(30)).toBe('1 mês');
    expect(formatIntervalDays(90)).toBe('3 meses');
    expect(formatIntervalDays(365)).toBe('1 ano');
    expect(formatIntervalDays(730)).toBe('2 anos');
  });

  it('nunca mostra menos de um dia', () => {
    expect(formatIntervalDays(0)).toBe('1 dia');
    expect(formatIntervalDays(0.4)).toBe('1 dia');
  });
});

describe('describeDue', () => {
  it('cartao nunca respondido e "Novo"', () => {
    expect(describeDue({ state: CARD_NEW, due: NOW }, NOW)).toBe('Novo');
  });

  it('vencido hoje ou antes e "Vencido"', () => {
    expect(describeDue({ state: CARD_REVIEW, due: NOW }, NOW)).toBe('Vencido');
    expect(describeDue({ state: CARD_REVIEW, due: NOW - 5 * DAY_MS }, NOW)).toBe('Vencido');
  });

  it('para frente, conta os dias', () => {
    expect(describeDue({ state: CARD_REVIEW, due: NOW + DAY_MS }, NOW)).toBe('Volta amanhã');
    expect(describeDue({ state: CARD_REVIEW, due: NOW + 12 * DAY_MS }, NOW)).toBe(
      'Volta em 12 dias',
    );
  });
});
