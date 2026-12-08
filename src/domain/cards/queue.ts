/**
 * A fila de cartoes do dia: o que esta vencido mais os cartoes novos que cabem
 * no limite diario. Funcoes puras - a tela e o banco so entregam os registros.
 *
 * "Vencido hoje" quer dizer vencimento antes da meia-noite que fecha o dia, e
 * nao antes deste instante: um cartao marcado para hoje as 23h aparece na
 * sessao da manha. E a mesma regra das revisoes agendadas (`db/reviews.ts`).
 */
import { shiftDay, startOfDay } from '../time.ts';
import { CARD_NEW } from '../types.ts';
import type { CardState } from '../types.ts';

/** O que a fila precisa saber de um cartao. */
export interface QueueCard {
  id: string;
  due: number;
  state: CardState;
  createdAt: number;
  deletedAt: number | null;
  /** Cartao fora das revisoes ate ser reativado. */
  suspendedAt: number | null;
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
  const dayStart = startOfDay(now);
  const dayEnd = dueCutoff(now);
  const ids = new Set<string>();

  for (const log of logs) {
    if (log.state !== CARD_NEW) continue;
    if (log.reviewedAt < dayStart || log.reviewedAt >= dayEnd) continue;
    ids.add(log.cardId);
  }

  return ids.size;
}

export interface QueueInput<T extends QueueCard> {
  cards: readonly T[];
  now: number;
  /** Limite de cartoes novos por dia (dos Ajustes). */
  newPerDay: number;
  /** Quantos novos ja entraram hoje. */
  introducedToday: number;
}

/** Quantos cartoes novos ainda cabem hoje. */
export function newCardsRoom(newPerDay: number, introducedToday: number): number {
  return Math.max(0, newPerDay - introducedToday);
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
  const due = input.cards
    .filter((card) => isCardDue(card, input.now))
    .sort((a, b) => a.due - b.due || a.createdAt - b.createdAt);

  const fresh = input.cards
    .filter((card) => isCardNew(card, input.now))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    .slice(0, newCardsRoom(input.newPerDay, input.introducedToday));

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

/** A conta da fila, sem montar a fila. */
export function queueCounts<T extends QueueCard>(input: QueueInput<T>): QueueCounts {
  const due = input.cards.filter((card) => isCardDue(card, input.now)).length;
  const freshAll = input.cards.filter((card) => isCardNew(card, input.now)).length;
  const room = newCardsRoom(input.newPerDay, input.introducedToday);
  const fresh = Math.min(freshAll, room);

  return { due, fresh, total: due + fresh, held: freshAll - fresh };
}

/** Quantos cartoes existem (o numero que a tela da materia mostra). */
export function countActiveCards(cards: readonly { deletedAt: number | null }[]): number {
  return cards.filter((card) => card.deletedAt === null).length;
}
