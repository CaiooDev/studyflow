/**
 * Tipos do modelo de dados.
 *
 * Todo registro que um dia vai sincronizar (v2) carrega os mesmos campos base:
 * um id gerado no aparelho, quando foi criado, quando mudou pela ultima vez e
 * se foi excluido. A exclusao e "mole" (soft delete): o registro fica no banco
 * marcado com `deletedAt`, para a nuvem saber que ele sumiu e para o usuario
 * poder desfazer.
 */
export interface SyncableRecord {
  /** UUID gerado no aparelho. Nunca um numero sequencial. */
  id: string;
  /** Epoch em milissegundos. */
  createdAt: number;
  updatedAt: number;
  /** null = ativo. Qualquer numero = excluido naquele instante. */
  deletedAt: number | null;
}

export interface Subject extends SyncableRecord {
  name: string;
  /** Uma das cores de `SUBJECT_COLORS`. */
  color: string;
  icon?: string;
  /** Posicao na lista, comecando em 0. */
  order: number;
  /** null = ativa. Materia arquivada some da lista principal (Etapa 6). */
  archivedAt: number | null;
}

/**
 * Baralho: um grupo de cartoes que se revisa junto. Vai para a nuvem na v2.
 *
 * O baralho e quem liga os cartoes a uma materia - **o cartao nao guarda
 * materia nenhuma**. Com as duas coisas guardando, um cartao arrastado de
 * baralho passaria a dizer duas verdades sobre a mesma pergunta.
 *
 * O limite de cartoes novos por dia e por baralho, e nao do app: um baralho de
 * vocabulario aguenta 30 palavras novas num dia; um de teoria, nao.
 */
export interface Deck extends SyncableRecord {
  name: string;
  /** Uma das cores de `SUBJECT_COLORS`. */
  color: string;
  /** Emoji mostrado na lista. Vazio = so a cor. */
  icon: string;
  /** Materia a que o baralho pertence. null = baralho solto. */
  subjectId: string | null;
  /** Limite de cartoes novos por dia **deste** baralho. */
  newPerDay: number;
  /** Posicao na lista, comecando em 0. */
  order: number;
  /**
   * Idioma da voz do botao de ouvir, no formato do navegador ("en-US").
   * null = baralho sem voz, e o botao nao aparece.
   */
  language: string | null;
}

export interface Lesson extends SyncableRecord {
  subjectId: string;
  title: string;
  order: number;
  /** null = pendente. Qualquer numero = concluida naquele instante. */
  completedAt: number | null;
}

/** Cores disponiveis para as materias, na ordem em que aparecem na escolha. */
export const SUBJECT_COLORS = [
  '#7c8cff',
  '#4fc3a1',
  '#f5a524',
  '#ef6f6c',
  '#b57edc',
  '#4cb8e8',
] as const;

export type SubjectColor = (typeof SUBJECT_COLORS)[number];

/** Um trecho de estudo fechado: comeco e fim em epoch de milissegundos. */
export interface Segment {
  start: number;
  end: number;
}

/** Sessao de estudo ja finalizada. Vai para a nuvem na v2. */
export interface StudySession extends SyncableRecord {
  /** null = estudo sem materia escolhida. */
  subjectId: string | null;
  /** Os trechos da sessao: pausar e retomar cria um novo trecho. */
  segments: Segment[];
  source: 'timer' | 'manual';
  note?: string;
}

/**
 * Questoes resolvidas num estudo. Vai para a nuvem na v2.
 *
 * Fica num registro separado da sessao de proposito: a sessao guarda tempo, e
 * este registro guarda desempenho. Assim uma sessao antiga pode ganhar (ou
 * perder) o registro de questoes sem que o historico de tempo seja mexido, e a
 * sincronizacao da v2 trata os dois como registros independentes.
 */
export interface QuestionLog extends SyncableRecord {
  /** Sessao a que o registro pertence. null = registro solto de uma materia. */
  sessionId: string | null;
  /** null = estudo sem materia escolhida. */
  subjectId: string | null;
  /** Quantas questoes foram resolvidas. Nunca negativo. */
  totalQuestions: number;
  /** null = a pessoa nao informou os acertos (o campo estava opcional). */
  correctQuestions: number | null;
  /** Se a chave "exigir registro de acertos" estava ligada ao gravar. */
  isCorrectRequired: boolean;
}

/** Em que pe esta uma revisao agendada. */
export type ReviewStatus = 'pending' | 'completed' | 'skipped';

/**
 * Revisao espacada agendada pelo FSRS. Vai para a nuvem na v2.
 *
 * `stability` e `difficulty` sao os dois numeros do FSRS no momento em que a
 * revisao foi agendada (ver `domain/fsrs`): e com eles que o intervalo seguinte
 * e calculado, sem precisar refazer a conta desde a primeira revisao.
 */
