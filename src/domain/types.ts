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

/** Id fixo do cronometro em andamento: so existe um por aparelho. */
export const ACTIVE_TIMER_ID = 'active';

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
