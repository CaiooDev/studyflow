import { describe, expect, it } from 'vitest';
import { backupFileName, BACKUP_FORMAT, buildBackup, parseBackup } from './backup.ts';
import type { BackupData } from './backup.ts';
import { ORPHAN_DECK_ID } from './decks.ts';
import type { Subject } from './types.ts';

function subject(id: string, updatedAt: number, name = 'Cálculo'): Subject {
  return {
    id,
    name,
    color: '#7c8cff',
    order: 0,
    archivedAt: null,
    createdAt: 1,
    updatedAt,
    deletedAt: null,
  };
}

const DADOS: BackupData = {
  subjects: [subject('s1', 10)],
  lessons: [
    {
      id: 'l1',
      subjectId: 's1',
      title: 'Aula 01',
      order: 0,
      completedAt: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  sessions: [
    {
      id: 'x1',
      subjectId: null,
      segments: [{ start: 1000, end: 2000 }],
      source: 'timer',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  questionLogs: [
    {
      id: 'q1',
      sessionId: 'x1',
      subjectId: 's1',
      totalQuestions: 20,
      correctQuestions: 17,
      isCorrectRequired: true,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  scheduledReviews: [
    {
      id: 'r1',
      subjectId: 's1',
      lessonId: 'l1',
      title: 'Aula 01',
      scheduledFor: 5000,
      startTime: null,
      estimatedMinutes: 20,
      status: 'pending',
      targetRetention: 0.9,
      stability: 3.173,
      difficulty: 5.28,
      source: 'fsrs',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  decks: [
    {
      id: 'd1',
      name: 'CS50',
      color: '#7c8cff',
      icon: '',
      subjectId: 's1',
      newPerDay: 20,
      order: 0,
      language: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  cards: [
    {
      id: 'c1',
      deckId: 'd1',
      front: 'O que é um ponteiro?',
      back: 'Uma variável que guarda um endereço',
      due: 9000,
      stability: 3.17,
      difficulty: 5.28,
      elapsed_days: 0,
      scheduled_days: 3,
      learning_steps: 0,
      reps: 1,
      lapses: 0,
      state: 2,
      last_review: 8000,
      kind: 'basic',
      choices: [],
      correctChoiceId: null,
      shuffleChoices: true,
      explanation: '',
      suspendedAt: null,
      pairId: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ],
  reviewLogs: [
    {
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
    },
  ],
};

describe('buildBackup', () => {
  it('carimba o app, o formato e a data', () => {
    const file = buildBackup(DADOS, { exportedAt: 1234, appVersion: '0.1.0' });

    expect(file.app).toBe('studyflow');
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.exportedAt).toBe(1234);
    expect(file.data.subjects).toHaveLength(1);
  });
});

describe('backupFileName', () => {
  it('usa a data do aparelho no nome', () => {
    expect(backupFileName(new Date(2026, 11, 3, 15, 0).getTime())).toBe(
      'studyflow-2026-12-03.json',
    );
  });
});

describe('parseBackup', () => {
  const texto = JSON.stringify(buildBackup(DADOS, { exportedAt: 1234, appVersion: '0.1.0' }));

  it('le de volta o que foi exportado', () => {
    const result = parseBackup(texto);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.parsed.skipped).toBe(0);
    expect(result.parsed.file.data).toEqual(DADOS);
  });

  it('recusa texto que nao e JSON', () => {
    const result = parseBackup('nada a ver');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('JSON');
  });

  it('recusa um JSON que nao e backup do app', () => {
    const result = parseBackup('{"hello":"world"}');
    expect(result.ok).toBe(false);
  });

  it('recusa backup de uma versao mais nova do formato', () => {
    const result = parseBackup(JSON.stringify({ app: 'studyflow', format: 99, data: {} }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('mais nova');
  });

  it('aceita o arquivo sem as listas, como vazio', () => {
    const result = parseBackup(JSON.stringify({ app: 'studyflow', format: 1, data: {} }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.subjects).toEqual([]);
  });

  it('joga fora registro estragado e conta quantos foram', () => {
    const result = parseBackup(
      JSON.stringify({
        app: 'studyflow',
        format: 1,
        data: {
          subjects: [
            subject('s1', 10),
            { id: 's2' },
            { ...subject('s3', 10), updatedAt: 'ontem' },
            null,
          ],
          sessions: [{ ...DADOS.sessions[0], segments: [{ start: 'cedo', end: 2 }] }],
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.parsed.file.data.subjects.map((item) => item.id)).toEqual(['s1']);
    expect(result.parsed.file.data.sessions).toEqual([]);
    expect(result.parsed.skipped).toBe(4);
  });

  it('nao deixa campo estranho entrar no banco', () => {
    const result = parseBackup(
      JSON.stringify({
        app: 'studyflow',
        format: 1,
        data: { subjects: [{ ...subject('s1', 10), malicioso: 'oi' }] },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.subjects[0]).toEqual(subject('s1', 10));
  });
});

describe('parseBackup com questoes', () => {
  function file(data: unknown) {
    return JSON.stringify({ app: 'studyflow', format: 1, exportedAt: 1, appVersion: '1', data });
  }

  it('le o registro de questoes', () => {
    const result = parseBackup(file(DADOS));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.questionLogs).toEqual(DADOS.questionLogs);
    expect(result.parsed.skipped).toBe(0);
  });

  it('entende arquivo antigo, sem a lista de questoes, como nenhuma questao', () => {
    const result = parseBackup(file({ subjects: DADOS.subjects, lessons: [], sessions: [] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.questionLogs).toEqual([]);
    expect(result.parsed.skipped).toBe(0);
  });

  it('joga fora registro com acertos acima do total ou campo estragado', () => {
    const log = DADOS.questionLogs[0];
    const result = parseBackup(
      file({
        ...DADOS,
        questionLogs: [
          { ...log, correctQuestions: 30 },
          { ...log, totalQuestions: -2 },
          { ...log, sessionId: 7 },
        ],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.questionLogs).toEqual([]);
    expect(result.parsed.skipped).toBe(3);
  });

  it('aceita registro solto, sem sessao e sem materia', () => {
    const log = { ...DADOS.questionLogs[0], sessionId: null, subjectId: null };
    const result = parseBackup(file({ ...DADOS, questionLogs: [log] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.questionLogs).toEqual([log]);
  });
});

describe('parseBackup com revisoes agendadas', () => {
  function file(data: unknown) {
    return JSON.stringify({ app: 'studyflow', format: 1, exportedAt: 1, appVersion: '1', data });
  }

  it('le a revisao agendada', () => {
    const result = parseBackup(file(DADOS));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.scheduledReviews).toEqual(DADOS.scheduledReviews);
  });

  it('joga fora revisao sem materia, com status estranho ou sem data', () => {
    const review = DADOS.scheduledReviews[0];
    const result = parseBackup(
      file({
        ...DADOS,
        scheduledReviews: [
          { ...review, subjectId: '' },
          { ...review, status: 'talvez' },
          { ...review, scheduledFor: null },
        ],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.scheduledReviews).toEqual([]);
    expect(result.parsed.skipped).toBe(3);
  });

  it('aceita revisao sem aula ligada', () => {
    const review = { ...DADOS.scheduledReviews[0], lessonId: null };
    const result = parseBackup(file({ ...DADOS, scheduledReviews: [review] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.scheduledReviews).toEqual([review]);
  });
});

describe('parseBackup com cartoes', () => {
  function file(data: unknown) {
    return JSON.stringify({ app: 'studyflow', format: 1, exportedAt: 1, appVersion: '1', data });
  }

  it('o cartao de multipla escolha volta inteiro do arquivo', () => {
    const escolha = {
      ...DADOS.cards[0],
      id: 'c9',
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

    const result = parseBackup(file({ ...DADOS, cards: [escolha] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]).toEqual(escolha);
  });

  it('cartao de arquivo antigo, sem os campos novos, vira frente e verso', () => {
    const antigo = { ...DADOS.cards[0] } as Record<string, unknown>;
    delete antigo.kind;
    delete antigo.choices;
    delete antigo.correctChoiceId;
    delete antigo.shuffleChoices;
    delete antigo.explanation;
    delete antigo.suspendedAt;

    const result = parseBackup(file({ ...DADOS, cards: [antigo] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]).toMatchObject({
      kind: 'basic',
      choices: [],
      correctChoiceId: null,
      shuffleChoices: true,
      explanation: '',
      suspendedAt: null,
    });
    expect(result.parsed.skipped).toBe(0);
  });

  it('joga fora a escolha sem alternativas ou com a correta apontando para o nada', () => {
    const base = { ...DADOS.cards[0], kind: 'choice' };

    const result = parseBackup(
      file({
        ...DADOS,
        cards: [
          { ...base, choices: [], correctChoiceId: 'a' },
          { ...base, choices: [{ id: 'a', text: 'Uma só' }], correctChoiceId: 'a' },
          {
            ...base,
            choices: [
              { id: 'a', text: 'Um' },
              { id: 'b', text: 'Dois' },
            ],
            correctChoiceId: 'z',
          },
        ],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards).toEqual([]);
    expect(result.parsed.skipped).toBe(3);
  });

  it('le o cartao e o historico de respostas', () => {
    const result = parseBackup(file(DADOS));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards).toEqual(DADOS.cards);
    expect(result.parsed.file.data.reviewLogs).toEqual(DADOS.reviewLogs);
    expect(result.parsed.skipped).toBe(0);
  });

  it('entende arquivo antigo, sem as listas, como nenhum cartao', () => {
    const result = parseBackup(file({ subjects: DADOS.subjects }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards).toEqual([]);
    expect(result.parsed.file.data.reviewLogs).toEqual([]);
    expect(result.parsed.skipped).toBe(0);
  });

  it('aceita cartao sem o passo de aprendizado, lendo como zero', () => {
    // Arquivo gerado antes de o campo existir: a lista chega sem ele.
    const card: Record<string, unknown> = { ...DADOS.cards[0] };
    delete card.learning_steps;

    const result = parseBackup(file({ ...DADOS, cards: [card] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]?.learning_steps).toBe(0);
  });

  it('joga fora cartao sem frente, sem verso ou com estado estragado', () => {
    const card = DADOS.cards[0];
    const result = parseBackup(
      file({
        ...DADOS,
        cards: [
          { ...card, front: '' },
          { ...card, back: '   ' },
          { ...card, state: 9 },
          { ...card, due: null },
          { ...card, stability: -1 },
        ],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards).toEqual([]);
    expect(result.parsed.skipped).toBe(5);
  });

  it('joga fora resposta sem cartao, com nota estranha ou sem data', () => {
    const log = DADOS.reviewLogs[0];
    const result = parseBackup(
      file({
        ...DADOS,
        reviewLogs: [
          { ...log, cardId: '' },
          { ...log, rating: 5 },
          { ...log, rating: 0 },
          { ...log, reviewedAt: 'ontem' },
        ],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.reviewLogs).toEqual([]);
    expect(result.parsed.skipped).toBe(4);
  });

  it('nao duplica resposta ao reimportar: o id e sempre o mesmo', () => {
    const result = parseBackup(file(DADOS));
    const again = parseBackup(file(DADOS));

    expect(result.ok && again.ok).toBe(true);
    if (!result.ok || !again.ok) return;

    const ids = [
      ...result.parsed.file.data.reviewLogs.map((log) => log.id),
      ...again.parsed.file.data.reviewLogs.map((log) => log.id),
    ];

    expect(new Set(ids).size).toBe(1);
  });
});

describe('parseBackup com baralhos', () => {
  function file(data: unknown) {
    return JSON.stringify({ app: 'studyflow', format: 1, exportedAt: 1, appVersion: '1', data });
  }

  it('o baralho volta inteiro do arquivo', () => {
    const result = parseBackup(file(DADOS));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.decks).toEqual(DADOS.decks);
  });

  it('arquivo antigo, sem a lista de baralhos, e lido como "nenhum"', () => {
    const result = parseBackup(file({ subjects: DADOS.subjects, lessons: [], sessions: [] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.decks).toEqual([]);
  });

  it('joga fora baralho sem nome, sem cor ou sem ordem', () => {
    const result = parseBackup(
      file({
        ...DADOS,
        decks: [
          { ...DADOS.decks[0], name: '   ' },
          { ...DADOS.decks[0], color: 7 },
          { ...DADOS.decks[0], order: null },
          { ...DADOS.decks[0], subjectId: 42 },
        ],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.decks).toEqual([]);
    expect(result.parsed.skipped).toBe(4);
  });

  it('limite de novos fora da faixa e corrigido, nao recusado', () => {
    const result = parseBackup(
      file({ ...DADOS, decks: [{ ...DADOS.decks[0], newPerDay: 99999 }] }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.decks[0]?.newPerDay).toBe(200);
  });

  it('idioma que o app nao conhece deixa o baralho sem voz', () => {
    const result = parseBackup(
      file({ ...DADOS, decks: [{ ...DADOS.decks[0], language: 'klingon' }] }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.decks[0]?.language).toBeNull();
  });

  it('cartao de arquivo antigo, sem baralho, vai para o baralho de resgate', () => {
    // E o caso de todo backup feito antes dos baralhos existirem: recusar o
    // cartao perderia o estudo de quem abriu um arquivo guardado.
    const antigo = { ...DADOS.cards[0] } as Record<string, unknown>;
    delete antigo.deckId;

    const result = parseBackup(file({ ...DADOS, cards: [antigo] }), 'resgate');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]?.deckId).toBe('resgate');
    expect(result.parsed.skipped).toBe(0);
  });

  it('sem dizer o baralho de resgate, o cartao antigo fica carimbado', () => {
    const antigo = { ...DADOS.cards[0] } as Record<string, unknown>;
    delete antigo.deckId;

    const result = parseBackup(file({ ...DADOS, cards: [antigo] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]?.deckId).toBe(ORPHAN_DECK_ID);
  });

  it('cartao com baralho em branco tambem e resgatado', () => {
    const result = parseBackup(
      file({ ...DADOS, cards: [{ ...DADOS.cards[0], deckId: '' }] }),
      'resgate',
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]?.deckId).toBe('resgate');
  });

  it('cartao com baralho que nao e texto e recusado', () => {
    const result = parseBackup(file({ ...DADOS, cards: [{ ...DADOS.cards[0], deckId: 42 }] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards).toEqual([]);
    expect(result.parsed.skipped).toBe(1);
  });

  it('o par do cartao invertido atravessa o arquivo', () => {
    const result = parseBackup(file({ ...DADOS, cards: [{ ...DADOS.cards[0], pairId: 'par-1' }] }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.file.data.cards[0]?.pairId).toBe('par-1');
  });
});
