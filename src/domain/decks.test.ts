import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DECK_NAME,
  asDeckLanguage,
  deckNameKey,
  deckStateCounts,
  decksOfSubject,
  findDeckByName,
  planDeckSeeding,
  suggestDeckColor,
  validateDeckName,
} from './decks.ts';
import type { SeedSubject } from './decks.ts';
import { CARD_LEARNING, CARD_NEW, CARD_RELEARNING, CARD_REVIEW, SUBJECT_COLORS } from './types.ts';
import type { CardState, Deck } from './types.ts';

const NOW = new Date(2026, 11, 9, 10, 0).getTime();

function deck(id: string, patch: Partial<Deck> = {}): Deck {
  return {
    id,
    name: id,
    color: SUBJECT_COLORS[0],
    icon: '',
    subjectId: null,
    newPerDay: 20,
    order: 0,
    language: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...patch,
  };
}

function subject(id: string, patch: Partial<SeedSubject> = {}): SeedSubject {
  return { id, name: id.toUpperCase(), color: SUBJECT_COLORS[0], order: 0, ...patch };
}

describe('deckNameKey', () => {
  it('ignora maiusculas e espacos sobrando', () => {
    expect(deckNameKey('  Inglês   basico ')).toBe('inglês basico');
  });

  it('nao ignora acento: acento e letra diferente', () => {
    expect(deckNameKey('Inglês')).not.toBe(deckNameKey('Ingles'));
  });
});

describe('findDeckByName', () => {
  it('acha ignorando maiusculas', () => {
    const decks = [deck('a', { name: 'Inglês' })];
    expect(findDeckByName(decks, 'inglês')?.id).toBe('a');
  });

  it('nao acha baralho excluido', () => {
    const decks = [deck('a', { name: 'Inglês', deletedAt: NOW })];
    expect(findDeckByName(decks, 'Inglês')).toBeUndefined();
  });
});

describe('validateDeckName', () => {
  it('recusa nome vazio', () => {
    expect(validateDeckName('   ', [])).toBe('Escreva um nome.');
  });

  it('recusa nome repetido', () => {
    const decks = [deck('a', { name: 'Inglês' })];
    expect(validateDeckName('inglês', decks)).toBe('Já existe um baralho com esse nome.');
  });

  it('deixa o baralho manter o proprio nome ao ser renomeado', () => {
    const decks = [deck('a', { name: 'Inglês' })];
    expect(validateDeckName('Inglês', decks, 'a')).toBeNull();
  });

  it('aceita nome novo', () => {
    expect(validateDeckName('CS50', [deck('a', { name: 'Inglês' })])).toBeNull();
  });
});

describe('suggestDeckColor', () => {
  it('escolhe a primeira cor livre', () => {
    const decks = [deck('a', { color: SUBJECT_COLORS[0] })];
    expect(suggestDeckColor(decks)).toBe(SUBJECT_COLORS[1]);
  });

  it('da a volta na paleta quando todas estao em uso', () => {
    const decks = SUBJECT_COLORS.map((color, index) => deck(`d${index}`, { color }));
    expect(SUBJECT_COLORS).toContain(suggestDeckColor(decks));
  });

  it('nao conta a cor de um baralho excluido', () => {
    const decks = [deck('a', { color: SUBJECT_COLORS[0], deletedAt: NOW })];
    expect(suggestDeckColor(decks)).toBe(SUBJECT_COLORS[0]);
  });
});

describe('asDeckLanguage', () => {
  it('aceita um idioma da lista', () => {
    expect(asDeckLanguage('en-US')).toBe('en-US');
  });

  it('recusa qualquer outra coisa', () => {
    expect(asDeckLanguage('klingon')).toBeNull();
    expect(asDeckLanguage(7)).toBeNull();
    expect(asDeckLanguage(null)).toBeNull();
  });
});

