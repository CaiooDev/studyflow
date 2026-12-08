import { describe, expect, it } from 'vitest';
import {
  basicCardFields,
  buildChoices,
  checkChoiceCard,
  choiceBack,
  choiceId,
  choiceRatings,
  correctChoice,
  hashSeed,
  isChoiceCorrect,
  keepsChoiceOrder,
  MAX_CHOICE_LENGTH,
  presentChoices,
  shuffleWithSeed,
} from './choice.ts';

function input(patch: Partial<Parameters<typeof checkChoiceCard>[0]> = {}) {
  return {
    front: 'O que `malloc` devolve?',
    texts: ['Um ponteiro para o bloco', 'O tamanho em bytes', 'Sempre zero'],
    correctIndex: 0,
    explanation: '',
    ...patch,
  };
}

describe('buildChoices', () => {
  it('da uma letra para cada alternativa, na ordem escrita', () => {
    expect(buildChoices(['Um', 'Dois', 'Três'])).toEqual([
      { id: 'a', text: 'Um' },
      { id: 'b', text: 'Dois' },
      { id: 'c', text: 'Três' },
    ]);
  });

  it('descarta os campos vazios e junta os espacos', () => {
    expect(buildChoices(['  Um  ', '', '   ', 'Dois\n\ntres'])).toEqual([
      { id: 'a', text: 'Um' },
      { id: 'b', text: 'Dois tres' },
    ]);
  });

  it('a setima alternativa ainda ganha um id proprio', () => {
    expect(choiceId(6)).toBe('x6');
  });
});

describe('correctChoice', () => {
  const choices = buildChoices(['Um', 'Dois']);

  it('acha pela letra', () => {
    expect(correctChoice({ choices, correctChoiceId: 'b' })).toEqual({ id: 'b', text: 'Dois' });
  });

  it('sem correta marcada, nada', () => {
    expect(correctChoice({ choices, correctChoiceId: null })).toBeNull();
    expect(correctChoice({ choices, correctChoiceId: 'z' })).toBeNull();
  });

  it('o verso e o texto da correta', () => {
    expect(choiceBack(choices, 'a')).toBe('Um');
    expect(choiceBack(choices, null)).toBe('');
  });

  it('comparar a escolha com a correta', () => {
    expect(isChoiceCorrect({ correctChoiceId: 'b' }, 'b')).toBe(true);
    expect(isChoiceCorrect({ correctChoiceId: 'b' }, 'a')).toBe(false);
    expect(isChoiceCorrect({ correctChoiceId: 'b' }, null)).toBe(false);
    expect(isChoiceCorrect({ correctChoiceId: null }, null)).toBe(false);
  });
});

describe('embaralhar', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];

  it('a mesma semente da sempre a mesma ordem', () => {
    const first = shuffleWithSeed(items, 'cartao-1');
    const second = shuffleWithSeed(items, 'cartao-1');

    expect(second).toEqual(first);
  });

  it('sementes diferentes dao ordens diferentes', () => {
    const orders = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((seed) => shuffleWithSeed(items, seed).join('')),
    );

    // Nao e garantia matematica de todas diferentes, mas seis sementes caindo
    // na mesma ordem seria sinal de que o gerador parou de gerar.
    expect(orders.size).toBeGreaterThan(3);
  });

  it('nao perde nem inventa alternativa', () => {
    const shuffled = shuffleWithSeed(items, 'x');

    expect([...shuffled].sort()).toEqual([...items].sort());
  });

  it('nao altera a lista recebida', () => {
    const original = [...items];
    shuffleWithSeed(items, 'x');

    expect(items).toEqual(original);
  });

  it('a semente e um numero de 32 bits', () => {
    expect(hashSeed('a')).toBe(hashSeed('a'));
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
    expect(hashSeed('')).toBeGreaterThanOrEqual(0);
  });

  it('lista de um elemento e lista vazia nao quebram', () => {
    expect(shuffleWithSeed(['so eu'], 's')).toEqual(['so eu']);
    expect(shuffleWithSeed([], 's')).toEqual([]);
  });
});

