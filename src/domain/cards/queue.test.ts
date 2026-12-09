import { describe, expect, it } from 'vitest';
import {
  buildReviewQueue,
  countActiveCards,
  countIntroducedByDeck,
  countIntroducedToday,
  dueCutoff,
  isCardDue,
  isCardNew,
  newCardsRoom,
  postponedDue,
  queueCounts,
  queueCountsByDeck,
} from './queue.ts';
import type { DeckLimit, QueueCard, QueueInput, QueueLog } from './queue.ts';
import { CARD_NEW, CARD_RELEARNING, CARD_REVIEW } from '../types.ts';
import { DAY_MS, shiftDay, startOfDay } from '../time.ts';

const NOW = new Date(2026, 11, 8, 14, 30).getTime();
const TODAY = startOfDay(NOW);
const DECK = 'baralho-1';

function card(id: string, patch: Partial<QueueCard> = {}): QueueCard {
  return {
    id,
    deckId: DECK,
    due: NOW,
    state: CARD_REVIEW,
    createdAt: NOW - DAY_MS,
    deletedAt: null,
    suspendedAt: null,
    ...patch,
  };
}

/** A entrada da fila com um baralho so, que e o caso da maioria dos testes. */
function input(
  cards: readonly QueueCard[],
  patch: { newPerDay?: number; introduced?: number; decks?: DeckLimit[] } = {},
): QueueInput<QueueCard> {
  return {
    cards,
    now: NOW,
    decks: patch.decks ?? [{ id: DECK, newPerDay: patch.newPerDay ?? 20 }],
    introducedByDeck: new Map([[DECK, patch.introduced ?? 0]]),
  };
}

describe('dueCutoff', () => {
  it('e a meia-noite que fecha o dia', () => {
    expect(dueCutoff(NOW)).toBe(shiftDay(TODAY, 1));
  });
});

describe('isCardDue', () => {
  it('vale para o cartao vencido, inclusive mais tarde no mesmo dia', () => {
    expect(isCardDue(card('a', { due: NOW - DAY_MS }), NOW)).toBe(true);
    expect(isCardDue(card('a', { due: NOW }), NOW)).toBe(true);
    // Marcado para hoje as 23h: aparece na sessao da manha.
    expect(isCardDue(card('a', { due: TODAY + 23 * 60 * 60 * 1000 }), NOW)).toBe(true);
  });

  it('nao vale para amanha, para excluido nem para cartao novo', () => {
    expect(isCardDue(card('a', { due: shiftDay(TODAY, 1) }), NOW)).toBe(false);
    expect(isCardDue(card('a', { deletedAt: NOW }), NOW)).toBe(false);
    expect(isCardDue(card('a', { state: CARD_NEW }), NOW)).toBe(false);
  });

  it('conta o cartao em reaprendizado', () => {
    expect(isCardDue(card('a', { state: CARD_RELEARNING }), NOW)).toBe(true);
  });
});

describe('isCardNew', () => {
  it('e novo o que nunca foi respondido e nao foi excluido', () => {
    expect(isCardNew(card('a', { state: CARD_NEW }), NOW)).toBe(true);
    expect(isCardNew(card('a', { state: CARD_NEW, deletedAt: NOW }), NOW)).toBe(false);
    expect(isCardNew(card('a'), NOW)).toBe(false);
  });
});

describe('countIntroducedToday', () => {
  function log(patch: Partial<QueueLog> = {}): QueueLog {
    return { cardId: 'a', reviewedAt: NOW, state: CARD_NEW, ...patch };
  }

  it('conta cartoes novos respondidos hoje, uma vez cada', () => {
    expect(
      countIntroducedToday([log({ cardId: 'a' }), log({ cardId: 'a' }), log({ cardId: 'b' })], NOW),
    ).toBe(2);
  });

  it('nao conta resposta de cartao que ja tinha sido estudado', () => {
    expect(countIntroducedToday([log({ state: CARD_REVIEW })], NOW)).toBe(0);
  });

  it('nao conta ontem nem amanha', () => {
    expect(countIntroducedToday([log({ reviewedAt: TODAY - 1 })], NOW)).toBe(0);
    expect(countIntroducedToday([log({ reviewedAt: shiftDay(TODAY, 1) })], NOW)).toBe(0);
    expect(countIntroducedToday([log({ reviewedAt: TODAY })], NOW)).toBe(1);
  });
});