describe('deckStateCounts', () => {
  function card(state: CardState, patch: { deletedAt?: number; suspendedAt?: number } = {}) {
    return {
      state,
      deletedAt: patch.deletedAt ?? null,
      suspendedAt: patch.suspendedAt ?? null,
    };
  }

  it('separa novos, aprendendo e revisao', () => {
    const counts = deckStateCounts([
      card(CARD_NEW),
      card(CARD_NEW),
      card(CARD_LEARNING),
      card(CARD_RELEARNING),
      card(CARD_REVIEW),
    ]);

    expect(counts).toEqual({ fresh: 2, learning: 2, review: 1, suspended: 0, total: 5 });
  });

  it('o suspenso conta so como suspenso, mas entra no total', () => {
    const counts = deckStateCounts([card(CARD_REVIEW, { suspendedAt: NOW })]);

    expect(counts).toEqual({ fresh: 0, learning: 0, review: 0, suspended: 1, total: 1 });
  });

  it('ignora cartao excluido', () => {
    expect(deckStateCounts([card(CARD_NEW, { deletedAt: NOW })]).total).toBe(0);
  });
});

describe('planDeckSeeding', () => {
  it('cria um baralho por materia que tem cartoes, na ordem da materia', () => {
    const subjects = [
      subject('s2', { name: 'Cálculo', order: 1 }),
      subject('s1', { name: 'CS50', order: 0 }),
    ];
    const plans = planDeckSeeding(subjects, [{ subjectId: 's1' }, { subjectId: 's2' }]);

    expect(plans.map((plan) => plan.name)).toEqual(['CS50', 'Cálculo']);
    expect(plans.map((plan) => plan.order)).toEqual([0, 1]);
    expect(plans[0]?.subjectId).toBe('s1');
    expect(plans[0]?.takes).toEqual(['s1']);
  });

  it('nao cria baralho para materia sem cartao', () => {
    const subjects = [subject('s1'), subject('s2', { order: 1 })];
    const plans = planDeckSeeding(subjects, [{ subjectId: 's1' }]);

    expect(plans).toHaveLength(1);
    expect(plans[0]?.subjectId).toBe('s1');
  });

  it('cria o "Geral" para os cartoes sem materia, por ultimo', () => {
    const plans = planDeckSeeding([subject('s1')], [{ subjectId: 's1' }, { subjectId: null }]);

    expect(plans).toHaveLength(2);
    expect(plans[1]?.name).toBe(DEFAULT_DECK_NAME);
    expect(plans[1]?.subjectId).toBeNull();
    expect(plans[1]?.takes).toEqual([null]);
  });

  it('manda para o "Geral" o cartao cuja materia nao existe mais', () => {
    const plans = planDeckSeeding([], [{ subjectId: 'sumiu' }]);

    expect(plans).toHaveLength(1);
    expect(plans[0]?.name).toBe(DEFAULT_DECK_NAME);
    expect(plans[0]?.takes).toEqual(['sumiu']);
  });

  it('o "Geral" junta os cartoes soltos e os orfaos num baralho so', () => {
    const plans = planDeckSeeding([], [{ subjectId: null }, { subjectId: 'sumiu' }]);

    expect(plans).toHaveLength(1);
    expect(plans[0]?.takes).toEqual([null, 'sumiu']);
  });

  it('a materia excluida que ainda tem cartoes ganha o baralho dela', () => {
    const plans = planDeckSeeding([subject('s1', { name: 'Antiga' })], [{ subjectId: 's1' }]);

    expect(plans[0]?.name).toBe('Antiga');
  });

  it('o "Geral" nao repete a cor de um baralho de materia', () => {
    const subjects = [subject('s1', { color: SUBJECT_COLORS[0] })];
    const plans = planDeckSeeding(subjects, [{ subjectId: 's1' }, { subjectId: null }]);

    expect(plans[1]?.color).not.toBe(plans[0]?.color);
  });

  it('nao cria nada quando nao ha cartao nenhum', () => {
    expect(planDeckSeeding([subject('s1')], [])).toEqual([]);
  });
});

describe('decksOfSubject', () => {
  it('traz so os baralhos ativos daquela materia, na ordem', () => {
    const decks = [
      deck('b', { subjectId: 's1', order: 1 }),
      deck('a', { subjectId: 's1', order: 0 }),
      deck('c', { subjectId: 's2' }),
      deck('d', { subjectId: 's1', deletedAt: NOW }),
    ];

    expect(decksOfSubject(decks, 's1').map((item) => item.id)).toEqual(['a', 'b']);
  });
});
