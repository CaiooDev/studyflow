/**
 * Hooks de leitura do banco. `useLiveQuery` refaz a consulta sozinho sempre que
 * os dados mudam, entao a tela nunca fica desatualizada depois de uma gravacao.
 * Enquanto a primeira consulta nao termina, o valor e `undefined`.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db.ts';
import type { Lesson, Subject } from '../domain/types.ts';
import { activeInOrder, computeProgress, type Progress } from '../domain/subjects.ts';

export interface SubjectWithProgress {
  subject: Subject;
  progress: Progress;
}

/** Materias ativas na ordem da lista, cada uma com o progresso calculado. */
export function useSubjectsWithProgress(): SubjectWithProgress[] | undefined {
  return useLiveQuery(async () => {
    const [allSubjects, allLessons] = await Promise.all([
      db.subjects.toArray(),
      db.lessons.toArray(),
    ]);

    const lessonsBySubject = new Map<string, Lesson[]>();
    for (const lesson of allLessons) {
      const list = lessonsBySubject.get(lesson.subjectId);
      if (list) list.push(lesson);
      else lessonsBySubject.set(lesson.subjectId, [lesson]);
    }

    return activeInOrder(allSubjects).map((subject) => ({
      subject,
      progress: computeProgress(lessonsBySubject.get(subject.id) ?? []),
    }));
  }, []);
}

/** Uma materia. `null` quando nao existe (ou foi excluida). */
export function useSubject(id: string | undefined): Subject | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const subject = await db.subjects.get(id);
    return subject && subject.deletedAt === null ? subject : null;
  }, [id]);
}

/** Aulas ativas de uma materia, na ordem da lista. */
export function useLessons(subjectId: string | undefined): Lesson[] | undefined {
  return useLiveQuery(async () => {
    if (!subjectId) return [];
    const lessons = await db.lessons.where('subjectId').equals(subjectId).toArray();
    return activeInOrder(lessons);
  }, [subjectId]);
}
