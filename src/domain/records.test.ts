import { describe, expect, it } from 'vitest';
import { asScheduledReview, mergeRecords } from './records.ts';
import type { Subject } from './types.ts';

function subject(id: string, updatedAt: number, name = 'Cálculo'): Subject {
  return {
    id,
    name,
    color: '#7c8cff',
    order: 0,
    archivedAt: null,
    createdAt: 1,
    updatedAt,
    deletedAt: null,
  };
}

describe('mergeRecords', () => {
  it('traz o que nao existe no aparelho', () => {
    const result = mergeRecords([subject('s1', 10)], [subject('s2', 5)]);

    expect(result.added).toBe(1);
    expect(result.updated).toBe(0);
    expect(result.changed.map((item) => item.id)).toEqual(['s2']);
  });

  it('deixa ganhar quem foi alterado por ultimo', () => {
    const result = mergeRecords(
      [subject('s1', 10, 'Nome antigo')],
      [subject('s1', 20, 'Nome novo')],
    );

    expect(result.updated).toBe(1);
    expect(result.changed[0]?.name).toBe('Nome novo');
  });

  it('ignora o que chega mais velho', () => {
    const result = mergeRecords([subject('s1', 20, 'Atual')], [subject('s1', 10, 'Velho')]);

    expect(result.changed).toEqual([]);
    expect(result.added + result.updated).toBe(0);
  });

  it('importar duas vezes nao muda nada na segunda', () => {
    const atual = [subject('s1', 10)];
    const primeira = mergeRecords([], atual);
    const segunda = mergeRecords(atual, atual);

    expect(primeira.added).toBe(1);
    expect(segunda.changed).toEqual([]);
  });

  it('nao apaga o que existe so no aparelho', () => {
    const result = mergeRecords([subject('local', 10)], [subject('do-arquivo', 10)]);

    expect(result.changed.map((item) => item.id)).toEqual(['do-arquivo']);
  });
});

// ------------------------------------------------- leitura de uma revisao

/** Registro como ele era antes de `startTime` e `source` existirem. */
const ANTIGO = {
  id: 'r1',
  subjectId: 's1',
  lessonId: null,
  title: 'Aula 01',
  scheduledFor: 5000,
  estimatedMinutes: 20,
  status: 'pending',
  targetRetention: 0.9,
  stability: 3.173,
  difficulty: 5.28,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

describe('asScheduledReview', () => {
  it('le o registro antigo, sem os campos novos', () => {
    expect(asScheduledReview(ANTIGO)).toMatchObject({ startTime: null, source: 'fsrs' });
  });

  it('le a hora marcada e a origem a mao', () => {
    expect(asScheduledReview({ ...ANTIGO, startTime: '09:05', source: 'manual' })).toMatchObject({
      startTime: '09:05',
      source: 'manual',
    });
  });

  it('descarta o registro com hora impossivel ou mal escrita', () => {
    expect(asScheduledReview({ ...ANTIGO, startTime: '25:00' })).toBeNull();
    expect(asScheduledReview({ ...ANTIGO, startTime: '9h' })).toBeNull();
    expect(asScheduledReview({ ...ANTIGO, startTime: 905 })).toBeNull();
  });

  it('descarta o registro com origem desconhecida', () => {
    expect(asScheduledReview({ ...ANTIGO, source: 'outra' })).toBeNull();
  });

  it('aceita o plano sem materia', () => {
    expect(asScheduledReview({ ...ANTIGO, subjectId: null, source: 'manual' })).toMatchObject({
      subjectId: null,
    });
  });

  it('descarta materia vazia ou que nao e texto', () => {
    expect(asScheduledReview({ ...ANTIGO, subjectId: '' })).toBeNull();
    expect(asScheduledReview({ ...ANTIGO, subjectId: 7 })).toBeNull();
  });
});
