import { describe, expect, it } from 'vitest';
import {
  lessonToRow,
  nextPullCursor,
  nextPushCursor,
  pickOutgoing,
  PULL_OVERLAP_MS,
  pullSince,
  questionLogToRow,
  REMOTE_TABLE,
  rowToLesson,
  rowToQuestionLog,
  rowToScheduledReview,
  rowToSession,
  rowToSubject,
  scheduledReviewToRow,
  serverStamp,
  sessionToRow,
  subjectToRow,
  SYNC_TABLES,
} from './sync.ts';
import type { Lesson, QuestionLog, ScheduledReview, StudySession, Subject } from './types.ts';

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
