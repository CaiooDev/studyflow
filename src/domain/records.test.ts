import { describe, expect, it } from 'vitest';
import { mergeRecords } from './records.ts';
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
