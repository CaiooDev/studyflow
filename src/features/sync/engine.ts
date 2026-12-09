/**
 * O vai e vem da sincronizacao: sobe o que mudou aqui, desce o que mudou la.
 *
 * A ordem e sempre enviar e depois receber, e tudo passa pelos marcadores
 * guardados em `db/sync.ts`. Nenhuma tela chama isto direto: quem chama e o
 * hook `useSync`, que cuida de quando sincronizar.
 */
import {
  collectOutgoing,
  countRecords,
  applyIncoming,
  getSyncState,
  markSynced,
} from '../../db/sync.ts';
import type { LocalRecords } from '../../db/sync.ts';
import {
  nextPullCursor,
  nextPushCursor,
  pullSince,
  REMOTE_TABLE,
  rowToCard,
  rowToDeck,
  rowToLesson,
  rowToQuestionLog,
  rowToReviewLog,
  rowToScheduledReview,
  rowToSession,
  rowToSubject,
  cardToRow,
  deckToRow,
  lessonToRow,
  questionLogToRow,
  reviewLogToRow,
  scheduledReviewToRow,
  sessionToRow,
  subjectToRow,
} from '../../domain/sync.ts';
import type { SyncableRecord } from '../../domain/types.ts';
import { ensureDefaultDeck } from '../../db/decks.ts';
import { ORPHAN_DECK_ID } from '../../domain/decks.ts';
import { fetchRows, SyncError, upsertRows } from './client.ts';
import { isSyncConfigured } from './config.ts';
import { readSession } from './session.ts';

/** Quantos registros sobem por requisicao. */
const PUSH_CHUNK = 200;

/** Quantos registros descem por requisicao. */
const PULL_PAGE = 500;

/** Trava de seguranca: 40 paginas de 500 dao 20 mil registros por tabela. */
const MAX_PULL_PAGES = 40;

export interface SyncOutcome {
  /** Quantos registros subiram. */
  pushed: number;
  /** Quantos registros novos desceram. */
  added: number;
  /** Quantos registros de ca foram atualizados pelo que desceu. */
  updated: number;
  at: number;
}

async function upsertInChunks(table: string, rows: readonly unknown[]): Promise<void> {
  for (let start = 0; start < rows.length; start += PUSH_CHUNK) {
    await upsertRows(table, rows.slice(start, start + PUSH_CHUNK));
  }
}

async function push(outgoing: LocalRecords, userId: string): Promise<void> {
  // As materias vao primeiro: se a conexao cair no meio, o que ficou no
  // servidor e a parte de cima da arvore, e o resto sobe na proxima vez.
  await upsertInChunks(
    REMOTE_TABLE.subjects,
    outgoing.subjects.map((record) => subjectToRow(record, userId)),
  );
  await upsertInChunks(
    REMOTE_TABLE.lessons,
    outgoing.lessons.map((record) => lessonToRow(record, userId)),
  );
  await upsertInChunks(
    REMOTE_TABLE.sessions,
    outgoing.sessions.map((record) => sessionToRow(record, userId)),
  );
  await upsertInChunks(
    REMOTE_TABLE.questionLogs,
    outgoing.questionLogs.map((record) => questionLogToRow(record, userId)),
  );
  await upsertInChunks(
    REMOTE_TABLE.scheduledReviews,
    outgoing.scheduledReviews.map((record) => scheduledReviewToRow(record, userId)),
  );
  await upsertInChunks(
    REMOTE_TABLE.decks,
    outgoing.decks.map((record) => deckToRow(record, userId)),
  );
  await upsertInChunks(
    REMOTE_TABLE.cards,
    outgoing.cards.map((record) => cardToRow(record, userId)),
  );
  // O historico vai por ultimo: ele e o que mais cresce e o que menos doi
  // chegar depois, porque nenhuma tela depende dele para funcionar.
  await upsertInChunks(
    REMOTE_TABLE.reviewLogs,
    outgoing.reviewLogs.map((record) => reviewLogToRow(record, userId)),
  );
}

/** Todas as paginas de uma tabela, do carimbo pedido para frente. */
async function pullTable<T>(
  table: string,
  since: string | null,
  read: (row: unknown) => T | null,
): Promise<{ records: T[]; rows: Record<string, unknown>[] }> {
  const rows: Record<string, unknown>[] = [];

  for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
    const batch = await fetchRows(table, {
      since,
      limit: PULL_PAGE,
      offset: page * PULL_PAGE,
    });

    rows.push(...batch);
    if (batch.length < PULL_PAGE) break;
  }

  // Linha fora do formato e descartada, nao remendada (ver `domain/records`).
  const records = rows.map(read).filter((record): record is T => record !== null);

  return { records, rows };
}

