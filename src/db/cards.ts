/**
 * Repositorio dos cartoes e do historico de respostas.
 *
 * As contas ficam todas em `domain/cards` (fila do dia, agendamento pelo FSRS,
 * leitura do TSV); aqui so se grava o resultado. Duas regras valem para tudo
 * neste arquivo:
 *
 * - **o cartao e o historico sao gravados na mesma transacao**: um cartao
 *   adiantado sem a resposta que o adiantou faria a conta de "novos de hoje"
 *   mentir;
 * - **o historico nunca e alterado nem excluido**. Ele so cresce.
 */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { Card, CardChoice, CardRating, ReviewLog, Subject } from '../domain/types.ts';
import {
  basicCardFields,
  buildReviewQueue,
  cardKey,
  countIntroducedToday,
  gradeCard,
  missingSubjectNames,
  newCardState,
  normalizeCardText,
  planTsvImport,
  queueCounts,
  toTsv,
} from '../domain/cards/index.ts';
import type { QueueCounts, TsvFlavor, TsvImportPlan, TsvRow } from '../domain/cards/index.ts';
import { DEFAULT_CARD_RETENTION, DEFAULT_NEW_PER_DAY } from '../domain/cards/settings.ts';
import { nextOrder, suggestColor, normalizeName } from '../domain/subjects.ts';
import { startOfDay } from '../domain/time.ts';
import { dueCutoff, postponedDue } from '../domain/cards/queue.ts';

/** Cartoes ativos, do mais novo para o mais antigo. */
export async function listCards(): Promise<Card[]> {
  const all = await db.cards.toArray();

  return all.filter((card) => card.deletedAt === null).sort((a, b) => b.createdAt - a.createdAt);
}

/** Cartoes ativos de uma materia (ou de "sem materia", com `null`). */
export async function listCardsBySubject(subjectId: string | null): Promise<Card[]> {
  const all = await listCards();
  return all.filter((card) => card.subjectId === subjectId);
}

export async function getCard(id: string): Promise<Card | undefined> {
  const card = await db.cards.get(id);
  return card && card.deletedAt === null ? card : undefined;
}

export interface CardInput {
  subjectId: string | null;
  front: string;
  back: string;
  /** Preenchidos so no cartao de multipla escolha. */
  choices?: CardChoice[];
  correctChoiceId?: string | null;
  shuffleChoices?: boolean;
  explanation?: string;
}

/** Os campos de tipo de um cartao, a partir do que a tela mandou. */
function kindFields(input: CardInput) {
  const choices = input.choices ?? [];

  if (choices.length === 0 || !input.correctChoiceId) {
    return { ...basicCardFields(), explanation: normalizeCardText(input.explanation ?? '') };
  }

  return {
    kind: 'choice' as const,
    choices,
    correctChoiceId: input.correctChoiceId,
    shuffleChoices: input.shuffleChoices ?? true,
    explanation: normalizeCardText(input.explanation ?? ''),
  };
}

/** Cria um cartao. Ele nasce vencendo na hora, pronto para a proxima sessao. */
export async function createCard(input: CardInput): Promise<string> {
  const timestamp = now();
  const id = createId();

  await db.cards.add({
    id,
    subjectId: input.subjectId,
    front: normalizeCardText(input.front),
    back: normalizeCardText(input.back),
    ...kindFields(input),
    ...newCardState(timestamp),
    suspendedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  });

  return id;
}

/**
 * Muda o texto, a materia ou as alternativas de um cartao. O estado do FSRS
 * nao e tocado: corrigir um erro de digitacao nao pode jogar meses de revisao
 * no lixo.
 */
export async function updateCard(id: string, changes: Partial<CardInput>): Promise<void> {
  const patch: Partial<Card> = { updatedAt: now() };

  if (changes.front !== undefined) patch.front = normalizeCardText(changes.front);
  if (changes.back !== undefined) patch.back = normalizeCardText(changes.back);
  if (changes.subjectId !== undefined) patch.subjectId = changes.subjectId;

  // O tipo so e mexido quando a tela manda alternativas - e ela sempre manda
  // as duas coisas juntas, porque o formulario conhece o cartao inteiro.
  if (changes.choices !== undefined || changes.correctChoiceId !== undefined) {
    Object.assign(
      patch,
      kindFields({
        subjectId: changes.subjectId ?? null,
        front: changes.front ?? '',
        back: changes.back ?? '',
        choices: changes.choices ?? [],
        correctChoiceId: changes.correctChoiceId ?? null,
        shuffleChoices: changes.shuffleChoices ?? true,
        explanation: changes.explanation ?? '',
      }),
    );
  } else if (changes.explanation !== undefined) {
    patch.explanation = normalizeCardText(changes.explanation);
  }

  await db.cards.update(id, patch);
}

