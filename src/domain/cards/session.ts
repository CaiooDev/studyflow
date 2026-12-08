/**
 * A sessao de revisao, como maquina de estados pura: a fila, o cartao da vez,
 * se o verso esta a mostra e o que cada resposta faz com a fila.
 *
 * A tela nao decide nada disso - ela desenha o estado e chama estas funcoes.
 * Por isso o "errei devolve o cartao para o fim da fila" pode ser testado sem
 * React, sem banco e sem relogio.
 *
 * O estado e sempre um objeto novo (nada e alterado no lugar), que e como o
 * React espera receber as coisas.
 */
import type { CardRating } from '../types.ts';

export interface ReviewSession {
  /** Ids ainda por responder, na ordem. O primeiro e o cartao da vez. */
  queue: string[];
  /** Se o verso do cartao da vez esta visivel. */
  revealed: boolean;
  /** Quantos cartoes sairam da fila (cada cartao conta uma vez). */
  reviewed: number;
  /** Quantos sairam da fila sem nenhum erro no caminho. */
  recalled: number;
  /** Quantas respostas foram dadas, contando as repetidas. */
  answers: number;
  /** Ids que erraram alguma vez nesta sessao. */
  lapsed: string[];
  /** Quantas vezes algum cartao foi pulado. */
  skipped: number;
}

/** Comeca a sessao com a fila do dia. */
export function startSession(ids: readonly string[]): ReviewSession {
  return {
    queue: [...ids],
    revealed: false,
    reviewed: 0,
    recalled: 0,
    answers: 0,
    lapsed: [],
    skipped: 0,
  };
}

/** O cartao da vez, ou null quando a fila acabou. */
export function currentCardId(session: ReviewSession): string | null {
  return session.queue[0] ?? null;
}

export function isSessionDone(session: ReviewSession): boolean {
  return session.queue.length === 0;
}

/** Mostra o verso. Chamar duas vezes nao muda nada. */
export function revealAnswer(session: ReviewSession): ReviewSession {
  if (session.revealed || isSessionDone(session)) return session;

  return { ...session, revealed: true };
}

/**
 * Registra a resposta do cartao da vez.
 *
 * "Errei" (nota 1) **nao** tira o cartao da fila: ele vai para o fim e volta a
 * aparecer ainda nesta sessao, que e o reaprendizado do Anki. Qualquer outra
 * nota tira o cartao da fila; ele volta no dia que o FSRS marcou.
 *
 * "Lembrados" conta so quem saiu da fila sem ter errado nenhuma vez - senao um
 * cartao errado tres vezes e acertado no fim apareceria no resumo como
 * lembrado, o que nao seria verdade.
 */
export function answerCard(session: ReviewSession, rating: CardRating): ReviewSession {
  const id = currentCardId(session);
  if (id === null) return session;

  const answers = session.answers + 1;

  if (rating === 1) {
    const [, ...rest] = session.queue;

    return {
      ...session,
      queue: [...rest, id],
      revealed: false,
      answers,
      lapsed: session.lapsed.includes(id) ? session.lapsed : [...session.lapsed, id],
    };
  }

  const [, ...rest] = session.queue;
  const clean = !session.lapsed.includes(id);

  return {
    ...session,
    queue: rest,
    revealed: false,
    reviewed: session.reviewed + 1,
    recalled: clean ? session.recalled + 1 : session.recalled,
    answers,
    lapsed: session.lapsed,
  };
}

/**
 * Manda o cartao da vez para o fim da fila, sem nota nenhuma.
 *
 * Pular nao e responder: nada e gravado, o FSRS nao fica sabendo e o cartao
 * volta ainda nesta sessao. E para o cartao que pegou a pessoa num mau
 * momento - no meio do onibus, sem conseguir pensar - e nao para o que ela
 * nao quer ver hoje; esse e o "adiar para amanha".
 *
 * Com um cartao so na fila, pular devolve o mesmo cartao: e o certo, porque a
 * fila realmente nao tem outro.
 */
export function skipCard(session: ReviewSession): ReviewSession {
  const id = currentCardId(session);
  if (id === null) return session;

  const [, ...rest] = session.queue;

  return {
    ...session,
    queue: [...rest, id],
    revealed: false,
    skipped: session.skipped + 1,
  };
}

/**
 * Tira um cartao da sessao sem resposta nenhuma - e o que acontece quando a
 * pessoa exclui, adia ou suspende o cartao no meio da revisao.
 */
export function dropCard(session: ReviewSession, id: string): ReviewSession {
  if (!session.queue.includes(id)) return session;

  const queue = session.queue.filter((item) => item !== id);

  return {
    ...session,
    queue,
    revealed: session.queue[0] === id ? false : session.revealed,
  };
}
