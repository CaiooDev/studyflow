/** Exportar e importar o banco inteiro num arquivo JSON. */
import { db } from './db.ts';
import { now } from './ids.ts';
import { APP_VERSION } from '../app/version.ts';
import { buildBackup, mergeRecords } from '../domain/backup.ts';
import type { BackupFile } from '../domain/backup.ts';

/**
 * Tudo que vale guardar. Os excluidos vao junto, com o `deletedAt`: e assim que
 * a exclusao viaja entre aparelhos (e e o que a sincronizacao da v2 vai usar).
 * O cronometro em andamento fica fora - ele e so daquele aparelho.
 */
export async function exportBackup(): Promise<BackupFile> {
  const [subjects, lessons, sessions, questionLogs] = await Promise.all([
    db.subjects.toArray(),
    db.lessons.toArray(),
    db.sessions.toArray(),
    db.questionLogs.toArray(),
  ]);

  return buildBackup(
    { subjects, lessons, sessions, questionLogs },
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
}

/**
 * Junta o arquivo com o que ja esta no aparelho. Nada e apagado: o que existe
 * so aqui continua aqui, e quando o mesmo registro esta nos dois lados vale o
 * que foi alterado por ultimo.
 */
export async function importBackup(file: BackupFile): Promise<ImportSummary> {
  return db.transaction('rw', db.subjects, db.lessons, db.sessions, db.questionLogs, async () => {
    const [subjects, lessons, sessions, questionLogs] = await Promise.all([
      db.subjects.toArray(),
      db.lessons.toArray(),
      db.sessions.toArray(),
      db.questionLogs.toArray(),
    ]);

    const mergedSubjects = mergeRecords(subjects, file.data.subjects);
    const mergedLessons = mergeRecords(lessons, file.data.lessons);
    const mergedSessions = mergeRecords(sessions, file.data.sessions);
    const mergedQuestions = mergeRecords(questionLogs, file.data.questionLogs);

    // Grava so o que mudou, numa transacao: ou entra tudo, ou nada.
    if (mergedSubjects.changed.length > 0) await db.subjects.bulkPut(mergedSubjects.changed);
    if (mergedLessons.changed.length > 0) await db.lessons.bulkPut(mergedLessons.changed);
    if (mergedSessions.changed.length > 0) await db.sessions.bulkPut(mergedSessions.changed);
    if (mergedQuestions.changed.length > 0) await db.questionLogs.bulkPut(mergedQuestions.changed);

    return {
      subjects: { added: mergedSubjects.added, updated: mergedSubjects.updated },
      lessons: { added: mergedLessons.added, updated: mergedLessons.updated },
      sessions: { added: mergedSessions.added, updated: mergedSessions.updated },
      questionLogs: { added: mergedQuestions.added, updated: mergedQuestions.updated },
    };
  });
}