/** Sincronizacao em andamento: duas chamadas juntas viram uma. */
let running: Promise<SyncOutcome> | null = null;

/**
 * Sobe o que mudou aqui e desce o que mudou la.
 *
 * Os marcadores so sao gravados no fim: se algo falhar no meio, a proxima
 * tentativa recomeca do mesmo ponto. Isso pode reenviar registros ja enviados,
 * e nao tem problema - o envio e _upsert_ e a juncao e idempotente.
 */
export async function syncNow(): Promise<SyncOutcome> {
  running ??= run().finally(() => {
    running = null;
  });

  return running;
}

async function run(): Promise<SyncOutcome> {
  if (!isSyncConfigured()) {
    throw new SyncError('A sincronização não está configurada nesta versão do app.', true);
  }

  const session = readSession();
  if (!session) throw new SyncError('Entre com seu e-mail para sincronizar.', true);

  const state = await getSyncState();

  const outgoing = await collectOutgoing(state.pushCursor);
  await push(outgoing, session.userId);

  const everything: SyncableRecord[] = [
    ...outgoing.subjects,
    ...outgoing.lessons,
    ...outgoing.sessions,
    ...outgoing.questionLogs,
    ...outgoing.scheduledReviews,
    ...outgoing.decks,
    ...outgoing.cards,
    ...outgoing.reviewLogs,
  ];
  const pushCursor = nextPushCursor(everything, state.pushCursor);

  const since = pullSince(state.pullCursor);

  const subjects = await pullTable(REMOTE_TABLE.subjects, since, rowToSubject);
  const lessons = await pullTable(REMOTE_TABLE.lessons, since, rowToLesson);
  const sessions = await pullTable(REMOTE_TABLE.sessions, since, rowToSession);
  const questionLogs = await pullTable(REMOTE_TABLE.questionLogs, since, rowToQuestionLog);
  const scheduledReviews = await pullTable(
    REMOTE_TABLE.scheduledReviews,
    since,
    rowToScheduledReview,
  );

  const decks = await pullTable(REMOTE_TABLE.decks, since, rowToDeck);

  /*
   * Linha de cartao sem baralho so aparece se outro aparelho ainda estiver numa
   * versao anterior aos baralhos. Ela chega carimbada e vai para o "Geral",
   * criado **so quando houver alguma** - e a mesma regra do backup em arquivo,
   * para quem nunca topou com um aparelho antigo nao ganhar um baralho vazio.
   */
  const cards = await pullTable(REMOTE_TABLE.cards, since, (row) => rowToCard(row, ORPHAN_DECK_ID));

  const orphans = cards.records.some((card) => card.deckId === ORPHAN_DECK_ID);
  const rescueDeckId = orphans ? await ensureDefaultDeck() : null;
  const incomingCards =
    rescueDeckId === null
      ? cards.records
      : cards.records.map((card) =>
          card.deckId === ORPHAN_DECK_ID ? { ...card, deckId: rescueDeckId } : card,
        );
  const reviewLogs = await pullTable(REMOTE_TABLE.reviewLogs, since, rowToReviewLog);

  const applied = await applyIncoming({
    subjects: subjects.records,
    lessons: lessons.records,
    sessions: sessions.records,
    questionLogs: questionLogs.records,
    scheduledReviews: scheduledReviews.records,
    decks: decks.records,
    cards: incomingCards,
    reviewLogs: reviewLogs.records,
  });

  const pullCursor = nextPullCursor(
    [
      ...subjects.rows,
      ...lessons.rows,
      ...sessions.rows,
      ...questionLogs.rows,
      ...scheduledReviews.rows,
      ...decks.rows,
      ...cards.rows,
      ...reviewLogs.rows,
    ],
    state.pullCursor,
  );

  await markSynced({ pushCursor, pullCursor });

  return {
    pushed: countRecords(outgoing),
    added: applied.added,
    updated: applied.updated,
    at: Date.now(),
  };
}

/** Quantos registros estao esperando para subir. */
export async function countPending(): Promise<number> {
  const state = await getSyncState();
  return countRecords(await collectOutgoing(state.pushCursor));
}
