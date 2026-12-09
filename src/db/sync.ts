/**
 * Lado local da sincronizacao: o que falta subir, o que acabou de descer e os
 * marcadores deste aparelho. Nada aqui abre rede - quem fala com o servidor e
 * `features/sync`, e passa por estas funcoes para tocar no banco.
 */
import { db } from './db.ts';
import { now } from './ids.ts';
import type {
  Card,
  Deck,
  Lesson,
  QuestionLog,
  ReviewLog,
  ScheduledReview,
  StudySession,
  Subject,
  SyncableRecord,
  SyncState,
} from '../domain/types.ts';
import { SYNC_STATE_ID } from '../domain/types.ts';
import { mergeRecords } from '../domain/records.ts';
import { pickOutgoing } from '../domain/sync.ts';
import type { SyncTable } from '../domain/sync.ts';

/** Estado de quem nunca sincronizou neste aparelho. */
const INITIAL_STATE: SyncState = {
  id: SYNC_STATE_ID,
  userId: null,
  pushCursor: 0,
  pullCursor: null,
  lastSyncAt: null,
};

export async function getSyncState(): Promise<SyncState> {
  return (await db.syncState.get(SYNC_STATE_ID)) ?? INITIAL_STATE;
}

export async function setSyncState(patch: Partial<Omit<SyncState, 'id'>>): Promise<SyncState> {
  return db.transaction('rw', db.syncState, async () => {
    const current = (await db.syncState.get(SYNC_STATE_ID)) ?? INITIAL_STATE;
    const next: SyncState = { ...current, ...patch, id: SYNC_STATE_ID };

    await db.syncState.put(next);
    return next;
  });
}

export async function markSynced(patch: {
  pushCursor: number;
  pullCursor: string | null;
}): Promise<void> {
  await setSyncState({ ...patch, lastSyncAt: now() });
}

/** Registros de cada tabela, do jeito que eles vivem no aparelho. */
export interface LocalRecords {
  subjects: Subject[];
  lessons: Lesson[];
  sessions: StudySession[];
  questionLogs: QuestionLog[];
  scheduledReviews: ScheduledReview[];
  decks: Deck[];
  cards: Card[];
  reviewLogs: ReviewLog[];
}

/**
 * Tudo que mudou depois do ultimo envio - inclusive o que foi excluido, porque
 * exclusao aqui e um campo preenchido, nao um registro que sumiu.
 */
export async function collectOutgoing(since: number): Promise<LocalRecords> {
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

  return {
    subjects: pickOutgoing(subjects, since),
    lessons: pickOutgoing(lessons, since),
    sessions: pickOutgoing(sessions, since),
    questionLogs: pickOutgoing(questionLogs, since),
    scheduledReviews: pickOutgoing(scheduledReviews, since),
    decks: pickOutgoing(decks, since),
    cards: pickOutgoing(cards, since),
    reviewLogs: pickOutgoing(reviewLogs, since),
  };
}

export function countRecords(records: LocalRecords): number {
  return (
    records.subjects.length +
    records.lessons.length +
    records.sessions.length +
    records.questionLogs.length +
    records.scheduledReviews.length +
    records.decks.length +
    records.cards.length +
    records.reviewLogs.length
  );
}

export interface ApplyResult {
  added: number;
  updated: number;
}

/**
 * Grava o que desceu do servidor, numa transacao so.
 *
 * A regra de quem ganha e a mesma do backup em arquivo (`mergeRecords`): vale o
 * `updatedAt` maior, e empate fica com o que ja estava no aparelho. Entao
 * receber duas vezes o mesmo registro nao muda nada, o que e justamente o que
 * permite pedir os registros com folga.
 */
export async function applyIncoming(incoming: Partial<LocalRecords>): Promise<ApplyResult> {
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
    let added = 0;
    let updated = 0;

    async function apply<T extends SyncableRecord>(
      table: { toArray: () => Promise<T[]>; bulkPut: (records: T[]) => Promise<unknown> },
      records: readonly T[] | undefined,
    ) {
      if (!records || records.length === 0) return;

      const merged = mergeRecords(await table.toArray(), records);
      if (merged.changed.length > 0) await table.bulkPut(merged.changed);

      added += merged.added;
      updated += merged.updated;
    }

    await apply(db.subjects, incoming.subjects);
    await apply(db.lessons, incoming.lessons);
    await apply(db.sessions, incoming.sessions);
    await apply(db.questionLogs, incoming.questionLogs);
    await apply(db.scheduledReviews, incoming.scheduledReviews);
    await apply(db.decks, incoming.decks);
    await apply(db.cards, incoming.cards);
    await apply(db.reviewLogs, incoming.reviewLogs);

    return { added, updated };
  });
}

/** Lista local de uma tabela, para a tela de diagnostico e para os testes. */
export async function countLocal(table: SyncTable): Promise<number> {
  switch (table) {
    case 'subjects':
      return db.subjects.count();
    case 'lessons':
      return db.lessons.count();
    case 'sessions':
      return db.sessions.count();
    case 'questionLogs':
      return db.questionLogs.count();
    case 'scheduledReviews':
      return db.scheduledReviews.count();
    case 'decks':
      return db.decks.count();
    case 'cards':
      return db.cards.count();
    case 'reviewLogs':
      return db.reviewLogs.count();
  }
}

/**
 * Apaga de verdade tudo que e dado de estudo deste aparelho, e zera os
 * marcadores.
 *
 * Isso **nao** e exclusao mole: nada e marcado para viajar para a nuvem. E o
 * que roda quando outra pessoa entra no mesmo aparelho - os dados de quem
 * estava antes continuam na conta dele, no servidor, e saem daqui.
 */
export async function wipeLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.subjects,
      db.lessons,
      db.sessions,
      db.questionLogs,
      db.scheduledReviews,
      db.cards,
      db.reviewLogs,
      db.syncState,
    ],
    async () => {
      await Promise.all([
        db.subjects.clear(),
        db.lessons.clear(),
        db.sessions.clear(),
        db.questionLogs.clear(),
        db.scheduledReviews.clear(),
        db.cards.clear(),
        db.reviewLogs.clear(),
      ]);

      await db.syncState.put({ ...INITIAL_STATE });
    },
  );
}

/**
 * Prepara o aparelho para a conta que acabou de entrar.
 *
 * Primeira conta a entrar aqui **adota** o que ja existia: os marcadores ficam
 * zerados, entao tudo que estava no aparelho sobe para a conta na primeira
 * sincronizacao. Conta diferente da anterior limpa o aparelho antes, para os
 * dados de uma pessoa nao entrarem na conta da outra.
 */
export async function prepareForUser(userId: string): Promise<{ wiped: boolean }> {
  const state = await getSyncState();

  if (state.userId !== null && state.userId !== userId) {
    await wipeLocalData();
    await setSyncState({ userId });
    return { wiped: true };
  }

  await setSyncState({ userId });
  return { wiped: false };
}
