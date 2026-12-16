import Dexie, { type EntityTable } from 'dexie';
import { seedDecks } from './migrations/decks.ts';
import type {
  ActiveTimer,
  Card,
  Deck,
  Lesson,
  QuestionLog,
  ReviewLog,
  ScheduledReview,
  StudySession,
  Subject,
  SyncState,
} from '../domain/types.ts';

/**
 * Banco local (IndexedDB) do StudyFlow.
 *
 * Os indices declarados abaixo sao so os campos pelos quais a gente busca ou
 * ordena - o registro inteiro e guardado de qualquer jeito. `deletedAt` fica de
 * fora de proposito: o IndexedDB nao indexa `null`, entao os excluidos sao
 * filtrados em memoria (a quantidade de registros aqui e pequena).
 */
export class StudyFlowDatabase extends Dexie {
  subjects!: EntityTable<Subject, 'id'>;
  lessons!: EntityTable<Lesson, 'id'>;
  sessions!: EntityTable<StudySession, 'id'>;
  questionLogs!: EntityTable<QuestionLog, 'id'>;
  scheduledReviews!: EntityTable<ScheduledReview, 'id'>;
  decks!: EntityTable<Deck, 'id'>;
  cards!: EntityTable<Card, 'id'>;
  reviewLogs!: EntityTable<ReviewLog, 'id'>;
  /** Tabela de um registro so: o cronometro em andamento deste aparelho. */
  activeTimer!: EntityTable<ActiveTimer, 'id'>;
  /** Tabela de um registro so: os marcadores da sincronizacao deste aparelho. */
  syncState!: EntityTable<SyncState, 'id'>;

  constructor() {
    super('studyflow');

    this.version(1).stores({
      subjects: 'id, order, updatedAt',
      lessons: 'id, subjectId, order, updatedAt, [subjectId+order]',
    });

    /*
     * Versao 2 (Etapa 2): sessoes de estudo e o cronometro em andamento.
     * O Dexie aplica isso sozinho em quem ja tinha a versao 1 instalada,
     * sem perder nada do que ja estava gravado.
     *
     * As sessoes nao indexam o horario de inicio de proposito: ele vive dentro
     * de `segments`, e a ordenacao por data e feita em memoria.
     */
    this.version(2).stores({
      sessions: 'id, subjectId, updatedAt',
      activeTimer: 'id',
    });

    /*
     * Versao 3: questoes resolvidas. O registro aponta para a sessao, entao
     * `sessionId` e indexado - e por ele que a tela acha o registro de uma
     * sessao do historico sem varrer a tabela inteira.
     */
    this.version(3).stores({
      questionLogs: 'id, sessionId, subjectId, updatedAt',
    });

    /*
     * Versao 4: revisoes espacadas agendadas pelo FSRS. O indice composto
     * [status+scheduledFor] e o que a aba Hoje usa para pegar so as revisoes
     * pendentes de um dia. `lessonId` e opcional, e o IndexedDB nao indexa
     * null: por esse indice passam apenas as revisoes que vieram de uma aula.
     */
    this.version(4).stores({
      scheduledReviews:
        'id, subjectId, lessonId, scheduledFor, status, updatedAt, [status+scheduledFor]',
    });

    /*
     * Versao 5 (Etapa 5): o estado da sincronizacao. Como o `activeTimer`, e
     * um registro so e **nunca** sai deste aparelho.
     */
    this.version(5).stores({
      syncState: 'id',
    });

    /*
     * Versao 6: hora de comecar e origem da tarefa agendada.
     *
     * Nenhum dos dois campos e indexado, entao a tabela nao muda de forma - mas
     * os registros que ja estao gravados precisam ganhar os campos, senao o
     * leitor desconfiado do backup e da sincronizacao recusaria cada um deles.
     * Tarefa antiga e sempre do FSRS: o plano a mao nao existia antes.
     */
    this.version(6)
      // A tabela e repetida igual de proposito: a forma dela nao muda, e o que
      // interessa aqui e o `upgrade`.
      .stores({
        scheduledReviews:
          'id, subjectId, lessonId, scheduledFor, status, updatedAt, [status+scheduledFor]',
      })
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>>('scheduledReviews')
          .toCollection()
          .modify((review) => {
            review.startTime ??= null;
            review.source ??= 'fsrs';
          }),
      );

