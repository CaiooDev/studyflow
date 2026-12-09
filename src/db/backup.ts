/** Exportar e importar o banco inteiro num arquivo JSON. */
import { db } from './db.ts';
import { ensureDefaultDeck } from './decks.ts';
import { now } from './ids.ts';
import { APP_VERSION } from '../app/version.ts';
import { buildBackup } from '../domain/backup.ts';
import { ORPHAN_DECK_ID } from '../domain/decks.ts';
import { mergeRecords } from '../domain/records.ts';
import type { BackupFile } from '../domain/backup.ts';

/**
 * Tudo que vale guardar. Os excluidos vao junto, com o `deletedAt`: e assim que
 * a exclusao viaja entre aparelhos (e e o que a sincronizacao da v2 vai usar).
 * O cronometro em andamento fica fora - ele e so daquele aparelho.
 */
export async function exportBackup(): Promise<BackupFile> {
  const [subjects, lessons, sessions, questionLogs, scheduledReviews, decks, cards, reviewLogs] =
    await Promise.all([
      db.subjects.toArray(),
      db.lessons.toArray(),
      db.sessions.toArray(),
      db.questionLogs.toArray(),
      db.scheduledReviews.toArray(),
      db.decks.toArray(),
      db.cards.toArray(),
      db.reviewLogs.toArray(),
    ]);

  return buildBackup(
    { subjects, lessons, sessions, questionLogs, scheduledReviews, decks, cards, reviewLogs },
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
  decks: ImportCount;
  cards: ImportCount;
  reviewLogs: ImportCount;
}

/**
 * Junta o arquivo com o que ja esta no aparelho. Nada e apagado: o que existe
 * so aqui continua aqui, e quando o mesmo registro esta nos dois lados vale o
 * que foi alterado por ultimo.
 */
export async function importBackup(file: BackupFile): Promise<ImportSummary> {
  /*
   * Cartao de um arquivo antigo chega carimbado como "sem baralho". O "Geral"
   * e criado aqui, fora da transacao (ele abre a sua), e **so quando ha algum
   * cartao carimbado** - importar um backup atual nao deixa baralho vazio para
   * tras. Depois disso nenhum cartao gravado aponta para um baralho que nao
   * existe.
   */
  const orphans = file.data.cards.filter((card) => card.deckId === ORPHAN_DECK_ID);
  const rescueDeckId = orphans.length > 0 ? await ensureDefaultDeck() : null;

  const cardsToMerge =
    rescueDeckId === null
      ? file.data.cards
      : file.data.cards.map((card) =>
          card.deckId === ORPHAN_DECK_ID ? { ...card, deckId: rescueDeckId } : card,
        );

  const tables = [
    db.subjects,
    db.lessons,
    db.sessions,
    db.questionLogs,
    db.scheduledReviews,
    db.decks,
    db.cards,
    db.reviewLogs,
  ];

  return db.transaction('rw', tables, async () => {
    const [subjects, lessons, sessions, questionLogs, scheduledReviews, decks, cards, reviewLogs] =
      await Promise.all([
        db.subjects.toArray(),
        db.lessons.toArray(),
        db.sessions.toArray(),
        db.questionLogs.toArray(),
        db.scheduledReviews.toArray(),
        db.decks.toArray(),
        db.cards.toArray(),
        db.reviewLogs.toArray(),
      ]);

    const mergedSubjects = mergeRecords(subjects, file.data.subjects);
    const mergedLessons = mergeRecords(lessons, file.data.lessons);
    const mergedSessions = mergeRecords(sessions, file.data.sessions);
    const mergedQuestions = mergeRecords(questionLogs, file.data.questionLogs);
    const mergedReviews = mergeRecords(scheduledReviews, file.data.scheduledReviews);
    const mergedDecks = mergeRecords(decks, file.data.decks);
    const mergedCards = mergeRecords(cards, cardsToMerge);
    const mergedLogs = mergeRecords(reviewLogs, file.data.reviewLogs);

    // Grava so o que mudou, numa transacao: ou entra tudo, ou nada.
    if (mergedSubjects.changed.length > 0) await db.subjects.bulkPut(mergedSubjects.changed);
    if (mergedLessons.changed.length > 0) await db.lessons.bulkPut(mergedLessons.changed);
    if (mergedSessions.changed.length > 0) await db.sessions.bulkPut(mergedSessions.changed);
    if (mergedQuestions.changed.length > 0) await db.questionLogs.bulkPut(mergedQuestions.changed);
    if (mergedReviews.changed.length > 0) {
      await db.scheduledReviews.bulkPut(mergedReviews.changed);
    }
    // Os baralhos entram antes dos cartoes: por um instante dentro da mesma
    // transacao nenhum cartao fica apontando para um baralho que nao esta la.
    if (mergedDecks.changed.length > 0) await db.decks.bulkPut(mergedDecks.changed);
    if (mergedCards.changed.length > 0) await db.cards.bulkPut(mergedCards.changed);
    if (mergedLogs.changed.length > 0) await db.reviewLogs.bulkPut(mergedLogs.changed);

    return {
      subjects: { added: mergedSubjects.added, updated: mergedSubjects.updated },
      lessons: { added: mergedLessons.added, updated: mergedLessons.updated },
      sessions: { added: mergedSessions.added, updated: mergedSessions.updated },
      questionLogs: { added: mergedQuestions.added, updated: mergedQuestions.updated },
      scheduledReviews: { added: mergedReviews.added, updated: mergedReviews.updated },
      decks: { added: mergedDecks.added, updated: mergedDecks.updated },
      cards: { added: mergedCards.added, updated: mergedCards.updated },
      reviewLogs: { added: mergedLogs.added, updated: mergedLogs.updated },
    };
  });
}
