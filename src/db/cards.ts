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
import { ensureDefaultDeck } from './decks.ts';
import { createId, now } from './ids.ts';
import type { Card, CardChoice, CardRating, Deck, ReviewLog } from '../domain/types.ts';
import {
  basicCardFields,
  buildReviewQueue,
  countIntroducedByDeck,
  gradeCard,
  missingDeckNames,
  newCardState,
  normalizeCardText,
  planTsvImport,
  queueCounts,
  queueCountsByDeck,
  toTsv,
} from '../domain/cards/index.ts';
import type { QueueCounts, TsvFlavor, TsvImportPlan, TsvRow } from '../domain/cards/index.ts';
import { DEFAULT_CARD_RETENTION } from '../domain/cards/settings.ts';
import {
  DEFAULT_DECK_NAME,
  findDeckByName,
  normalizeDeckName,
  suggestDeckColor,
} from '../domain/decks.ts';
import { clampNewPerDay, DEFAULT_NEW_PER_DAY } from '../domain/cards/settings.ts';
import { nextOrder } from '../domain/subjects.ts';
import { startOfDay } from '../domain/time.ts';
import { dueCutoff, postponedDue } from '../domain/cards/queue.ts';

/** Cartoes ativos, do mais novo para o mais antigo. */
export async function listCards(): Promise<Card[]> {
  const all = await db.cards.toArray();

  return all.filter((card) => card.deletedAt === null).sort((a, b) => b.createdAt - a.createdAt);
}

