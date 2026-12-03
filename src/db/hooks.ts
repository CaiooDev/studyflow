/**
 * Hooks de leitura do banco. `useLiveQuery` refaz a consulta sozinho sempre que
 * os dados mudam, entao a tela nunca fica desatualizada depois de uma gravacao.
 * Enquanto a primeira consulta nao termina, o valor e `undefined`.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db.ts';
import { collectOutgoing, countRecords, getSyncState } from './sync.ts';
import type { SyncState } from '../domain/types.ts';
import type {
  ActiveTimer,
  Lesson,
  QuestionLog,
  ScheduledReview,
  StudySession,
  Subject,
} from '../domain/types.ts';
import { ACTIVE_TIMER_ID } from '../domain/types.ts';
import { sortByNewest } from './sessions.ts';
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

/** Cronometro em andamento. `null` quando nao ha nenhum. */
export function useActiveTimer(): ActiveTimer | null | undefined {
  return useLiveQuery(async () => (await db.activeTimer.get(ACTIVE_TIMER_ID)) ?? null, []);
}

export interface SessionWithSubject {
  session: StudySession;
  /** null quando a sessao nao tem materia, ou a materia foi excluida. */
  subject: Subject | null;
  /** null quando a sessao nao tem questoes registradas. */
  questions: QuestionLog | null;
}

/** Historico de sessoes, da mais recente para a mais antiga, com a materia. */
export function useSessionsWithSubject(): SessionWithSubject[] | undefined {
  return useLiveQuery(async () => {
    const [allSessions, allSubjects, allLogs] = await Promise.all([
      db.sessions.toArray(),
      db.subjects.toArray(),
      db.questionLogs.toArray(),
    ]);

    const subjectsById = new Map(allSubjects.map((subject) => [subject.id, subject]));

    const logsBySession = new Map<string, QuestionLog>();
    for (const log of allLogs) {
      if (log.deletedAt === null && log.sessionId) logsBySession.set(log.sessionId, log);
    }

    return sortByNewest(allSessions.filter((session) => session.deletedAt === null)).map(
      (session) => {
        const subject = session.subjectId ? subjectsById.get(session.subjectId) : undefined;
        return {
          session,
          subject: subject && subject.deletedAt === null ? subject : null,
          questions: logsBySession.get(session.id) ?? null,
        };
      },
    );
  }, []);
}

export interface PlanData {
  /** Revisoes ativas, da mais proxima para a mais distante. */
  reviews: ScheduledReview[];
  /** Materias ativas, na ordem da lista. */
  subjects: Subject[];
  /** Aulas ativas, na ordem das materias e, dentro delas, na ordem das aulas. */
  lessons: Lesson[];
}

/**
 * Tudo que o plano do dia precisa, numa consulta so: as revisoes agendadas, as
 * materias e as aulas. Vem na ordem certa, para `buildDayPlan` nao ter que
 * ordenar nada.
 */
export function usePlanData(): PlanData | undefined {
  return useLiveQuery(async () => {
    const [allReviews, allSubjects, allLessons] = await Promise.all([
      db.scheduledReviews.toArray(),
      db.subjects.toArray(),
      db.lessons.toArray(),
    ]);

    const subjects = activeInOrder(allSubjects);

    const lessonsBySubject = new Map<string, Lesson[]>();
    for (const lesson of allLessons) {
      const list = lessonsBySubject.get(lesson.subjectId);
      if (list) list.push(lesson);
      else lessonsBySubject.set(lesson.subjectId, [lesson]);
    }

    return {
      reviews: allReviews
        .filter((review) => review.deletedAt === null)
        .sort((a, b) => a.scheduledFor - b.scheduledFor),
      subjects,
      lessons: subjects.flatMap((subject) => activeInOrder(lessonsBySubject.get(subject.id) ?? [])),
    };
  }, []);
}

export interface SyncInfo {
  state: SyncState;
  /** Quantos registros ainda nao subiram. */
  pending: number;
}

/**
 * Estado da sincronizacao, sempre em dia: a consulta le as cinco tabelas de
 * dados, entao qualquer gravacao local refaz a conta de "quanto falta subir".
 */
export function useSyncInfo(): SyncInfo | undefined {
  return useLiveQuery(async () => {
    const state = await getSyncState();
    const pending = countRecords(await collectOutgoing(state.pushCursor));

    return { state, pending };
  }, []);
}

export interface DataCounts {
  subjects: number;
  lessons: number;
  sessions: number;
}

/** Quanto existe guardado no aparelho, sem contar os excluidos. */
export function useDataCounts(): DataCounts | undefined {
  return useLiveQuery(async () => {
    const [subjects, lessons, sessions] = await Promise.all([
      db.subjects.toArray(),
      db.lessons.toArray(),
      db.sessions.toArray(),
    ]);

    const active = (records: readonly { deletedAt: number | null }[]) =>
      records.filter((record) => record.deletedAt === null).length;

    return {
      subjects: active(subjects),
      lessons: active(lessons),
      sessions: active(sessions),
    };
  }, []);
}
