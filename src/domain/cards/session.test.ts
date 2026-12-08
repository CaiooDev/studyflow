import { describe, expect, it } from 'vitest';
import {
  answerCard,
  currentCardId,
  dropCard,
  isSessionDone,
  revealAnswer,
  skipCard,
  startSession,
} from './session.ts';

describe('startSession', () => {
  it('comeca com a fila dada e o verso escondido', () => {
    const session = startSession(['a', 'b']);

    expect(session.queue).toEqual(['a', 'b']);
    expect(session.revealed).toBe(false);
    expect(currentCardId(session)).toBe('a');
    expect(isSessionDone(session)).toBe(false);
  });

  it('fila vazia ja nasce terminada', () => {
    const session = startSession([]);

    expect(isSessionDone(session)).toBe(true);
    expect(currentCardId(session)).toBeNull();
  });

  it('nao guarda a lista de fora: mexer nela depois nao muda a sessao', () => {
    const ids = ['a', 'b'];
    const session = startSession(ids);
    ids.push('c');

    expect(session.queue).toEqual(['a', 'b']);
  });
});

describe('revealAnswer', () => {
  it('mostra o verso e repetir nao muda nada', () => {
    const once = revealAnswer(startSession(['a']));
    expect(once.revealed).toBe(true);
    expect(revealAnswer(once)).toBe(once);
  });

  it('nao revela nada com a fila vazia', () => {
    const done = startSession([]);
    expect(revealAnswer(done)).toBe(done);
  });
});

describe('answerCard', () => {
  it('"lembrei" tira o cartao da fila e conta como lembrado', () => {
    const session = answerCard(revealAnswer(startSession(['a', 'b'])), 3);

    expect(session.queue).toEqual(['b']);
    expect(session.revealed).toBe(false);
    expect(session.reviewed).toBe(1);
    expect(session.recalled).toBe(1);
    expect(session.answers).toBe(1);
  });

  it('"errei" devolve o cartao para o fim da fila', () => {
    const session = answerCard(revealAnswer(startSession(['a', 'b', 'c'])), 1);

    expect(session.queue).toEqual(['b', 'c', 'a']);
    expect(session.reviewed).toBe(0);
    expect(session.lapsed).toEqual(['a']);
    expect(session.answers).toBe(1);
    expect(isSessionDone(session)).toBe(false);
  });

  it('cartao errado volta sozinho na fila e so sai quando for lembrado', () => {
    let session = startSession(['a']);

    session = answerCard(revealAnswer(session), 1);
    expect(session.queue).toEqual(['a']);
    expect(isSessionDone(session)).toBe(false);

    session = answerCard(revealAnswer(session), 3);
    expect(isSessionDone(session)).toBe(true);
  });

  it('nao conta como lembrado quem errou antes', () => {
    let session = startSession(['a', 'b']);

    session = answerCard(revealAnswer(session), 1); // errou "a"
    session = answerCard(revealAnswer(session), 3); // lembrou "b"
    session = answerCard(revealAnswer(session), 3); // "a" de volta, agora acertou

    expect(isSessionDone(session)).toBe(true);
    expect(session.reviewed).toBe(2);
    expect(session.recalled).toBe(1);
    expect(session.answers).toBe(3);
  });

  it('errar duas vezes o mesmo cartao nao o marca duas vezes', () => {
    let session = startSession(['a']);
    session = answerCard(revealAnswer(session), 1);
    session = answerCard(revealAnswer(session), 1);

    expect(session.lapsed).toEqual(['a']);
    expect(session.answers).toBe(2);
  });

  it('"dificil" e "facil" tambem tiram o cartao da fila', () => {
    expect(answerCard(startSession(['a']), 2).queue).toEqual([]);
    expect(answerCard(startSession(['a']), 4).queue).toEqual([]);
  });

  it('responder com a fila vazia nao faz nada', () => {
    const done = startSession([]);
    expect(answerCard(done, 3)).toBe(done);
  });
});

describe('dropCard', () => {
  it('tira o cartao excluido da fila sem contar resposta', () => {
    const session = dropCard(startSession(['a', 'b']), 'a');

    expect(session.queue).toEqual(['b']);
    expect(session.reviewed).toBe(0);
    expect(session.answers).toBe(0);
    expect(session.revealed).toBe(false);
  });

  it('tira o cartao de qualquer posicao e ignora quem nao esta na fila', () => {
    const session = startSession(['a', 'b', 'c']);

    expect(dropCard(session, 'b').queue).toEqual(['a', 'c']);
    expect(dropCard(session, 'z')).toBe(session);
  });

  it('esconde o verso quando quem saiu era o cartao da vez', () => {
    const revealed = revealAnswer(startSession(['a', 'b']));

    expect(dropCard(revealed, 'a').revealed).toBe(false);
    expect(dropCard(revealed, 'b').revealed).toBe(true);
  });
});

describe('skipCard', () => {
  it('manda o cartao para o fim da fila sem responder nada', () => {
    const session = skipCard(startSession(['a', 'b', 'c']));

    expect(session.queue).toEqual(['b', 'c', 'a']);
    expect(session.reviewed).toBe(0);
    expect(session.answers).toBe(0);
    expect(session.lapsed).toEqual([]);
    expect(session.skipped).toBe(1);
  });

  it('esconde o verso de novo', () => {
    const session = skipCard(revealAnswer(startSession(['a', 'b'])));

    expect(session.revealed).toBe(false);
  });

  it('pular nao marca o cartao como errado', () => {
    // Pulado e depois acertado conta como lembrado: nao houve erro nenhum.
    const session = answerCard(skipCard(startSession(['a', 'b'])), 3);

    expect(session.recalled).toBe(1);
  });

  it('com um cartao so, pular devolve o mesmo cartao', () => {
    const session = skipCard(startSession(['a']));

    expect(currentCardId(session)).toBe('a');
    expect(isSessionDone(session)).toBe(false);
  });

  it('fila vazia nao muda', () => {
    const session = startSession([]);

    expect(skipCard(session)).toBe(session);
  });
});