/** Cartoes ativos de um baralho, do mais novo para o mais antigo. */
export async function listCardsByDeck(deckId: string): Promise<Card[]> {
  const cards = await db.cards.where('deckId').equals(deckId).toArray();

  return cards.filter((card) => card.deletedAt === null).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getCard(id: string): Promise<Card | undefined> {
  const card = await db.cards.get(id);
  return card && card.deletedAt === null ? card : undefined;
}

export interface CardInput {
  deckId: string;
  front: string;
  back: string;
  /** Preenchidos so no cartao de multipla escolha. */
  choices?: CardChoice[];
  correctChoiceId?: string | null;
  shuffleChoices?: boolean;
  explanation?: string;
  /** Cria tambem o cartao invertido (verso na frente), ligado a este. */
  withReverse?: boolean;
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

/**
 * Cria um cartao. Ele nasce vencendo na hora, pronto para a proxima sessao.
 *
 * Com `withReverse`, nasce tambem o cartao invertido (o verso na frente),
 * ligado a este pelo `pairId`. Sao **dois cartoes de verdade**, cada um com o
 * seu estado de FSRS: saber ingles->portugues nao e saber o contrario, e um
 * agendamento so faria o app marcar a revisao errada para os dois. So faz
 * sentido em cartao de frente e verso - inverter uma multipla escolha nao quer
 * dizer nada, e por isso a chave nem aparece nesse tipo.
 */
export async function createCard(input: CardInput): Promise<string> {
  const timestamp = now();
  const id = createId();
  const front = normalizeCardText(input.front);
  const back = normalizeCardText(input.back);
  const kind = kindFields(input);
  const reverse = input.withReverse === true && kind.kind === 'basic';
  const pairId = reverse ? createId() : null;

  const base = {
    deckId: input.deckId,
    ...kind,
    suspendedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };

  await db.transaction('rw', db.cards, async () => {
    await db.cards.add({
      ...base,
      id,
      front,
      back,
      ...newCardState(timestamp),
      pairId,
    });

    if (!reverse) return;

    await db.cards.add({
      ...base,
      id: createId(),
      front: back,
      back: front,
      ...newCardState(timestamp),
      pairId,
    });
  });

  return id;
}

/** O cartao invertido deste, se existir. */
export async function findPairedCard(card: Card): Promise<Card | undefined> {
  if (card.pairId === null) return undefined;

  // `pairId` nao e indexado (ele e null na maioria dos cartoes, e o IndexedDB
  // nao indexa null), entao a busca e em memoria - e a tabela e pequena.
  const all = await db.cards.toArray();

  return all.find(
    (other) => other.id !== card.id && other.pairId === card.pairId && other.deletedAt === null,
  );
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
  if (changes.deckId !== undefined) patch.deckId = changes.deckId;

  // O tipo so e mexido quando a tela manda alternativas - e ela sempre manda
  // as duas coisas juntas, porque o formulario conhece o cartao inteiro.
  if (changes.choices !== undefined || changes.correctChoiceId !== undefined) {
    Object.assign(
      patch,
      kindFields({
        deckId: changes.deckId ?? '',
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

export interface QueueOptions {
  now: number;
  /**
   * Quais baralhos revisar. Ausente = todos, que e o "Revisar tudo" - e nele
   * os limites de novos se somam, porque cada baralho gasta o seu.
   */
  deckIds?: readonly string[];
}

/** Os baralhos em jogo, com o limite de cada um. */
async function scopedDecks(deckIds?: readonly string[]): Promise<Deck[]> {
  const all = await db.decks.toArray();
  const active = all.filter((deck) => deck.deletedAt === null);

  if (deckIds === undefined) return active;

  const wanted = new Set(deckIds);
  return active.filter((deck) => wanted.has(deck.id));
}

/** Monta a fila do dia: o que esta vencido mais os novos que cabem. */
export async function buildQueue(options: QueueOptions): Promise<CardQueue> {
  const [cards, decks, logs] = await Promise.all([
    db.cards.toArray(),
    scopedDecks(options.deckIds),
    listLogsOfDay(options.now),
  ]);

  const input = {
    cards,
    now: options.now,
    decks: decks.map((deck) => ({ id: deck.id, newPerDay: deck.newPerDay })),
    introducedByDeck: countIntroducedByDeck(logs, cards, options.now),
  };

  return { cards: buildReviewQueue(input), counts: queueCounts(input) };
}

export interface DeckOverview {
  deck: Deck;
  counts: QueueCounts;
  /** Quantos cartoes ativos o baralho tem, vencidos ou nao. */
  cards: number;
}

export interface DecksOverview {
  decks: DeckOverview[];
  /** A soma de todos: e o numero do "Revisar tudo". */
  total: QueueCounts;
}

/**
 * O que a aba Revisar mostra: cada baralho com o seu "X para hoje", e a soma.
 *
 * Sai de uma leitura so das duas tabelas, e nao de uma consulta por baralho:
 * sao poucos registros, e varias consultas em paralelo num IndexedDB de celular
 * custam mais que varrer o que ja esta na memoria.
 */
export async function buildDecksOverview(now: number): Promise<DecksOverview> {
  const [cards, decks, logs] = await Promise.all([
    db.cards.toArray(),
    scopedDecks(),
    listLogsOfDay(now),
  ]);

  const input = {
    cards,
    now,
    decks: decks.map((deck) => ({ id: deck.id, newPerDay: deck.newPerDay })),
    introducedByDeck: countIntroducedByDeck(logs, cards, now),
  };

  const byDeck = queueCountsByDeck(input);

  const totals = new Map<string, number>();
  for (const card of cards) {
    if (card.deletedAt !== null) continue;
    totals.set(card.deckId, (totals.get(card.deckId) ?? 0) + 1);
  }

  return {
    decks: decks.map((deck) => ({
      deck,
      counts: byDeck.get(deck.id) ?? { due: 0, fresh: 0, total: 0, held: 0 },
      cards: totals.get(deck.id) ?? 0,
    })),
    total: queueCounts(input),
  };
}

// ------------------------------------------------------------------- TSV

/** Os nomes dos baralhos, para a coluna do arquivo. */
async function deckNames(): Promise<Map<string, string>> {
  const decks = await db.decks.toArray();
  return new Map(decks.map((deck) => [deck.id, deck.name]));
}

/**
 * O arquivo TSV dos cartoes ativos: de um baralho, ou de todos.
 *
 * Exportar um baralho so e o que permite levar "Inglês" para outro aparelho
 * sem arrastar o resto do estudo junto.
 */
export async function exportCardsTsv(
  flavor: TsvFlavor = 'studyflow',
  deckId?: string,
): Promise<string> {
  const [cards, names] = await Promise.all([db.cards.toArray(), deckNames()]);
  const chosen = deckId === undefined ? cards : cards.filter((card) => card.deckId === deckId);

  return toTsv(chosen, names, flavor);
}

export interface TsvPreview {
  plan: TsvImportPlan;
  /** Baralhos que a importacao vai criar, na grafia do arquivo. */
  newDecks: string[];
}

/** Id de mentira do baralho padrao, so para a previa fechar a conta. */
const PRETEND_DEFAULT = 'novo-padrao';

/**
 * O que a importacao vai fazer, sem gravar nada - e o que a tela mostra antes
 * de pedir a confirmacao. A conta e refeita na hora de gravar, dentro da
 * transacao: entre a previa e o "Importar" o banco pode ter mudado.
 */
export async function previewCardsTsv(rows: readonly TsvRow[]): Promise<TsvPreview> {
  const [cards, decks] = await Promise.all([db.cards.toArray(), db.decks.toArray()]);
  const newDecks = missingDeckNames(rows, decks);

  // A previa supoe os baralhos novos ja criados, para nenhuma linha aparecer
  // como "baralho nao existe" num arquivo que vai funcionar.
  const pretend = newDecks.map((name, index) => ({
    id: `novo-${index}`,
    name,
    deletedAt: null,
  }));

  const fallback = defaultDeckForPreview(decks);

  return {
    plan: planTsvImport({
      rows,
      cards,
      decks: [...decks, ...pretend],
      defaultDeckId: fallback,
    }),
    newDecks: [
      ...newDecks,
      // O "Geral" tambem e um baralho que a importacao pode criar.
      ...(fallback === PRETEND_DEFAULT ? [DEFAULT_DECK_NAME] : []),
    ],
  };
}

/** Qual baralho a previa usa para as linhas sem nome na coluna. */
function defaultDeckForPreview(decks: readonly Deck[]): string {
  const existing = findDeckByName(decks, DEFAULT_DECK_NAME);
  return existing?.id ?? PRETEND_DEFAULT;
}

export interface TsvImportSummary {
  created: number;
  updated: number;
  /** Baralhos criados automaticamente pela terceira coluna. */
  decks: number;
  /** Linhas que repetiam outra linha do mesmo arquivo. */
  duplicates: number;
  /** Cartoes que ja existiam exatamente assim. */
  unchanged: number;
}

/**
 * Grava a importacao de um arquivo TSV, numa transacao so.
 *
 * Os baralhos que faltam sao criados **antes** do plano, para que toda linha
 * encontre o baralho dela e nenhuma fique de fora. Cartao que ja existe com a
 * mesma frente no mesmo baralho so tem o verso atualizado - o estado do FSRS
 * continua o que era, que e o que permite reimportar o glossario corrigido sem
 * perder o historico de revisoes.
 */
export async function importCardsTsv(rows: readonly TsvRow[]): Promise<TsvImportSummary> {
  const timestamp = now();

  // Fora da transacao: `ensureDefaultDeck` abre a sua, e transacao dentro de
  // transacao no Dexie trava a gravacao.
  const needsDefault = rows.some((row) => row.deckName === null);
  const defaultDeckId = needsDefault ? await ensureDefaultDeck() : '';

  return db.transaction('rw', [db.cards, db.decks], async () => {
    const allDecks = await db.decks.toArray();

    // 1. Os baralhos citados no arquivo que ainda nao existem.
    const missing = missingDeckNames(rows, allDecks);
    const created: Deck[] = [];
    let order = nextOrder(allDecks.filter((deck) => deck.deletedAt === null));

    for (const name of missing) {
      const deck: Deck = {
        id: createId(),
        name: normalizeDeckName(name),
        color: suggestDeckColor([...allDecks, ...created]),
        icon: '',
        subjectId: null,
        newPerDay: clampNewPerDay(DEFAULT_NEW_PER_DAY),
        order,
        language: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };

      created.push(deck);
      order += 1;
    }

    if (created.length > 0) await db.decks.bulkAdd(created);

    // 2. O plano, agora que todo baralho existe.
    const cards = await db.cards.toArray();
    const plan = planTsvImport({
      rows,
      cards,
      decks: [...allDecks, ...created],
      defaultDeckId,
    });

    const newCards: Card[] = plan.created.map((item) => ({
      id: createId(),
      deckId: item.deckId,
      front: item.front,
      back: item.back,
      kind: item.kind,
      choices: item.choices,
      correctChoiceId: item.correctChoiceId,
      shuffleChoices: item.shuffleChoices,
      explanation: item.explanation,
      ...newCardState(timestamp),
      suspendedAt: null,
      pairId: null,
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
      decks: created.length,
      duplicates: plan.duplicates,
      unchanged: plan.unchanged,
    };
  });
}
