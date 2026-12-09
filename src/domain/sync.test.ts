import { describe, expect, it } from 'vitest';
import {
  cardToRow,
  lessonToRow,
  nextPullCursor,
  nextPushCursor,
  pickOutgoing,
  PULL_OVERLAP_MS,
  pullSince,
  questionLogToRow,
  REMOTE_TABLE,
  reviewLogToRow,
  rowToCard,
  rowToLesson,
  rowToQuestionLog,
  rowToReviewLog,
  rowToScheduledReview,
  rowToSession,
  rowToSubject,
  scheduledReviewToRow,
  serverStamp,
  sessionToRow,
  subjectToRow,
  SYNC_TABLES,
  deckToRow,
  rowToDeck,
} from './sync.ts';
import type {
  Card,
  Deck,
  Lesson,
  QuestionLog,
  ReviewLog,
  ScheduledReview,
  StudySession,
  Subject,
} from './types.ts';

const DECK: Deck = {
  id: 'd1',
  name: 'CS50',
  color: '#7c8cff',
  icon: '📘',
  subjectId: 's1',
  newPerDay: 30,
  order: 1,
  language: 'en-US',
  createdAt: 1,
  updatedAt: 2,
  deletedAt: null,
};

const CARD: Card = {
  id: 'c1',
  deckId: 'd1',
  front: 'O que é `malloc`?',
  back: 'Aloca memória\nno heap',
  due: 9000,
  stability: 3.17,
  difficulty: 5.28,
  elapsed_days: 1,
  scheduled_days: 3,
  learning_steps: 0,
  reps: 2,
  lapses: 1,
  state: 2,
  last_review: 8000,
  kind: 'basic',
  choices: [],
  correctChoiceId: null,
  shuffleChoices: true,
  explanation: '',
  pairId: null,
  suspendedAt: null,
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const REVIEW_LOG: ReviewLog = {
  id: 'rl1',
  cardId: 'c1',
  rating: 3,
  reviewedAt: 8000,
  state: 0,
  due: 8000,
  stability: 0,
  difficulty: 0,
  elapsed_days: 0,
  scheduled_days: 0,
  createdAt: 8000,
  updatedAt: 8000,
  deletedAt: null,
};

const FALLBACK = 'resgate';
const USER = '11111111-1111-4111-8111-111111111111';

const SUBJECT: Subject = {
  id: 's1',
  name: 'Cálculo',
  color: '#7c8cff',
  order: 2,
  archivedAt: null,
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const LESSON: Lesson = {
  id: 'l1',
  subjectId: 's1',
  title: 'Aula 01',
  order: 0,
  completedAt: 500,
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const SESSION: StudySession = {
  id: 'x1',
  subjectId: 's1',
  segments: [{ start: 1000, end: 2000 }],
  source: 'timer',
  note: 'revisão',
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const LOG: QuestionLog = {
  id: 'q1',
  sessionId: 'x1',
  subjectId: 's1',
  totalQuestions: 20,
  correctQuestions: 17,
  isCorrectRequired: true,
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const REVIEW: ScheduledReview = {
  id: 'r1',
  subjectId: 's1',
  lessonId: 'l1',
  title: 'Aula 01',
  scheduledFor: 9000,
  startTime: '09:05',
  estimatedMinutes: 20,
  status: 'pending',
  targetRetention: 0.9,
  stability: 3.173,
  difficulty: 5.28,
  source: 'manual',
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

/** Simula a volta do servidor: a linha enviada, com o carimbo que ele poe. */
function asServerRow(row: Record<string, unknown>, serverUpdatedAt = '2026-12-03T18:00:00+00:00') {
  return { ...row, server_updated_at: serverUpdatedAt };
}

describe('tabelas', () => {
  it('traduz o nome de cada tabela para o servidor', () => {
    expect(REMOTE_TABLE.questionLogs).toBe('question_logs');
    expect(REMOTE_TABLE.scheduledReviews).toBe('scheduled_reviews');
    expect(REMOTE_TABLE.cards).toBe('cards');
    expect(REMOTE_TABLE.reviewLogs).toBe('review_logs');
  });

  it('envia as materias antes das aulas e das sessoes', () => {
    expect(SYNC_TABLES[0]).toBe('subjects');
    expect(SYNC_TABLES).toHaveLength(Object.keys(REMOTE_TABLE).length);
  });
});

describe('ida e volta', () => {
  it('leva e traz a materia sem perder nada', () => {
    const row = subjectToRow(SUBJECT, USER);

    expect(row).toMatchObject({ user_id: USER, sort_order: 2, name: 'Cálculo' });
    expect(rowToSubject(asServerRow(row))).toEqual(SUBJECT);
  });

  it('leva e traz a materia com ícone e arquivada', () => {
    const subject: Subject = { ...SUBJECT, icon: 'book', archivedAt: 777 };

    expect(rowToSubject(asServerRow(subjectToRow(subject, USER)))).toEqual(subject);
  });

  it('leva e traz a aula', () => {
    const row = lessonToRow(LESSON, USER);

    expect(row).toMatchObject({ subject_id: 's1', completed_at: 500 });
    expect(rowToLesson(asServerRow(row))).toEqual(LESSON);
  });

  it('leva e traz a sessao, com os trechos em JSON', () => {
    const row = sessionToRow(SESSION, USER);

    expect(row.segments).toEqual([{ start: 1000, end: 2000 }]);
    expect(rowToSession(asServerRow(row))).toEqual(SESSION);
  });

  it('leva e traz a sessao sem materia e sem nota', () => {
    const session: StudySession = { ...SESSION, subjectId: null };
    delete (session as { note?: string }).note;

    expect(rowToSession(asServerRow(sessionToRow(session, USER)))).toEqual(session);
  });

  it('leva e traz as questoes resolvidas', () => {
    const row = questionLogToRow(LOG, USER);

    expect(row).toMatchObject({ total_questions: 20, is_correct_required: true });
    expect(rowToQuestionLog(asServerRow(row))).toEqual(LOG);
  });

  it('leva e traz questoes sem acertos informados', () => {
    const log: QuestionLog = { ...LOG, correctQuestions: null, isCorrectRequired: false };

    expect(rowToQuestionLog(asServerRow(questionLogToRow(log, USER)))).toEqual(log);
  });

  it('leva e traz a revisao agendada', () => {
    const row = scheduledReviewToRow(REVIEW, USER);

    expect(row).toMatchObject({ scheduled_for: 9000, status: 'pending', target_retention: 0.9 });
    expect(rowToScheduledReview(asServerRow(row))).toEqual(REVIEW);
  });

  it('leva e traz a revisao sem aula ligada', () => {
    const review: ScheduledReview = { ...REVIEW, lessonId: null, status: 'completed' };

    expect(rowToScheduledReview(asServerRow(scheduledReviewToRow(review, USER)))).toEqual(review);
  });

  it('leva a exclusao junto, que e como ela viaja entre aparelhos', () => {
    const apagada: Subject = { ...SUBJECT, deletedAt: 999, updatedAt: 999 };
    const row = subjectToRow(apagada, USER);

    expect(row.deleted_at).toBe(999);
    expect(rowToSubject(asServerRow(row))?.deletedAt).toBe(999);
  });

  it('recusa linha estragada em vez de remendar', () => {
    expect(rowToSubject(null)).toBeNull();
    expect(rowToSubject({ id: 's1' })).toBeNull();
    expect(
      rowToSubject(asServerRow({ ...subjectToRow(SUBJECT, USER), sort_order: 'dois' })),
    ).toBeNull();
    expect(rowToLesson(asServerRow({ ...lessonToRow(LESSON, USER), subject_id: 7 }))).toBeNull();
    expect(
      rowToSession(asServerRow({ ...sessionToRow(SESSION, USER), source: 'importada' })),
    ).toBeNull();
    expect(
      rowToQuestionLog(asServerRow({ ...questionLogToRow(LOG, USER), correct_questions: 99 })),
    ).toBeNull();
    expect(
      rowToScheduledReview(
        asServerRow({ ...scheduledReviewToRow(REVIEW, USER), status: 'talvez' }),
      ),
    ).toBeNull();
  });

  it('recusa linha sem a data de criacao ou de alteracao', () => {
    const row = asServerRow(subjectToRow(SUBJECT, USER));

    expect(rowToSubject({ ...row, created_at: null })).toBeNull();
    expect(rowToSubject({ ...row, updated_at: undefined })).toBeNull();
  });
});

describe('ida e volta dos cartoes', () => {
  it('leva e traz o cartao com o estado do FSRS inteiro', () => {
    const row = cardToRow(CARD, USER);

    expect(row).toMatchObject({
      user_id: USER,
      deck_id: 'd1',
      scheduled_days: 3,
      last_review: 8000,
      state: 2,
    });
    expect(rowToCard(asServerRow(row), FALLBACK), FALLBACK).toEqual(CARD);
  });

  it('leva e traz o cartao nunca revisado', () => {
    const card: Card = {
      ...CARD,
      state: 0,
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      last_review: null,
    };

    expect(rowToCard(asServerRow(cardToRow(card, USER)), FALLBACK)).toEqual(card);
  });

  it('leva e traz a multipla escolha, com as alternativas em JSON', () => {
    const card: Card = {
      ...CARD,
      kind: 'choice',
      front: 'Onde vive a variável local?',
      back: 'Na pilha',
      choices: [
        { id: 'a', text: 'Na pilha' },
        { id: 'b', text: 'No heap' },
      ],
      correctChoiceId: 'a',
      shuffleChoices: false,
      explanation: 'Ela morre quando a função retorna.',
    };

    const row = cardToRow(card, USER);

    expect(row).toMatchObject({ kind: 'choice', correct_choice_id: 'a', shuffle_choices: false });
    expect(rowToCard(asServerRow(row), FALLBACK)).toEqual(card);
  });

  it('leva e traz o cartao suspenso', () => {
    const card: Card = { ...CARD, suspendedAt: 12345 };

    expect(cardToRow(card, USER)).toMatchObject({ suspended_at: 12345 });
    expect(rowToCard(asServerRow(cardToRow(card, USER)), FALLBACK)).toEqual(card);
  });

  it('linha gravada por uma versao antiga, sem as colunas novas, e frente e verso', () => {
    const row = cardToRow(CARD, USER) as Record<string, unknown>;
    delete row.kind;
    delete row.choices;
    delete row.correct_choice_id;
    delete row.shuffle_choices;
    delete row.explanation;
    delete row.suspended_at;
    delete row.pair_id;

    expect(rowToCard(asServerRow(row), FALLBACK), FALLBACK).toEqual(CARD);
  });

  it('entende a coluna `learning_steps` vazia como zero', () => {
    const row = { ...cardToRow(CARD, USER), learning_steps: null };

    expect(rowToCard(asServerRow(row), FALLBACK)?.learning_steps).toBe(0);
  });

  it('leva e traz a resposta do historico', () => {
    const row = reviewLogToRow(REVIEW_LOG, USER);

    expect(row).toMatchObject({ card_id: 'c1', rating: 3, reviewed_at: 8000 });
    expect(rowToReviewLog(asServerRow(row))).toEqual(REVIEW_LOG);
  });

  it('descarta linha de cartao estragada, em vez de remendar', () => {
    expect(rowToCard(asServerRow({ ...cardToRow(CARD, USER), front: null }), FALLBACK)).toBeNull();
    expect(rowToCard(asServerRow({ ...cardToRow(CARD, USER), state: 9 }), FALLBACK)).toBeNull();
    expect(rowToCard('nem objeto', FALLBACK)).toBeNull();

    expect(
      rowToReviewLog(asServerRow({ ...reviewLogToRow(REVIEW_LOG, USER), rating: 0 })),
    ).toBeNull();
  });
});

describe('pickOutgoing', () => {
  it('pega so o que mudou depois do ultimo envio', () => {
    const records = [
      { ...SUBJECT, id: 'velho', updatedAt: 100 },
      { ...SUBJECT, id: 'no-limite', updatedAt: 200 },
      { ...SUBJECT, id: 'novo', updatedAt: 201 },
    ];

    expect(pickOutgoing(records, 200).map((record) => record.id)).toEqual(['novo']);
  });

  it('na primeira vez (marcador zero) manda tudo', () => {
    expect(pickOutgoing([SUBJECT, LESSON], 0)).toHaveLength(2);
  });
});

describe('nextPushCursor', () => {
  it('guarda o maior updatedAt que subiu', () => {
    expect(
      nextPushCursor(
        [
          { ...SUBJECT, updatedAt: 50 },
          { ...SUBJECT, updatedAt: 90 },
        ],
        10,
      ),
    ).toBe(90);
  });

  it('nunca anda para tras', () => {
    expect(nextPushCursor([{ ...SUBJECT, updatedAt: 5 }], 80)).toBe(80);
    expect(nextPushCursor([], 80)).toBe(80);
  });
});

describe('serverStamp e nextPullCursor', () => {
  it('le o carimbo do servidor em milissegundos', () => {
    expect(serverStamp({ server_updated_at: '2026-12-03T18:00:00+00:00' })).toBe(
      Date.parse('2026-12-03T18:00:00Z'),
    );
    expect(serverStamp({ server_updated_at: 'ontem' })).toBeNull();
    expect(serverStamp({})).toBeNull();
    expect(serverStamp('linha')).toBeNull();
  });

  it('guarda o carimbo mais novo, do jeito que o servidor escreveu', () => {
    const rows = [
      { server_updated_at: '2026-12-03T18:00:00.100000+00:00' },
      { server_updated_at: '2026-12-03T18:00:05.250000+00:00' },
      { server_updated_at: '2026-12-03T17:59:00.000000+00:00' },
    ];

    expect(nextPullCursor(rows, null)).toBe('2026-12-03T18:00:05.250000+00:00');
  });

  it('mantem o marcador quando nada mais novo chegou', () => {
    const atual = '2026-12-03T18:00:05+00:00';

    expect(nextPullCursor([{ server_updated_at: '2026-12-03T17:00:00+00:00' }], atual)).toBe(atual);
    expect(nextPullCursor([], atual)).toBe(atual);
    expect(nextPullCursor([{ nada: 1 }], atual)).toBe(atual);
  });

  it('comeca do zero quando nao havia marcador', () => {
    expect(nextPullCursor([], null)).toBeNull();
  });
});

describe('pullSince', () => {
  it('pede com a folga para tras', () => {
    const cursor = '2026-12-03T18:00:05.000Z';
    const since = pullSince(cursor);

    expect(since).not.toBeNull();
    expect(Date.parse(since ?? '')).toBe(Date.parse(cursor) - PULL_OVERLAP_MS);
  });

  it('sem marcador, pede tudo', () => {
    expect(pullSince(null)).toBeNull();
    expect(pullSince('qualquer coisa')).toBeNull();
  });
});

describe('baralhos na sincronizacao', () => {
  it('leva e traz o baralho inteiro', () => {
    const row = deckToRow(DECK, USER);

    expect(row).toMatchObject({
      user_id: USER,
      name: 'CS50',
      subject_id: 's1',
      new_per_day: 30,
      // `order` e palavra reservada no SQL.
      sort_order: 1,
      language: 'en-US',
    });
    expect(rowToDeck(asServerRow(row))).toEqual(DECK);
  });

  it('leva e traz o baralho solto, sem materia e sem voz', () => {
    const deck: Deck = { ...DECK, subjectId: null, language: null, icon: '' };

    expect(rowToDeck(asServerRow(deckToRow(deck, USER)))).toEqual(deck);
  });

  it('linha de baralho estragada e descartada, nao remendada', () => {
    expect(rowToDeck(asServerRow({ ...deckToRow(DECK, USER), name: null }))).toBeNull();
    expect(rowToDeck(asServerRow({ ...deckToRow(DECK, USER), sort_order: 'dois' }))).toBeNull();
    expect(rowToDeck('nem objeto')).toBeNull();
  });

  it('o baralho entra na lista de tabelas, antes dos cartoes', () => {
    expect(SYNC_TABLES).toContain('decks');
    expect(SYNC_TABLES.indexOf('decks')).toBeLessThan(SYNC_TABLES.indexOf('cards'));
    expect(REMOTE_TABLE.decks).toBe('decks');
  });

  it('linha de cartao sem baralho vai para o baralho de resgate', () => {
    // E o que chega de um aparelho que ainda esta numa versao antiga do app.
    const row = cardToRow(CARD, USER) as Record<string, unknown>;
    delete row.deck_id;

    expect(rowToCard(asServerRow(row), FALLBACK)?.deckId).toBe(FALLBACK);
  });

  it('o par do cartao invertido atravessa o servidor', () => {
    const card: Card = { ...CARD, pairId: 'par-1' };

    expect(cardToRow(card, USER)).toMatchObject({ pair_id: 'par-1' });
    expect(rowToCard(asServerRow(cardToRow(card, USER)), FALLBACK)).toEqual(card);
  });
});