/** Origem de uma tarefa agendada. */
export type ReviewSource = 'fsrs' | 'manual';

export interface ScheduledReview extends SyncableRecord {
  /**
   * Materia da tarefa. `null` so acontece num plano escrito a mao sem materia
   * ("estudo livre"); revisao do FSRS sempre nasce de uma materia.
   */
  subjectId: string | null;
  /** Aula que deu origem a revisao, quando houver. */
  lessonId: string | null;
  /** O que revisar, ja escrito para a tela (ex.: "Aula 03"). */
  title: string;
  /** Meia-noite do dia marcado, epoch em milissegundos. */
  scheduledFor: number;
  /** Hora de comecar, "HH:mm", ou null quando o dia nao tem hora marcada. */
  startTime: string | null;
  /** Quanto tempo a pessoa reservou para cada revisao. */
  estimatedMinutes: number;
  status: ReviewStatus;
  /** Retencao alvo escolhida: 0.8, 0.85, 0.9 ou 0.95. */
  targetRetention: number;
  stability: number;
  difficulty: number;
  /**
   * Quem marcou esta tarefa: o FSRS, ao concluir uma aula ou uma sessao, ou a
   * propria pessoa, pelo plano de um dia qualquer no calendario. Sem isso, um
   * plano escrito a mao apareceria na tela rotulado como "Revisao FSRS".
   */
  source: ReviewSource;
}

/**
 * Em que fase do aprendizado o cartao esta. Os numeros sao os mesmos do
 * `ts-fsrs` de proposito: assim o estado atravessa a biblioteca sem traducao.
 */
export type CardState = 0 | 1 | 2 | 3;

export const CARD_NEW: CardState = 0;
export const CARD_LEARNING: CardState = 1;
export const CARD_REVIEW: CardState = 2;
export const CARD_RELEARNING: CardState = 3;

/** Nota de uma resposta: 1 errei, 2 dificil, 3 bom, 4 facil. */
export type CardRating = 1 | 2 | 3 | 4;

/**
 * Estado FSRS de um cartao - o que o agendador precisa saber para marcar a
 * proxima revisao.
 *
 * Os nomes em `snake_case` sao os do `ts-fsrs`, e nao um descuido: este objeto
 * entra e sai da biblioteca como esta, sem campo renomeado no caminho. Traduzir
 * dez nomes de um estado que ninguem confere a olho seria um bug esperando
 * acontecer. As datas, sim, mudam: aqui elas sao epoch em milissegundos, como
 * em todo o resto do app, e a conversao para `Date` fica num lugar so
 * (`domain/cards/scheduler.ts`).
 */
export interface FsrsState {
  /** Quando o cartao volta a aparecer. Cartao novo vence na hora. */
  due: number;
  /** Em dias: quanto a memoria aguenta. 0 em cartao que nunca foi revisado. */
  stability: number;
  /** De 1 (facil) a 10 (dificil). 0 em cartao que nunca foi revisado. */
  difficulty: number;
  /** Dias entre as duas ultimas revisoes. */
  elapsed_days: number;
  /** Intervalo que a ultima revisao marcou, em dias. */
  scheduled_days: number;
  /** Em qual passo de aprendizado o cartao esta. */
  learning_steps: number;
  /** Quantas vezes o cartao foi respondido. */
  reps: number;
  /** Quantas vezes foi esquecido ("Errei" num cartao que ja estava em revisao). */
  lapses: number;
  state: CardState;
  /** Quando foi respondido pela ultima vez. null = nunca. */
  last_review: number | null;
}

/** Que tipo de cartao e: frente e verso, ou pergunta com alternativas. */
export type CardKind = 'basic' | 'choice';

/**
 * Uma alternativa de um cartao de multipla escolha.
 *
 * O `id` e uma letra (`a`, `b`, `c`...) dada na ordem em que as alternativas
 * foram escritas. Ele serve para dizer qual e a correta sem depender da
 * posicao - que muda, porque na revisao as alternativas sao embaralhadas.
 */
export interface CardChoice {
  id: string;
  text: string;
}

/**
 * Cartao de memorizacao (_flashcard_). Vai para a nuvem na v2.
 *
 * Frente e verso sao texto simples. Trecho entre crases vira codigo na tela, e
 * a quebra de linha e respeitada - nada de HTML, que viria de um arquivo de
 * fora e teria de ser limpo antes de aparecer.
 *
 * No cartao de multipla escolha (`kind: 'choice'`) a frente e a pergunta, as
 * alternativas ficam em `choices` e **o verso continua existindo**: ele guarda
 * o texto da alternativa correta. Isso e de proposito - assim a lista, a
 * previa, a exportacao e a deduplicacao da importacao continuam funcionando
 * sem nenhum caso especial, e um cartao de multipla escolha aberto no Anki
 * ainda e um cartao com resposta.
 *
 * A materia do cartao e a materia do baralho dele (ver `Deck`).
 */
