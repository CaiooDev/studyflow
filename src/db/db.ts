import Dexie, { type EntityTable } from 'dexie';
import type { Lesson, Subject } from '../domain/types.ts';

/**
 * Banco local (IndexedDB) do StudyFlow.
 *
 * Os indices declarados abaixo sao so os campos pelos quais a gente busca ou
 * ordena - o registro inteiro e guardado de qualquer jeito. `deletedAt` fica de
 * fora de proposito: o IndexedDB nao indexa `null`, entao os excluidos sao
 * filtrados em memoria (a quantidade de registros aqui e pequena).
 */
export class StudyFlowDatabase extends Dexie {
  subjects!: EntityTable<Subject, 'id'>;
  lessons!: EntityTable<Lesson, 'id'>;

  constructor() {
    super('studyflow');

    this.version(1).stores({
      subjects: 'id, order, updatedAt',
      lessons: 'id, subjectId, order, updatedAt, [subjectId+order]',
    });
  }
}

export const db = new StudyFlowDatabase();
