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
  Card,
  Deck,
  Lesson,
  QuestionLog,
  ScheduledReview,
  StudySession,
  Subject,
} from '../domain/types.ts';
import { ACTIVE_TIMER_ID } from '../domain/types.ts';
import { sortByNewest } from './sessions.ts';
import { shiftDay } from '../domain/time.ts';
import { activeInOrder, computeProgress, type Progress } from '../domain/subjects.ts';
import { decksOfSubject, deckStateCounts, type DeckStateCounts } from '../domain/decks.ts';
import { buildDecksOverview, buildQueue, type CardQueue, type DecksOverview } from './cards.ts';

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
  /** Revisoes ativas da semana pedida (e as atrasadas), da mais proxima em diante. */
  reviews: ScheduledReview[];
  /** Materias ativas, na ordem da lista. */
  subjects: Subject[];
  /** Aulas ativas, na ordem das materias e, dentro delas, na ordem das aulas. */
  lessons: Lesson[];
}

/**
 * Tudo que o plano do dia precisa: as tarefas agendadas, as materias e as aulas.
 *
 * As tarefas sao buscadas **por data**, pelo indice `scheduledFor`, e nao a
 * tabela inteira: com o calendario andando para frente sem limite, puxar tudo
 * cresceria para sempre. Vem a semana pedida (que cobre qualquer dia que a fita
 * mostre) mais as pendentes de antes de hoje, que aparecem atrasadas em hoje.
 *
 * `todayStart` e a meia-noite de hoje, nao o instante: assim a consulta nao se
 * refaz a cada minuto que o relogio da tela avanca.
 */
export function usePlanData(weekStart: number, todayStart: number): PlanData | undefined {
  return useLiveQuery(async () => {
    const weekEnd = shiftDay(weekStart, 7);
    const todayEnd = shiftDay(todayStart, 1);

    const [weekReviews, overdue, allSubjects, allLessons] = await Promise.all([
      db.scheduledReviews.where('scheduledFor').between(weekStart, weekEnd, true, false).toArray(),
      // Atrasadas: pendentes marcadas para antes do fim de hoje, em qualquer dia.
      db.scheduledReviews
        .where('[status+scheduledFor]')
        .between(['pending', 0], ['pending', todayEnd], true, false)
        .toArray(),
      db.subjects.toArray(),
      db.lessons.toArray(),
    ]);

    // As duas buscas se cruzam na semana atual: o id desempata.
    const byId = new Map<string, ScheduledReview>();
    for (const review of [...weekReviews, ...overdue]) {
      if (review.deletedAt === null) byId.set(review.id, review);
    }

    const subjects = activeInOrder(allSubjects);

    const lessonsBySubject = new Map<string, Lesson[]>();
    for (const lesson of allLessons) {
      const list = lessonsBySubject.get(lesson.subjectId);
      if (list) list.push(lesson);
      else lessonsBySubject.set(lesson.subjectId, [lesson]);
    }

    return {
      reviews: [...byId.values()].sort((a, b) => a.scheduledFor - b.scheduledFor),
      subjects,
      lessons: subjects.flatMap((subject) => activeInOrder(lessonsBySubject.get(subject.id) ?? [])),
    };
  }, [weekStart, todayStart]);
}

// ------------------------------------------------------------------ cartoes

/**
 * A fila do dia, refeita sozinha a cada gravacao.
 *
 * `dayStart` e a meia-noite de hoje, e nao o instante: tudo que a fila
 * pergunta ("vence antes do fim do dia?", "quantos novos entraram hoje?") e
 * por dia de calendario, entao passar o relogio aqui refaria a consulta a cada
 * minuto sem mudar uma virgula do resultado.
 *
 * `deckIds` escolhe os baralhos; ausente, sao todos (o "Revisar tudo"). O
 * limite de cartoes novos sai de cada baralho, e nao dos Ajustes: la fica
 * apenas o padrao com que um baralho novo nasce.
 */