describe('presentChoices', () => {
  const choices = buildChoices(['Um', 'Dois', 'Três', 'Quatro']);

  it('com a chave desligada, a ordem escrita e respeitada', () => {
    const shown = presentChoices({ choices, shuffleChoices: false }, 'qualquer');

    expect(shown.map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('com a chave ligada, a ordem muda mas e sempre a mesma', () => {
    const first = presentChoices({ choices, shuffleChoices: true }, 'cartao-7:3');
    const second = presentChoices({ choices, shuffleChoices: true }, 'cartao-7:3');

    expect(first).toEqual(second);
    expect(first).toHaveLength(4);
  });
});

describe('keepsChoiceOrder', () => {
  it('reconhece a alternativa que fala das outras', () => {
    expect(keepsChoiceOrder(['Um', 'Dois', 'Todas as anteriores'])).toBe(true);
    expect(keepsChoiceOrder(['Um', 'Nenhuma das anteriores'])).toBe(true);
    expect(keepsChoiceOrder(['Um', 'As duas alternativas acima'])).toBe(true);
  });

  it('deixa embaralhar o resto', () => {
    expect(keepsChoiceOrder(['Um ponteiro', 'Um inteiro'])).toBe(false);
  });
});

describe('checkChoiceCard', () => {
  it('aceita um cartao completo e devolve o verso pronto', () => {
    const check = checkChoiceCard(input());

    expect(check).toMatchObject({
      status: 'ok',
      front: 'O que `malloc` devolve?',
      back: 'Um ponteiro para o bloco',
      correctChoiceId: 'a',
    });
  });

  it('a letra da correta acompanha o remanejo dos campos vazios', () => {
    // A pessoa apagou a primeira alternativa e marcou a terceira: o que sobra
    // sao duas alternativas, e a correta e a segunda delas.
    const check = checkChoiceCard(input({ texts: ['', 'Dois', 'Três'], correctIndex: 2 }));

    expect(check).toMatchObject({ status: 'ok', correctChoiceId: 'b', back: 'Três' });
  });

  it('cobra a pergunta', () => {
    expect(checkChoiceCard(input({ front: '  ' }))).toMatchObject({
      status: 'error',
      field: 'front',
    });
  });

  it('cobra duas alternativas', () => {
    expect(checkChoiceCard(input({ texts: ['Só esta'] }))).toMatchObject({
      status: 'error',
      field: 'choices',
    });
  });

  it('recusa mais de seis', () => {
    const texts = ['1', '2', '3', '4', '5', '6', '7'];

    expect(checkChoiceCard(input({ texts }))).toMatchObject({
      status: 'error',
      field: 'choices',
    });
  });

  it('recusa alternativa gigante', () => {
    const texts = ['Curta', 'x'.repeat(MAX_CHOICE_LENGTH + 1)];

    expect(checkChoiceCard(input({ texts }))).toMatchObject({
      status: 'error',
      field: 'choices',
    });
  });

  it('recusa duas alternativas iguais', () => {
    expect(checkChoiceCard(input({ texts: ['Um', 'um'] }))).toMatchObject({
      status: 'error',
      field: 'choices',
    });
  });

  it('cobra a marcacao da correta', () => {
    expect(checkChoiceCard(input({ correctIndex: null }))).toMatchObject({
      status: 'error',
      field: 'correct',
    });
  });

  it('correta apontando para um campo que ficou vazio nao vale', () => {
    expect(checkChoiceCard(input({ texts: ['Um', 'Dois', ''], correctIndex: 2 }))).toMatchObject({
      status: 'error',
      field: 'correct',
    });
  });

  it('a explicacao e opcional, e limpa', () => {
    const check = checkChoiceCard(input({ explanation: '  Porque sim.\n\n\n  ' }));

    expect(check).toMatchObject({ status: 'ok', explanation: 'Porque sim.' });
  });
});

describe('choiceRatings', () => {
  it('acertando no modo de dois botoes, nao ha o que escolher', () => {
    expect(choiceRatings('two')).toEqual([3]);
  });

  it('no modo de quatro, as tres notas de acerto', () => {
    expect(choiceRatings('four')).toEqual([2, 3, 4]);
  });
});

describe('basicCardFields', () => {
  it('o cartao comum nasce sem alternativa nenhuma', () => {
    expect(basicCardFields()).toEqual({
      kind: 'basic',
      choices: [],
      correctChoiceId: null,
      shuffleChoices: true,
      explanation: '',
    });
  });
});