describe('countIntroducedByDeck', () => {
  function log(cardId: string, patch: Partial<QueueLog> = {}): QueueLog {
    return { cardId, reviewedAt: NOW, state: CARD_NEW, ...patch };
  }

  it('separa a conta de hoje por baralho', () => {
    const cards = [
      card('a', { deckId: 'ingles' }),
      card('b', { deckId: 'ingles' }),
      card('c', { deckId: 'cs50' }),
    ];
    const counts = countIntroducedByDeck([log('a'), log('b'), log('c')], cards, NOW);

    expect(counts.get('ingles')).toBe(2);
    expect(counts.get('cs50')).toBe(1);
  });

  it('conta o cartao que foi excluido depois de entrar hoje', () => {
    // Ele gastou a vaga do dia de todo jeito.
    const cards = [card('a', { deckId: 'ingles', deletedAt: NOW })];

    expect(countIntroducedByDeck([log('a')], cards, NOW).get('ingles')).toBe(1);
  });

  it('ignora resposta de um cartao que nao esta na lista', () => {
    expect(countIntroducedByDeck([log('fantasma')], [], NOW).size).toBe(0);
  });

  it('nao conta ontem', () => {
    const cards = [card('a', { deckId: 'ingles' })];

    expect(countIntroducedByDeck([log('a', { reviewedAt: TODAY - 1 })], cards, NOW).size).toBe(0);
  });
});

describe('newCardsRoom', () => {
  it('nunca fica negativo', () => {
    expect(newCardsRoom(20, 0)).toBe(20);
    expect(newCardsRoom(20, 8)).toBe(12);
    expect(newCardsRoom(20, 30)).toBe(0);
    expect(newCardsRoom(0, 0)).toBe(0);
  });
});

describe('buildReviewQueue', () => {
  const cards = [
    card('novo-2', { state: CARD_NEW, createdAt: NOW - 2 * DAY_MS, due: NOW }),
    card('vencido-hoje', { due: NOW }),
    card('novo-1', { state: CARD_NEW, createdAt: NOW - 3 * DAY_MS, due: NOW }),
    card('vencido-antigo', { due: NOW - 5 * DAY_MS }),
    card('amanha', { due: shiftDay(TODAY, 1) }),
    card('excluido', { deletedAt: NOW }),
  ];

  it('poe os vencidos primeiro, do mais atrasado ao menos', () => {
    const queue = buildReviewQueue(input(cards));

    expect(queue.map((item) => item.id)).toEqual([
      'vencido-antigo',
      'vencido-hoje',
      'novo-1',
      'novo-2',
    ]);
  });

  it('corta os novos no limite do dia, sem mexer nos vencidos', () => {
    const queue = buildReviewQueue(input(cards, { newPerDay: 1 }));

    expect(queue.map((item) => item.id)).toEqual(['vencido-antigo', 'vencido-hoje', 'novo-1']);
  });

  it('nao traz cartao novo quando o limite do dia ja foi usado', () => {
    const queue = buildReviewQueue(input(cards, { introduced: 20 }));

    expect(queue.map((item) => item.id)).toEqual(['vencido-antigo', 'vencido-hoje']);
  });

  it('com limite zero, so revisa o que esta vencido', () => {
    expect(buildReviewQueue(input(cards, { newPerDay: 0 }))).toHaveLength(2);
  });

  it('nao devolve fila nenhuma quando nada vence', () => {
    const queue = buildReviewQueue(input([card('amanha', { due: shiftDay(TODAY, 1) })]));

    expect(queue).toEqual([]);
  });
});

describe('a fila escolhe baralhos', () => {
  const cards = [
    card('ingles-vencido', { deckId: 'ingles' }),
    card('ingles-novo', { deckId: 'ingles', state: CARD_NEW }),
    card('cs50-vencido', { deckId: 'cs50' }),
    card('cs50-novo', { deckId: 'cs50', state: CARD_NEW }),
  ];

  const both: DeckLimit[] = [
    { id: 'ingles', newPerDay: 20 },
    { id: 'cs50', newPerDay: 20 },
  ];

  it('revisar um baralho so nao traz cartao do outro', () => {
    const queue = buildReviewQueue({
      cards,
      now: NOW,
      decks: [{ id: 'ingles', newPerDay: 20 }],
      introducedByDeck: new Map(),
    });

    expect(queue.map((item) => item.id).sort()).toEqual(['ingles-novo', 'ingles-vencido']);
  });

  it('revisar tudo traz os dois', () => {
    const queue = buildReviewQueue({
      cards,
      now: NOW,
      decks: both,
      introducedByDeck: new Map(),
    });

    expect(queue).toHaveLength(4);
  });

  it('cada baralho gasta o seu limite de novos', () => {
    // O limite de um nao tira a vaga do outro: em "Revisar tudo" eles somam.
    const queue = buildReviewQueue({
      cards,
      now: NOW,
      decks: [
        { id: 'ingles', newPerDay: 0 },
        { id: 'cs50', newPerDay: 1 },
      ],
      introducedByDeck: new Map(),
    });

    expect(queue.map((item) => item.id).sort()).toEqual([
      'cs50-novo',
      'cs50-vencido',
      'ingles-vencido',
    ]);
  });

  it('o que ja entrou hoje num baralho nao afeta o outro', () => {
    const queue = buildReviewQueue({
      cards,
      now: NOW,
      decks: both,
      introducedByDeck: new Map([['ingles', 20]]),
    });

    expect(queue.map((item) => item.id)).toContain('cs50-novo');
    expect(queue.map((item) => item.id)).not.toContain('ingles-novo');
  });

  it('cartao de um baralho que nao existe mais nao entra na fila', () => {
    const queue = buildReviewQueue({
      cards: [card('orfao', { deckId: 'excluido' })],
      now: NOW,
      decks: both,
      introducedByDeck: new Map(),
    });

    expect(queue).toEqual([]);
  });
});