export function useCardQueue(dayStart: number, deckIds?: readonly string[]): CardQueue | undefined {
  const key = deckIds === undefined ? '' : [...deckIds].sort().join(',');

  return useLiveQuery(
    () => buildQueue(deckIds === undefined ? { now: dayStart } : { now: dayStart, deckIds }),
    [dayStart, key],
  );
}

/** Os baralhos com o "X para hoje" de cada um, que e a aba Revisar. */
export function useDecksOverview(dayStart: number): DecksOverview | undefined {
  return useLiveQuery(() => buildDecksOverview(dayStart), [dayStart]);
}

/** Baralhos ativos, na ordem da lista. */
export function useDecks(): Deck[] | undefined {
  return useLiveQuery(async () => activeInOrder(await db.decks.toArray()), []);
}

/** Um baralho. `null` = nao existe (ou foi excluido). */
export function useDeck(id: string | undefined): Deck | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;

    const deck = await db.decks.get(id);
    return deck && deck.deletedAt === null ? deck : null;
  }, [id]);
}

export interface DeckCards {
  cards: Card[];
  counts: DeckStateCounts;
}

/** Os cartoes de um baralho, com a conta de cada fase. */
export function useDeckCards(deckId: string | undefined): DeckCards | undefined {
  return useLiveQuery(async () => {
    if (!deckId) return { cards: [], counts: deckStateCounts([]) };

    const all = await db.cards.where('deckId').equals(deckId).toArray();

    return {
      cards: all
        .filter((card) => card.deletedAt === null)
        .sort((a, b) => b.createdAt - a.createdAt),
      counts: deckStateCounts(all),
    };
  }, [deckId]);
}

export interface CardWithDeck {
  card: Card;
  /** null quando o baralho do cartao foi excluido. */
  deck: Deck | null;
}

/** Cartoes ativos, do mais novo para o mais antigo, com o baralho de cada um. */
export function useCardsWithDeck(): CardWithDeck[] | undefined {
  return useLiveQuery(async () => {
    const [allCards, allDecks] = await Promise.all([db.cards.toArray(), db.decks.toArray()]);

    const decksById = new Map(allDecks.map((deck) => [deck.id, deck]));

    return allCards
      .filter((card) => card.deletedAt === null)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((card) => {
        const deck = decksById.get(card.deckId);
        return { card, deck: deck && deck.deletedAt === null ? deck : null };
      });
  }, []);
}

/**
 * Os cartoes de uma materia: os que estao nos baralhos ligados a ela.
 *
 * A materia de um cartao e a materia do baralho dele - o cartao nao guarda
 * materia nenhuma. Por isso a consulta passa pelos baralhos, e nao por um
 * indice de `subjectId` em `cards`, que nao existe mais.
 */
export function useSubjectCards(subjectId: string | undefined): Card[] | undefined {
  return useLiveQuery(async () => {
    if (!subjectId) return [];

    const decks = decksOfSubject(await db.decks.toArray(), subjectId);
    if (decks.length === 0) return [];

    const lists = await Promise.all(
      decks.map((deck) => db.cards.where('deckId').equals(deck.id).toArray()),
    );

    return lists
      .flat()
      .filter((card) => card.deletedAt === null)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [subjectId]);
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
  cards: number;
}

/** Quanto existe guardado no aparelho, sem contar os excluidos. */
export function useDataCounts(): DataCounts | undefined {
  return useLiveQuery(async () => {
    const [subjects, lessons, sessions, cards] = await Promise.all([
      db.subjects.toArray(),
      db.lessons.toArray(),
      db.sessions.toArray(),
      db.cards.toArray(),
    ]);

    const active = (records: readonly { deletedAt: number | null }[]) =>
      records.filter((record) => record.deletedAt === null).length;

    return {
      subjects: active(subjects),
      lessons: active(lessons),
      sessions: active(sessions),
      cards: active(cards),
    };
  }, []);
}