    /*
     * Versao 7 (Etapa 4.5): cartoes de memorizacao e o historico de respostas.
     *
     * Duas tabelas novas, nenhum registro antigo mexido - por isso nao ha
     * `upgrade` aqui. O indice composto [state+due] e o que a fila do dia usa:
     * o que esta vencido e o que ainda e novo saem em duas buscas por faixa,
     * sem varrer a tabela. O historico indexa `reviewedAt` para a conta de
     * "quantos cartoes novos ja entraram hoje".
     */
    this.version(7).stores({
      cards: 'id, subjectId, due, state, updatedAt, [state+due]',
      reviewLogs: 'id, cardId, reviewedAt, updatedAt',
    });

    /*
     * Versao 8: tipo do cartao (frente e verso ou multipla escolha), as
     * alternativas, a explicacao e a suspensao.
     *
     * A forma da tabela nao muda - nenhum dos campos novos e indexado, e
     * `suspendedAt` nem poderia ser (o IndexedDB nao indexa null). O que
     * interessa e o `upgrade`: os cartoes ja gravados precisam ganhar os
     * campos, senao o leitor desconfiado do backup e da sincronizacao
     * recusaria cada um deles. Cartao antigo e sempre de frente e verso.
     */
    this.version(8)
      .stores({
        cards: 'id, subjectId, due, state, updatedAt, [state+due]',
      })
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>>('cards')
          .toCollection()
          .modify((card) => {
            card.kind ??= 'basic';
            card.choices ??= [];
            card.correctChoiceId ??= null;
            card.shuffleChoices ??= true;
            card.explanation ??= '';
            card.suspendedAt ??= null;
          }),
      );

    /*
     * Versao 9: baralhos.
     *
     * A tabela `cards` troca o indice de `subjectId` pelo de `deckId`, porque
     * o cartao deixou de apontar para uma materia: quem aponta e o baralho.
     * `pairId` (o laco entre um cartao e o inverso dele) nao e indexado - ele
     * e null na grande maioria dos cartoes, e o IndexedDB nao indexa null.
     *
     * O `upgrade` e a parte que importa, e esta em `migrations/decks.ts`: ele
     * cria um baralho por materia que tem cartoes, mais o "Geral" para os
     * cartoes sem materia, e manda cada cartao para o seu. Nenhum cartao perde
     * o historico nem o estado do FSRS.
     */
    this.version(9)
      .stores({
        decks: 'id, subjectId, order, updatedAt',
        cards: 'id, deckId, due, state, updatedAt, [state+due]',
      })
      .upgrade((tx) => seedDecks(tx));

    /*
     * Versao 10: modo do cronometro (progressivo ou regressivo) e a duracao
     * escolhida no temporizador.
     *
     * A forma da tabela nao muda - `activeTimer` e um registro so, achado pelo
     * id. O `upgrade` existe porque o registro que estiver gravado agora (uma
     * sessao em andamento no meio da atualizacao) precisa ganhar os campos.
     * Cronometro antigo e sempre progressivo e sem alvo.
     *
     * Nada disso vai para a nuvem nem para o backup: o `activeTimer` **nunca**
     * sincroniza, entao nao ha coluna nova no Postgres.
     */
    this.version(10)
      .stores({
        activeTimer: 'id',
      })
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>>('activeTimer')
          .toCollection()
          .modify((timer) => {
            timer.mode ??= 'stopwatch';
            timer.targetMs ??= null;
          }),
      );
  }
}

export const db = new StudyFlowDatabase();
