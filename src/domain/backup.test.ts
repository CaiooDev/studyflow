import { describe, expect, it } from 'vitest';
import { backupFileName, BACKUP_FORMAT, buildBackup, mergeRecords, parseBackup } from './backup.ts';
import type { BackupData } from './backup.ts';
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

const DADOS: BackupData = {
  subjects: [subject('s1', 10)],
  lessons: [
    {
      id: 'l1',
      subjectId: 's1',
      title: 'Aula 01',
      order: 0,
      completedAt: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  sessions: [
    {
      id: 'x1',
      subjectId: null,
      segments: [{ start: 1000, end: 2000 }],
      source: 'timer',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
};

describe('buildBackup', () => {
  it('carimba o app, o formato e a data', () => {
    const file = buildBackup(DADOS, { exportedAt: 1234, appVersion: '0.1.0' });

    expect(file.app).toBe('studyflow');
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.exportedAt).toBe(1234);
    expect(file.data.subjects).toHaveLength(1);
  });
});

describe('backupFileName', () => {
  it('usa a data do aparelho no nome', () => {
    expect(backupFileName(new Date(2026, 11, 3, 15, 0).getTime())).toBe(
      'studyflow-2026-12-03.json',
    );
  });
});

describe('parseBackup', () => {
  const texto = JSON.stringify(buildBackup(DADOS, { exportedAt: 1234, appVersion: '0.1.0' }));

  it('le de volta o que foi exportado', () => {
    const result = parseBackup(texto);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.parsed.skipped).toBe(0);
    expect(result.parsed.file.data).toEqual(DADOS);
  });

  it('recusa texto que nao e JSON', () => {
    const result = parseBackup('nada a ver');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('JSON');
  });

  it('recusa um JSON que nao e backup do app', () => {
    const result = parseBackup('{"hello":"world"}');
    expect(result.ok).toBe(false);
  });

  it('recusa backup de uma versao mais nova do formato', () => {
    const result = parseBackup(JSON.stringify({ app: 'studyflow', format: 99, data: {} }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('mais nova');
  });

  it('aceita o arquivo sem as listas, como vazio', () => {
    const result = parseBackup(JSON.stringify({ app: 'studyflow', format: 1, data: {} }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.subjects).toEqual([]);
  });

  it('joga fora registro estragado e conta quantos foram', () => {
    const result = parseBackup(
      JSON.stringify({
        app: 'studyflow',
        format: 1,
        data: {
          subjects: [
            subject('s1', 10),
            { id: 's2' },
            { ...subject('s3', 10), updatedAt: 'ontem' },
            null,
          ],
          sessions: [{ ...DADOS.sessions[0], segments: [{ start: 'cedo', end: 2 }] }],
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.parsed.file.data.subjects.map((item) => item.id)).toEqual(['s1']);
    expect(result.parsed.file.data.sessions).toEqual([]);
    expect(result.parsed.skipped).toBe(4);
  });

  it('nao deixa campo estranho entrar no banco', () => {
    const result = parseBackup(
      JSON.stringify({
        app: 'studyflow',
        format: 1,
        data: { subjects: [{ ...subject('s1', 10), malicioso: 'oi' }] },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.subjects[0]).toEqual(subject('s1', 10));
  });
});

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
