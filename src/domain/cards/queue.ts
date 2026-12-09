/**
 * A fila de cartoes do dia: o que esta vencido mais os cartoes novos que cabem
 * no limite diario. Funcoes puras - a tela e o banco so entregam os registros.
 *
 * "Vencido hoje" quer dizer vencimento antes da meia-noite que fecha o dia, e
 * nao antes deste instante: um cartao marcado para hoje as 23h aparece na
 * sessao da manha. E a mesma regra das revisoes agendadas (`db/reviews.ts`).
 *
 * **O limite de cartoes novos e por baralho.** Quem chama diz quais baralhos
 * estao em jogo, e e isso que faz "revisar so o de Inglês" e "revisar tudo"
 * serem a mesma funcao: na primeira entra um baralho, na segunda entram todos,
 * e no segundo caso os limites se somam naturalmente, porque cada baralho gasta
 * o seu. Cartao de um baralho que nao esta na lista nao entra na fila nem na
 * conta.
 */
import { shiftDay, startOfDay } from '../time.ts';
import { CARD_NEW } from '../types.ts';
import type { CardState } from '../types.ts';

/** O que a fila precisa saber de um cartao. */
export interface QueueCard {
  id: string;
  deckId: string;
  due: number;
  state: CardState;
  createdAt: number;
  deletedAt: number | null;
  /** Cartao fora das revisoes ate ser reativado. */
  suspendedAt: number | null;
}

/** O que a fila precisa saber de um baralho. */
export interface DeckLimit {
  id: string;
  /** Limite de cartoes novos por dia deste baralho. */
  newPerDay: number;
}

/**
 * Cartao que pode entrar na fila: existe e nao esta suspenso.
 *
 * Suspender nao e excluir - o cartao continua na lista, com o historico e o
 * estado do FSRS inteiros. Ele so nao e sorteado para revisar.
 */
export function isCardActive(card: QueueCard): boolean {
  return card.deletedAt === null && card.suspendedAt === null;
}

/** O que a fila precisa saber de uma resposta ja dada. */
export interface QueueLog {
  cardId: string;
  reviewedAt: number;
  /** Estado do cartao **antes** daquela resposta. */
  state: CardState;
}

/** Fim do dia de `now`: a meia-noite seguinte. */
export function dueCutoff(now: number): number {
  return shiftDay(startOfDay(now), 1);
}

/** Cartao ativo, ja estudado alguma vez, com vencimento dentro do dia. */
export function isCardDue(card: QueueCard, now: number): boolean {
  return isCardActive(card) && card.state !== CARD_NEW && card.due < dueCutoff(now);
}

/**
 * Cartao que nunca foi respondido e ja pode entrar hoje.
 *
 * O vencimento entra na conta tambem no cartao novo, e nao so no vencido:
 * sem isso, adiar um cartao que ainda nao foi estudado nao faria nada - ele
 * voltaria na fila de hoje mesmo. Cartao novo nasce vencendo na hora, entao
 * a regra nao muda nada para quem nunca adiou nada.
 */
export function isCardNew(card: QueueCard, now: number): boolean {
  return isCardActive(card) && card.state === CARD_NEW && card.due < dueCutoff(now);
}

/**
 * Para quando o cartao e adiado: a meia-noite que comeca o dia seguinte.
 *
 * Adiar nao toca no estado do FSRS, so empurra o vencimento - o cartao volta
 * amanha exatamente como estava.
 */
export function postponedDue(now: number): number {
  // Mesma meia-noite que fecha o dia de hoje: vencer nela e vencer amanha.
  return dueCutoff(now);
}

/**
 * Quantos cartoes novos ja entraram no dia de `now`.
 *
 * Sai do historico, e nao de um contador guardado em algum canto: contador
 * precisaria ser zerado na virada do dia, e zerado em cada aparelho. O
 * historico ja responde a pergunta, e responde igual nos dois celulares depois
 * da sincronizacao. Um cartao novo e aquele cuja resposta pegou o cartao ainda
 * em estado "novo"; respostas repetidas do mesmo cartao contam uma vez.
 */
export function countIntroducedToday(logs: readonly QueueLog[], now: number): number {
  return introducedIds(logs, now).size;
}

/** Os ids dos cartoes que entraram hoje. */
function introducedIds(logs: readonly QueueLog[], now: number): Set<string> {
  const dayStart = startOfDay(now);
  const dayEnd = dueCutoff(now);
  const ids = new Set<string>();

  for (const log of logs) {
    if (log.state !== CARD_NEW) continue;
    if (log.reviewedAt < dayStart || log.reviewedAt >= dayEnd) continue;
    ids.add(log.cardId);
  }

  return ids;
}

/**
 * Quantos novos entraram hoje em cada baralho.
 *
 * A resposta vem do historico cruzado com os cartoes, porque o historico nao
 * guarda baralho: ele guarda o cartao, e o baralho e do cartao. Guardar o
 * baralho na resposta tambem significaria mentir sobre o passado no dia em que
 * o cartao mudasse de baralho.
 *
 * `cards` pode (e deve) incluir os excluidos: um cartao introduzido hoje e
 * excluido em seguida gastou a vaga do dia de todo jeito.
 */