describe('queueCounts', () => {
  const cards = [
    card('a', { due: NOW - DAY_MS }),
    card('b', { due: NOW }),
    card('c', { state: CARD_NEW }),
    card('d', { state: CARD_NEW }),
    card('e', { state: CARD_NEW }),
    card('f', { due: shiftDay(TODAY, 3) }),
  ];

  it('bate com o tamanho da fila', () => {
    const value = input(cards, { newPerDay: 2 });

    expect(queueCounts(value)).toEqual({ due: 2, fresh: 2, total: 4, held: 1 });
    expect(buildReviewQueue(value)).toHaveLength(4);
  });

  it('mostra quantos novos ficaram para outro dia', () => {
    expect(queueCounts(input(cards, { newPerDay: 0 }))).toEqual({
      due: 2,
      fresh: 0,
      total: 2,
      held: 3,
    });
  });

  it('e a soma dos baralhos', () => {
    const value: QueueInput<QueueCard> = {
      cards: [
        card('a', { deckId: 'ingles' }),
        card('b', { deckId: 'cs50' }),
        card('c', { deckId: 'cs50', state: CARD_NEW }),
      ],
      now: NOW,
      decks: [
        { id: 'ingles', newPerDay: 20 },
        { id: 'cs50', newPerDay: 20 },
      ],
      introducedByDeck: new Map(),
    };

    expect(queueCounts(value)).toEqual({ due: 2, fresh: 1, total: 3, held: 0 });
  });
});

describe('queueCountsByDeck', () => {
  it('da a conta de cada baralho, e do vazio tambem', () => {
    const counts = queueCountsByDeck({
      cards: [
        card('a', { deckId: 'ingles' }),
        card('b', { deckId: 'ingles', state: CARD_NEW }),
        card('c', { deckId: 'ingles', state: CARD_NEW }),
      ],
      now: NOW,
      decks: [
        { id: 'ingles', newPerDay: 1 },
        { id: 'vazio', newPerDay: 20 },
      ],
      introducedByDeck: new Map(),
    });

    expect(counts.get('ingles')).toEqual({ due: 1, fresh: 1, total: 2, held: 1 });
    expect(counts.get('vazio')).toEqual({ due: 0, fresh: 0, total: 0, held: 0 });
  });
});

describe('countActiveCards', () => {
  it('nao conta os excluidos', () => {
    expect(countActiveCards([{ deletedAt: null }, { deletedAt: NOW }, { deletedAt: null }])).toBe(
      2,
    );
  });
});

describe('cartao suspenso', () => {
  it('nao entra na fila, nem vencido nem novo', () => {
    const queue = buildReviewQueue(
      input([
        card('vencido', { suspendedAt: NOW }),
        card('novo', { state: CARD_NEW, suspendedAt: NOW }),
        card('ativo'),
      ]),
    );

    expect(queue.map((c) => c.id)).toEqual(['ativo']);
  });

  it('tambem some da conta de hoje', () => {
    const counts = queueCounts(
      input([card('a', { suspendedAt: NOW }), card('b', { state: CARD_NEW, suspendedAt: NOW })]),
    );

    expect(counts).toEqual({ due: 0, fresh: 0, total: 0, held: 0 });
  });

  it('continua existindo na lista de cartoes', () => {
    // Suspender nao e excluir: o cartao segue contando na tela do baralho.
    expect(countActiveCards([{ deletedAt: null }])).toBe(1);
  });

  it('reativado, volta a vencer', () => {
    expect(isCardDue(card('a', { suspendedAt: null }), NOW)).toBe(true);
  });
});

describe('postponedDue', () => {
  it('adiar joga o vencimento para a meia-noite que comeca amanha', () => {
    expect(postponedDue(NOW)).toBe(startOfDay(NOW) + DAY_MS);
  });

  it('adiar um cartao novo tira ele da fila de hoje', () => {
    // O cartao novo tambem olha para o vencimento: sem isso, "adiar" nao
    // faria nada com o que ainda nao foi estudado.
    const adiado = card('a', { state: CARD_NEW, due: postponedDue(NOW) });

    expect(isCardNew(adiado, NOW)).toBe(false);
    expect(isCardNew(adiado, NOW + DAY_MS)).toBe(true);
  });

  it('o cartao adiado some da fila de hoje', () => {
    const adiado = card('a', { due: postponedDue(NOW) });

    expect(isCardDue(adiado, NOW)).toBe(false);
    expect(isCardDue(adiado, NOW + DAY_MS)).toBe(true);
  });
});