export interface Card extends SyncableRecord, FsrsState {
  /** Baralho a que o cartao pertence. Todo cartao pertence a exatamente um. */
  deckId: string;
  front: string;
  back: string;
  kind: CardKind;
  /** Alternativas. Sempre vazio em cartao de frente e verso. */
  choices: CardChoice[];
  /** Qual alternativa esta certa. null em cartao de frente e verso. */
  correctChoiceId: string | null;
  /** Se as alternativas aparecem fora de ordem na revisao. */
  shuffleChoices: boolean;
  /** Comentario mostrado depois da resposta. Vazio = nenhum. */
  explanation: string;
  /**
   * Cartao fora das revisoes ate ser reativado na lista.
   *
   * Nao e exclusao: o cartao continua inteiro, com o historico e o estado do
   * FSRS. E o "deixa esse para depois" de quem importou um bloco grande e nao
   * quer parte dele agora.
   */
  suspendedAt: number | null;
  /**
   * Liga os dois cartoes de um par invertido (frente<->verso).
   *
   * Os dois carregam o **mesmo** `pairId` e cada um tem o seu estado de FSRS:
   * saber ingles->portugues nao e saber portugues->ingles, e misturar os dois
   * agendamentos faria o app marcar a revisao errada para os dois. null = o
   * cartao nao tem inverso.
   */
  pairId: string | null;
}

/**
 * Uma resposta dada a um cartao. Vai para a nuvem na v2.
 *
 * O registro e **so de acrescentar**: nasce quando a pessoa responde e nunca
 * mais e editado nem excluido. Por isso `updatedAt` e sempre igual a
 * `createdAt` e `deletedAt` e sempre null - os campos ficam porque e o que
 * permite a este registro usar o mesmo backup e a mesma sincronizacao de todos
 * os outros, sem um caminho novo so para ele. Como nada nunca muda, a regra de
 * "ganha o mais novo" nunca e acionada: juntar por `id` e exatamente nao
 * duplicar.
 *
 * Os campos de estado sao o estado do cartao **antes** desta resposta, o que
 * torna possivel refazer a conta do zero (ou treinar pesos proprios, um dia).
 */
export interface ReviewLog extends SyncableRecord {
  cardId: string;
  rating: CardRating;
  /** Quando a resposta foi dada. */
  reviewedAt: number;
  /** Estado do cartao antes desta resposta. */
  state: CardState;
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
}

/** Id fixo do cronometro em andamento: so existe um por aparelho. */
export const ACTIVE_TIMER_ID = 'active';

/**
 * Jeito de marcar o tempo.
 *
 * `stopwatch` conta para frente, sem fim. `countdown` conta para tras a partir
 * de `targetMs`. Os dois guardam exatamente os mesmos instantes: o regressivo
 * e so o alvo menos o tempo decorrido.
 */
export type TimerMode = 'stopwatch' | 'countdown';

/**
 * Cronometro em andamento.
 *
 * **Nunca sincroniza**: e o estado de um aparelho especifico. Quando a sessao
 * termina, o que vira registro (e um dia vai para a nuvem) e a `StudySession`.
 */
export interface ActiveTimer {
  id: typeof ACTIVE_TIMER_ID;
  subjectId: string | null;
  /** Trechos ja fechados (cada pausa fecha um). */
  segments: Segment[];
  /** Instante em que o trecho atual comecou, ou null quando esta pausado. */
  currentStart: number | null;
  status: 'running' | 'paused';
  mode: TimerMode;
  /** Duracao escolhida no temporizador. Sempre null no cronometro. */
  targetMs: number | null;
  updatedAt: number;
}

/** Id fixo do estado da sincronizacao: so existe um por aparelho. */
export const SYNC_STATE_ID = 'state';

/**
 * Estado da sincronizacao neste aparelho.
 *
 * **Nunca sincroniza**: sao os marcadores deste aparelho especifico. Se isso
 * subisse para a nuvem, um celular passaria a usar o marcador do outro e os
 * dois perderiam registros.
 */
export interface SyncState {
  id: typeof SYNC_STATE_ID;
  /** Dono dos dados guardados aqui. null = ninguem entrou ainda. */
  userId: string | null;
  /** Maior `updatedAt` local que ja subiu para o servidor. */
  pushCursor: number;
  /** Carimbo do servidor (`server_updated_at`) do registro mais novo recebido. */
  pullCursor: string | null;
  /** Quando a ultima sincronizacao terminou bem. */
  lastSyncAt: number | null;
}