export function countIntroducedByDeck(
  logs: readonly QueueLog[],
  cards: readonly QueueCard[],
  now: number,
): Map<string, number> {
  const deckOf = new Map(cards.map((card) => [card.id, card.deckId]));
  const counts = new Map<string, number>();

  for (const id of introducedIds(logs, now)) {
    const deckId = deckOf.get(id);
    if (deckId === undefined) continue;

    counts.set(deckId, (counts.get(deckId) ?? 0) + 1);
  }

  return counts;
}

export interface QueueInput<T extends QueueCard> {
  cards: readonly T[];
  now: number;
  /** Os baralhos em jogo, cada um com o seu limite de novos. */
  decks: readonly DeckLimit[];
  /** Quantos novos ja entraram hoje em cada baralho. */
  introducedByDeck: ReadonlyMap<string, number>;
}

/** Quantos cartoes novos ainda cabem hoje. */
export function newCardsRoom(newPerDay: number, introducedToday: number): number {
  return Math.max(0, newPerDay - introducedToday);
}

/** Quanta vaga de cartao novo cada baralho ainda tem hoje. */
function roomByDeck<T extends QueueCard>(input: QueueInput<T>): Map<string, number> {
  const room = new Map<string, number>();

  for (const deck of input.decks) {
    room.set(deck.id, newCardsRoom(deck.newPerDay, input.introducedByDeck.get(deck.id) ?? 0));
  }

  return room;
}

/** Os cartoes que pertencem aos baralhos em jogo. */
function inScope<T extends QueueCard>(input: QueueInput<T>): T[] {
  const ids = new Set(input.decks.map((deck) => deck.id));
  return input.cards.filter((card) => ids.has(card.deckId));
}

/**
 * A fila do dia, na ordem em que os cartoes aparecem: primeiro o que esta
 * vencido (do mais atrasado para o menos), depois os novos, na ordem em que
 * foram criados ou importados.
 *
 * O vencido vem antes de proposito: ele e o que esta sendo esquecido agora.
 * Cartao novo pode esperar amanha; cartao esquecido, nao.
 */
export function buildReviewQueue<T extends QueueCard>(input: QueueInput<T>): T[] {
  const scoped = inScope(input);

  const due = scoped
    .filter((card) => isCardDue(card, input.now))
    .sort((a, b) => a.due - b.due || a.createdAt - b.createdAt);

  const room = roomByDeck(input);
  const fresh: T[] = [];

  for (const card of scoped
    .filter((card) => isCardNew(card, input.now))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
    const left = room.get(card.deckId) ?? 0;
    if (left <= 0) continue;

    room.set(card.deckId, left - 1);
    fresh.push(card);
  }

  return [...due, ...fresh];
}

export interface QueueCounts {
  /** Cartoes vencidos, sem limite nenhum. */
  due: number;
  /** Cartoes novos que cabem no limite de hoje. */
  fresh: number;
  /** A soma: e o numero que a aba "Revisar" mostra. */
  total: number;
  /** Novos que existem e ficaram para outro dia, por causa do limite. */
  held: number;
}

const EMPTY_COUNTS: QueueCounts = { due: 0, fresh: 0, total: 0, held: 0 };

/** A conta de cada baralho, sem montar a fila. */
export function queueCountsByDeck<T extends QueueCard>(
  input: QueueInput<T>,
): Map<string, QueueCounts> {
  const room = roomByDeck(input);
  const counts = new Map<string, QueueCounts>();

  for (const deck of input.decks) counts.set(deck.id, { ...EMPTY_COUNTS });

  for (const card of inScope(input)) {
    const current = counts.get(card.deckId);
    if (current === undefined) continue;

    if (isCardDue(card, input.now)) {
      current.due += 1;
      continue;
    }

    if (!isCardNew(card, input.now)) continue;

    const left = room.get(card.deckId) ?? 0;

    if (left > 0) {
      room.set(card.deckId, left - 1);
      current.fresh += 1;
    } else {
      current.held += 1;
    }
  }

  for (const value of counts.values()) value.total = value.due + value.fresh;

  return counts;
}

/** A conta somada dos baralhos em jogo. */
export function queueCounts<T extends QueueCard>(input: QueueInput<T>): QueueCounts {
  const total = { ...EMPTY_COUNTS };

  for (const counts of queueCountsByDeck(input).values()) {
    total.due += counts.due;
    total.fresh += counts.fresh;
    total.held += counts.held;
  }

  total.total = total.due + total.fresh;

  return total;
}

/** Quantos cartoes existem (o numero que a tela do baralho mostra). */
export function countActiveCards(cards: readonly { deletedAt: number | null }[]): number {
  return cards.filter((card) => card.deletedAt === null).length;
}