/**
 * Empurra o cartao para amanha, sem resposta nenhuma.
 *
 * O estado do FSRS fica exatamente como estava: nao houve revisao, so um "hoje
 * nao". Por isso nada e gravado no historico - inventar uma resposta ali
 * estragaria a conta de cartoes novos do dia e os pesos de um dia.
 */
export async function postponeCard(id: string): Promise<void> {
  const timestamp = now();

  await db.cards.update(id, { due: postponedDue(timestamp), updatedAt: timestamp });
}

/** Tira o cartao das revisoes ate ele ser reativado na lista. */
export async function suspendCard(id: string): Promise<void> {
  const timestamp = now();

  await db.cards.update(id, { suspendedAt: timestamp, updatedAt: timestamp });
}

export async function resumeCard(id: string): Promise<void> {
  await db.cards.update(id, { suspendedAt: null, updatedAt: now() });
}

/** Exclusao mole, como no resto do app: da para desfazer. */
export async function deleteCard(id: string): Promise<void> {
  const timestamp = now();
  await db.cards.update(id, { deletedAt: timestamp, updatedAt: timestamp });
}

export async function restoreCard(id: string): Promise<void> {
  await db.cards.update(id, { deletedAt: null, updatedAt: now() });
}

export interface AnswerInput {
  card: Card;
  rating: CardRating;
  targetRetention?: number;
}

/**
 * Grava a resposta de um cartao: o novo vencimento no cartao e uma linha no
 * historico, de uma vez.
 *
 * Devolve o cartao como ele ficou, que e o que a sessao usa para mostrar o
 * proximo vencimento sem reler o banco.
 */
export async function answerCard(input: AnswerInput): Promise<Card> {
  const timestamp = now();

  const { next, entry } = gradeCard({
    id: input.card.id,
    state: {
      due: input.card.due,
      stability: input.card.stability,
      difficulty: input.card.difficulty,
      elapsed_days: input.card.elapsed_days,
      scheduled_days: input.card.scheduled_days,
      learning_steps: input.card.learning_steps,
      reps: input.card.reps,
      lapses: input.card.lapses,
      state: input.card.state,
      last_review: input.card.last_review,
    },
    rating: input.rating,
    now: timestamp,
    targetRetention: input.targetRetention ?? DEFAULT_CARD_RETENTION,
  });

  const updated: Card = {
    ...input.card,
    ...next,
    updatedAt: timestamp,
  };

  const log: ReviewLog = {
    id: createId(),
    cardId: input.card.id,
    ...entry,
    // O historico so cresce: ele nasce com `updatedAt` igual ao `createdAt` e
    // nunca mais e tocado.
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };

  await db.transaction('rw', [db.cards, db.reviewLogs], async () => {
    await db.cards.put(updated);
    await db.reviewLogs.add(log);
  });

  return updated;
}

/** Respostas dadas no dia de `ts`. */
export async function listLogsOfDay(ts: number): Promise<ReviewLog[]> {
  return db.reviewLogs
    .where('reviewedAt')
    .between(startOfDay(ts), dueCutoff(ts), true, false)
    .toArray();
}

export interface CardQueue {
  /** A fila do dia, na ordem em que os cartoes aparecem. */
  cards: Card[];
  counts: QueueCounts;
}

/** Monta a fila do dia: o que esta vencido mais os novos que cabem. */
export async function buildQueue(options: { now: number; newPerDay?: number }): Promise<CardQueue> {
  const [cards, logs] = await Promise.all([db.cards.toArray(), listLogsOfDay(options.now)]);

  const input = {
    cards,
    now: options.now,
    newPerDay: options.newPerDay ?? DEFAULT_NEW_PER_DAY,
    introducedToday: countIntroducedToday(logs, options.now),
  };

  return { cards: buildReviewQueue(input), counts: queueCounts(input) };
}

// ------------------------------------------------------------------- TSV

/** O arquivo TSV com todos os cartoes ativos. */
export async function exportCardsTsv(flavor: TsvFlavor = 'studyflow'): Promise<string> {
  const [cards, subjects] = await Promise.all([db.cards.toArray(), db.subjects.toArray()]);
  const names = new Map(subjects.map((subject) => [subject.id, subject.name]));

  return toTsv(cards, names, flavor);
}

export interface TsvPreview {
  plan: TsvImportPlan;
  /** Materias que a importacao vai criar, na grafia do arquivo. */
  newSubjects: string[];
}

