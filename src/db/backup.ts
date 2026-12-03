/** Exportar e importar o banco inteiro num arquivo JSON. */
import { db } from './db.ts';
import { now } from './ids.ts';
import { APP_VERSION } from '../app/version.ts';
import { buildBackup } from '../domain/backup.ts';
import { mergeRecords } from '../domain/records.ts';
import type { BackupFile } from '../domain/backup.ts';

/**
 * Tudo que vale guardar. Os excluidos vao junto, com o `deletedAt`: e assim que
 * a exclusao viaja entre aparelhos (e e o que a sincronizacao da v2 vai usar).
 * O cronometro em andamento fica fora - ele e so daquele aparelho.
 */
export async function exportBackup(): Promise<BackupFile> {
  const [subjects, lessons, sessions, questionLogs, scheduledReviews] = await Promise.all([
    db.subjects.toArray(),
    db.lessons.toArray(),
    db.sessions.toArray(),
    db.questionLogs.toArray(),
    db.scheduledReviews.toArray(),
  ]);

  return buildBackup(
    { subjects, lessons, sessions, questionLogs, scheduledReviews },
    { exportedAt: now(), appVersion: APP_VERSION },
  );
}

export interface ImportCount {
  added: number;
  updated: number;
}

export interface ImportSummary {
  subjects: ImportCount;
  lessons: ImportCount;
  sessions: ImportCount;
  questionLogs: ImportCount;
  scheduledReviews: ImportCount;
}

/**
 * Junta o arquivo com o que ja esta no aparelho. Nada e apagado: o que existe
 * so aqui continua aqui, e quando o mesmo registro esta nos dois lados vale o
 * que foi alterado por ultimo.
 */
export async function importBackup(file: BackupFile): Promise<ImportSummary> {
  const tables = [db.subjects, db.lessons, db.sessions, db.questionLogs, db.scheduledReviews];

  return db.transaction('rw', tables, async () => {
    const [subjects, lessons, sessions, questionLogs, scheduledReviews] = await Promise.all([
      db.subjects.toArray(),
      db.lessons.toArray(),
      db.sessions.toArray(),
      db.questionLogs.toArray(),
      db.scheduledReviews.toArray(),
    ]);

    const mergedSubjects = mergeRecords(subjects, file.data.subjects);
    const mergedLessons = mergeRecords(lessons, file.data.lessons);
    const mergedSessions = mergeRecords(sessions, file.data.sessions);
    const mergedQuestions = mergeRecords(questionLogs, file.data.questionLogs);
    const mergedReviews = mergeRecords(scheduledReviews, file.data.scheduledReviews);

    // Grava so o que mudou, numa transacao: ou entra tudo, ou nada.
    if (mergedSubjects.changed.length > 0) await db.subjects.bulkPut(mergedSubjects.changed);
    if (mergedLessons.changed.length > 0) await db.lessons.bulkPut(mergedLessons.changed);
    if (mergedSessions.changed.length > 0) await db.sessions.bulkPut(mergedSessions.changed);
    if (mergedQuestions.changed.length > 0) await db.questionLogs.bulkPut(mergedQuestions.changed);
    if (mergedReviews.changed.length > 0) {
      await db.scheduledReviews.bulkPut(mergedReviews.changed);
    }

    return {
      subjects: { added: mergedSubjects.added, updated: mergedSubjects.updated },
      lessons: { added: mergedLessons.added, updated: mergedLessons.updated },
      sessions: { added: mergedSessions.added, updated: mergedSessions.updated },
      questionLogs: { added: mergedQuestions.added, updated: mergedQuestions.updated },
      scheduledReviews: { added: mergedReviews.added, updated: mergedReviews.updated },
    };
  });
}
