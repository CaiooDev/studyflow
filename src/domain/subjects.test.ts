import { describe, expect, it } from 'vitest';
import type { Lesson, Subject } from './types.ts';
import { SUBJECT_COLORS } from './types.ts';
import {
  activeInOrder,
  buildLessonTitles,
  computeProgress,
  moveInList,
  nextOrder,
  normalizeName,
  renumber,
  suggestColor,
  validateName,
} from './subjects.ts';

function lesson(partial: Partial<Lesson> & { id: string }): Lesson {
  return {
    subjectId: 's1',
    title: 'Aula',
    order: 0,
    completedAt: null,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...partial,
  };
}

function subject(partial: Partial<Subject> & { id: string }): Subject {
  return {
    name: 'Materia',
    color: SUBJECT_COLORS[0],
    order: 0,
    archivedAt: null,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...partial,
  };
}

describe('computeProgress', () => {
  it('conta as aulas concluidas sobre o total', () => {
    const progress = computeProgress([
      lesson({ id: 'a', completedAt: 10 }),
      lesson({ id: 'b' }),
      lesson({ id: 'c', completedAt: 20 }),
      lesson({ id: 'd' }),
    ]);

    expect(progress).toEqual({ done: 2, total: 4, ratio: 0.5, percent: 50 });
  });

  it('ignora aulas excluidas, inclusive as concluidas', () => {
    const progress = computeProgress([
      lesson({ id: 'a', completedAt: 10 }),
      lesson({ id: 'b', completedAt: 10, deletedAt: 99 }),
      lesson({ id: 'c', deletedAt: 99 }),
    ]);

    expect(progress).toEqual({ done: 1, total: 1, ratio: 1, percent: 100 });
  });

  it('materia sem aulas fica em zero, sem dividir por zero', () => {
    expect(computeProgress([])).toEqual({ done: 0, total: 0, ratio: 0, percent: 0 });
  });

  it('arredonda a porcentagem', () => {
    const progress = computeProgress([
      lesson({ id: 'a', completedAt: 1 }),
      lesson({ id: 'b' }),
      lesson({ id: 'c' }),
    ]);

    expect(progress.percent).toBe(33);
  });
});

describe('activeInOrder', () => {
  it('tira os excluidos e ordena pela posicao', () => {
    const ids = activeInOrder([
      lesson({ id: 'b', order: 1 }),
      lesson({ id: 'x', order: 2, deletedAt: 5 }),
      lesson({ id: 'a', order: 0 }),
    ]).map((l) => l.id);

    expect(ids).toEqual(['a', 'b']);
  });
});

describe('nextOrder', () => {
  it('manda o novo item para o fim', () => {
    expect(nextOrder([{ order: 0 }, { order: 1 }, { order: 2 }])).toBe(3);
  });

  it('lista vazia comeca em zero', () => {
    expect(nextOrder([])).toBe(0);
  });

  it('nao reaproveita posicao quando ha buracos', () => {
    expect(nextOrder([{ order: 0 }, { order: 7 }])).toBe(8);
  });
});

describe('moveInList', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('sobe um item', () => {
    expect(moveInList(items, 'c', -1).map((i) => i.id)).toEqual(['a', 'c', 'b']);
  });

  it('desce um item', () => {
    expect(moveInList(items, 'a', 1).map((i) => i.id)).toEqual(['b', 'a', 'c']);
  });

  it('nao faz nada nas pontas', () => {
    expect(moveInList(items, 'a', -1).map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(moveInList(items, 'c', 1).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('nao faz nada se o item nao existe', () => {
    expect(moveInList(items, 'z', 1).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('renumber', () => {
  it('reescreve as posicoes de zero em diante', () => {
    expect(renumber([{ order: 5 }, { order: 9 }, { order: 2 }])).toEqual([
      { order: 0 },
      { order: 1 },
      { order: 2 },
    ]);
  });
});

describe('normalizeName e validateName', () => {
  it('limpa espacos nas pontas e no meio', () => {
    expect(normalizeName('  Calculo   I  ')).toBe('Calculo I');
  });

  it('recusa nome vazio', () => {
    expect(validateName('   ')).toBe('Escreva um nome.');
  });

  it('recusa nome longo demais', () => {
    expect(validateName('a'.repeat(61))).toContain('60');
  });

  it('aceita nome normal', () => {
    expect(validateName('Calculo I')).toBeNull();
  });
});

describe('buildLessonTitles', () => {
  it('numera sem zero a esquerda quando sao menos de dez', () => {
    expect(buildLessonTitles(3)).toEqual(['Aula 1', 'Aula 2', 'Aula 3']);
  });

  it('alinha os numeros pelo total', () => {
    const titles = buildLessonTitles(10);
    expect(titles[0]).toBe('Aula 01');
    expect(titles[9]).toBe('Aula 10');
  });

  it('continua de onde a materia parou', () => {
    expect(buildLessonTitles(2, 'Aula', 9)).toEqual(['Aula 09', 'Aula 10']);
  });

  it('aceita outro prefixo', () => {
    expect(buildLessonTitles(2, 'Capitulo')).toEqual(['Capitulo 1', 'Capitulo 2']);
  });

  it('devolve lista vazia para zero ou negativo', () => {
    expect(buildLessonTitles(0)).toEqual([]);
    expect(buildLessonTitles(-5)).toEqual([]);
  });

  it('limita a quantidade por vez', () => {
    expect(buildLessonTitles(5000)).toHaveLength(200);
  });
});

describe('suggestColor', () => {
  it('sugere a primeira cor livre da paleta', () => {
    const used = [subject({ id: 'a', color: SUBJECT_COLORS[0] })];
    expect(suggestColor(used)).toBe(SUBJECT_COLORS[1]);
  });

  it('volta a repetir quando todas estao em uso', () => {
    const used = SUBJECT_COLORS.map((color, index) =>
      subject({ id: `s${index}`, color, order: index }),
    );
    expect(SUBJECT_COLORS).toContain(suggestColor(used));
  });

  it('ignora a cor de materias excluidas', () => {
    const used = [subject({ id: 'a', color: SUBJECT_COLORS[0], deletedAt: 1 })];
    expect(suggestColor(used)).toBe(SUBJECT_COLORS[0]);
  });
});