/**
 * O que a importacao vai fazer, sem gravar nada - e o que a tela mostra antes
 * de pedir a confirmacao. A conta e refeita na hora de gravar, dentro da
 * transacao: entre a previa e o "Importar" o banco pode ter mudado.
 */
export async function previewCardsTsv(rows: readonly TsvRow[]): Promise<TsvPreview> {
  const [cards, subjects] = await Promise.all([db.cards.toArray(), db.subjects.toArray()]);
  const newSubjects = missingSubjectNames(rows, subjects);

  // A previa supoe as materias novas ja criadas, para nenhuma linha aparecer
  // como "materia nao existe" num arquivo que vai funcionar.
  const pretend = newSubjects.map((name, index) => ({
    id: `novo-${index}`,
    name,
    deletedAt: null,
  }));

  return {
    plan: planTsvImport({ rows, cards, subjects: [...subjects, ...pretend] }),
    newSubjects,
  };
}

export interface TsvImportSummary {
  created: number;
  updated: number;
  /** Materias criadas automaticamente pela terceira coluna. */
  subjects: number;
  /** Linhas que repetiam outra linha do mesmo arquivo. */
  duplicates: number;
  /** Cartoes que ja existiam exatamente assim. */
  unchanged: number;
}

/**
 * Grava a importacao de um arquivo TSV, numa transacao so.
 *
 * As materias que faltam sao criadas **antes** do plano, para que toda linha
 * encontre a materia dela e nenhuma fique de fora. Cartao que ja existe com a
 * mesma frente na mesma materia so tem o verso atualizado - o estado do FSRS
 * continua o que era, que e o que permite reimportar o glossario corrigido sem
 * perder o historico de revisoes.
 */
export async function importCardsTsv(rows: readonly TsvRow[]): Promise<TsvImportSummary> {
  const timestamp = now();

  return db.transaction('rw', [db.cards, db.subjects], async () => {
    const allSubjects = await db.subjects.toArray();

    // 1. As materias citadas no arquivo que ainda nao existem.
    const missing = missingSubjectNames(rows, allSubjects);
    const created: Subject[] = [];
    let order = nextOrder(allSubjects.filter((subject) => subject.deletedAt === null));

    for (const name of missing) {
      const subject: Subject = {
        id: createId(),
        name: normalizeName(name),
        color: suggestColor([...allSubjects, ...created]),
        order,
        archivedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };

      created.push(subject);
      order += 1;
    }

    if (created.length > 0) await db.subjects.bulkAdd(created);

    // 2. O plano, agora que toda materia existe.
    const cards = await db.cards.toArray();
    const plan = planTsvImport({
      rows,
      cards,
      subjects: [...allSubjects, ...created],
    });

    const newCards: Card[] = plan.created.map((item) => ({
      id: createId(),
      subjectId: item.subjectId,
      front: item.front,
      back: item.back,
      kind: item.kind,
      choices: item.choices,
      correctChoiceId: item.correctChoiceId,
      shuffleChoices: item.shuffleChoices,
      explanation: item.explanation,
      ...newCardState(timestamp),
      suspendedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    }));

    if (newCards.length > 0) await db.cards.bulkAdd(newCards);

    for (const change of plan.updated) {
      await db.cards.update(change.id, {
        back: change.back,
        kind: change.kind,
        choices: change.choices,
        correctChoiceId: change.correctChoiceId,
        shuffleChoices: change.shuffleChoices,
        explanation: change.explanation,
        updatedAt: timestamp,
      });
    }

    return {
      created: newCards.length,
      updated: plan.updated.length,
      subjects: created.length,
      duplicates: plan.duplicates,
      unchanged: plan.unchanged,
    };
  });
}

/** Quantos cartoes ativos tem cada materia (chave `null` = sem materia). */
export async function countCardsBySubject(): Promise<Map<string | null, number>> {
  const cards = await db.cards.toArray();
  const counts = new Map<string | null, number>();

  for (const card of cards) {
    if (card.deletedAt !== null) continue;
    counts.set(card.subjectId, (counts.get(card.subjectId) ?? 0) + 1);
  }

  return counts;
}

/** Chave de deduplicacao, para a tela avisar que o cartao ja existe. */
export async function findCardByFront(
  subjectId: string | null,
  front: string,
): Promise<Card | undefined> {
  const key = cardKey(subjectId, front);
  const cards = await db.cards.toArray();

  return cards.find(
    (card) => card.deletedAt === null && cardKey(card.subjectId, card.front) === key,
  );
}
