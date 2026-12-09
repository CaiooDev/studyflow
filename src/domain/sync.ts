/**
 * Traducao entre o registro do aparelho e a linha do servidor, e a conta dos
 * marcadores (_cursors_) que dizem o que falta enviar e o que falta receber.
 * Funcoes puras: nada aqui abre rede nem banco.
 *
 * Duas pontas, dois jeitos de escrever: no aparelho os campos sao `updatedAt`,
 * no Postgres sao `updated_at`, e `order` virou `sort_order` (no Postgres,
 * `order` e palavra reservada). A traducao fica toda neste arquivo, e a volta
 * passa pelos mesmos leitores desconfiados do backup (`domain/records.ts`):
 * linha que chega da rede e tao pouco confiavel quanto arquivo escolhido a mao.
 */
import type {
  Card,
  Deck,
  Lesson,
  QuestionLog,
  ReviewLog,
  ScheduledReview,
  StudySession,
  Subject,
  SyncableRecord,
} from './types.ts';
import {
  asCard,
  asLesson,
  asQuestionLog,
  asReviewLog,
  asScheduledReview,
  asSession,
  asDeck,
  asSubject,
  asText,
  isObject,
} from './records.ts';

/** Nome de cada tabela no servidor. */
export const REMOTE_TABLE = {
  subjects: 'subjects',
  lessons: 'lessons',
  sessions: 'sessions',
  questionLogs: 'question_logs',
  scheduledReviews: 'scheduled_reviews',
  decks: 'decks',
  cards: 'cards',
  reviewLogs: 'review_logs',
} as const;

export type SyncTable = keyof typeof REMOTE_TABLE;

/**
 * Todas as tabelas, na ordem em que sao enviadas.
 *
 * `decks` vem antes de `cards` so por capricho de leitura: nao existe chave
 * estrangeira entre as tabelas de dados (ver o comeco de `supabase/schema.sql`),
 * entao um cartao que chegue antes do baralho dele nao derruba nada.
 */
export const SYNC_TABLES: SyncTable[] = [
  'subjects',
  'lessons',
  'sessions',
  'questionLogs',
  'scheduledReviews',
  'decks',
  'cards',
  'reviewLogs',
];

/**
 * Folga, para tras, ao pedir "o que mudou desde a ultima vez".
 *
 * O carimbo `server_updated_at` e a hora em que a gravacao **comecou** no
 * servidor, e duas gravacoes podem terminar fora de ordem: uma que comecou
 * antes pode aparecer depois de o aparelho ja ter levado o marcador adiante.
 * Pedir 2 segundos a mais traz alguns registros repetidos - e isso nao custa
 * nada, porque juntar e idempotente (ganha o `updatedAt` maior).
 */
export const PULL_OVERLAP_MS = 2000;

/** Uma linha qualquer vinda do servidor. */
export type RemoteRow = Record<string, unknown>;

function baseRow(record: SyncableRecord, userId: string): RemoteRow {
  return {
    id: record.id,
    user_id: userId,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
    deleted_at: record.deletedAt,
  };
}

// ------------------------------------------------------------ ida (enviar)

export function subjectToRow(subject: Subject, userId: string): RemoteRow {
  return {
    ...baseRow(subject, userId),
    name: subject.name,
    color: subject.color,
    icon: subject.icon ?? null,
    sort_order: subject.order,
    archived_at: subject.archivedAt,
  };
}

export function lessonToRow(lesson: Lesson, userId: string): RemoteRow {
  return {
    ...baseRow(lesson, userId),
    subject_id: lesson.subjectId,
    title: lesson.title,
    sort_order: lesson.order,
    completed_at: lesson.completedAt,
  };
}

export function sessionToRow(session: StudySession, userId: string): RemoteRow {
  return {
    ...baseRow(session, userId),
    subject_id: session.subjectId,
    segments: session.segments,
    source: session.source,
    note: session.note ?? null,
  };
}

export function questionLogToRow(log: QuestionLog, userId: string): RemoteRow {
  return {
    ...baseRow(log, userId),
    session_id: log.sessionId,
    subject_id: log.subjectId,
    total_questions: log.totalQuestions,
    correct_questions: log.correctQuestions,
    is_correct_required: log.isCorrectRequired,
  };
}

export function scheduledReviewToRow(review: ScheduledReview, userId: string): RemoteRow {
  return {
    ...baseRow(review, userId),
    subject_id: review.subjectId,
    lesson_id: review.lessonId,
    title: review.title,
    scheduled_for: review.scheduledFor,
    start_time: review.startTime,
    estimated_minutes: review.estimatedMinutes,
    status: review.status,
    target_retention: review.targetRetention,
    stability: review.stability,
    difficulty: review.difficulty,
    source: review.source,
  };
}

/**
 * O cartao vai para o servidor com os campos do FSRS escritos do mesmo jeito
 * que no aparelho: eles ja sao `snake_case`, que e a escrita do Postgres.
 */
export function cardToRow(card: Card, userId: string): RemoteRow {
  return {
    ...baseRow(card, userId),
    deck_id: card.deckId,
    front: card.front,
    back: card.back,
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review,
    kind: card.kind,
    // As alternativas viajam como JSON (coluna `jsonb`): elas sao uma lista de
    // tamanho variavel, e espalhar isso em colunas seria inventar uma tabela
    // nova para algo que nunca e consultado em separado.
    choices: card.choices,
    correct_choice_id: card.correctChoiceId,
    shuffle_choices: card.shuffleChoices,
    explanation: card.explanation,
    suspended_at: card.suspendedAt,
    pair_id: card.pairId,
  };
}

export function deckToRow(deck: Deck, userId: string): RemoteRow {
  return {
    ...baseRow(deck, userId),
    name: deck.name,
    color: deck.color,
    icon: deck.icon,
    subject_id: deck.subjectId,
    new_per_day: deck.newPerDay,
    // `order` e palavra reservada no SQL, como nas outras tabelas.
    sort_order: deck.order,
    language: deck.language,
  };
}

export function reviewLogToRow(log: ReviewLog, userId: string): RemoteRow {
  return {
    ...baseRow(log, userId),
    card_id: log.cardId,
    rating: log.rating,
    reviewed_at: log.reviewedAt,
    state: log.state,
    due: log.due,
    stability: log.stability,
    difficulty: log.difficulty,
    elapsed_days: log.elapsed_days,
    scheduled_days: log.scheduled_days,
  };
}

// --------------------------------------------------------- volta (receber)

/** Campos que todo registro tem, com os nomes do aparelho. */
function baseFields(row: RemoteRow): RemoteRow {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Coluna vazia no Postgres chega como null; ausente nao e registro valido.
    deletedAt: row.deleted_at ?? null,
  };
}

export function rowToSubject(row: unknown): Subject | null {
  if (!isObject(row)) return null;

  return asSubject({
    ...baseFields(row),
    name: row.name,
    color: row.color,
    ...(typeof row.icon === 'string' ? { icon: row.icon } : {}),
    order: row.sort_order,
    archivedAt: row.archived_at ?? null,
  });
}

export function rowToLesson(row: unknown): Lesson | null {
  if (!isObject(row)) return null;

  return asLesson({
    ...baseFields(row),
    subjectId: row.subject_id,
    title: row.title,
    order: row.sort_order,
    completedAt: row.completed_at ?? null,
  });
}

export function rowToSession(row: unknown): StudySession | null {
  if (!isObject(row)) return null;

  return asSession({
    ...baseFields(row),
    subjectId: row.subject_id ?? null,
    segments: row.segments,
    source: row.source,
    ...(typeof row.note === 'string' ? { note: row.note } : {}),
  });
}

export function rowToQuestionLog(row: unknown): QuestionLog | null {
  if (!isObject(row)) return null;

  return asQuestionLog({
    ...baseFields(row),
    sessionId: row.session_id ?? null,
    subjectId: row.subject_id ?? null,
    totalQuestions: row.total_questions,
    correctQuestions: row.correct_questions ?? null,
    isCorrectRequired: row.is_correct_required === true,
  });
}

export function rowToScheduledReview(row: unknown): ScheduledReview | null {
  if (!isObject(row)) return null;

  return asScheduledReview({
    ...baseFields(row),
    subjectId: row.subject_id ?? null,
    lessonId: row.lesson_id ?? null,
    title: row.title,
    scheduledFor: row.scheduled_for,
    startTime: row.start_time ?? null,
    estimatedMinutes: row.estimated_minutes,
    status: row.status,
    targetRetention: row.target_retention,
    stability: row.stability,
    difficulty: row.difficulty,
    source: row.source ?? 'fsrs',
  });
}

export function rowToDeck(row: unknown): Deck | null {
  if (!isObject(row)) return null;

  return asDeck({
    ...baseFields(row),
    name: row.name,
    color: row.color,
    icon: row.icon ?? '',
    subjectId: row.subject_id ?? null,
    newPerDay: row.new_per_day,
    order: row.sort_order,
    language: row.language ?? null,
  });
}

/**
 * `fallbackDeckId` e para onde vai a linha que chegar sem baralho - o caso de
 * um aparelho que ainda esta numa versao anterior aos baralhos e acabou de
 * enviar os cartoes dele.
 */
export function rowToCard(row: unknown, fallbackDeckId: string): Card | null {
  if (!isObject(row)) return null;

  return asCard(
    {
      ...baseFields(row),
      deckId: row.deck_id ?? null,
      front: row.front,
      back: row.back,
      due: row.due,
      stability: row.stability,
      difficulty: row.difficulty,
      elapsed_days: row.elapsed_days,
      scheduled_days: row.scheduled_days,
      learning_steps: row.learning_steps ?? 0,
      reps: row.reps,
      lapses: row.lapses,
      state: row.state,
      last_review: row.last_review ?? null,
      // Linha gravada por uma versao antiga do app nao tem as colunas novas: ela
      // e um cartao de frente e verso, que e o que ela sempre foi.
      kind: row.kind ?? 'basic',
      choices: row.choices ?? [],
      correctChoiceId: row.correct_choice_id ?? null,
      shuffleChoices: row.shuffle_choices ?? true,
      explanation: row.explanation ?? '',
      suspendedAt: row.suspended_at ?? null,
      pairId: row.pair_id ?? null,
    },
    fallbackDeckId,
  );
}

export function rowToReviewLog(row: unknown): ReviewLog | null {
  if (!isObject(row)) return null;

  return asReviewLog({
    ...baseFields(row),
    cardId: row.card_id,
    rating: row.rating,
    reviewedAt: row.reviewed_at,
    state: row.state,
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
  });
}

// ---------------------------------------------------------- marcadores

/**
 * O que ainda nao subiu: tudo que mudou no aparelho depois do ultimo envio.
 *
 * Funciona porque **toda** gravacao local carimba `updatedAt` - inclusive a
 * exclusao, que e so um campo preenchido. Comparar com o relogio do aparelho
 * aqui e seguro: e sempre o mesmo relogio nas duas pontas da conta.
 */
export function pickOutgoing<T extends SyncableRecord>(records: readonly T[], since: number): T[] {
  return records.filter((record) => record.updatedAt > since);
}

/** Novo marcador de envio: o maior `updatedAt` que acabou de subir. */
export function nextPushCursor(records: readonly SyncableRecord[], current: number): number {
  return records.reduce((max, record) => Math.max(max, record.updatedAt), current);
}

/** O carimbo do servidor de uma linha, em milissegundos. */
export function serverStamp(row: unknown): number | null {
  if (!isObject(row)) return null;

  const text = asText(row.server_updated_at);
  if (text === null) return null;

  const stamp = Date.parse(text);
  return Number.isNaN(stamp) ? null : stamp;
}

/**
 * Novo marcador de recebimento: o carimbo mais novo que o servidor mandou,
 * guardado como veio (texto), para voltar para ele sem perder precisao.
 */
export function nextPullCursor(rows: readonly unknown[], current: string | null): string | null {
  let bestText = current;
  let bestStamp = current === null ? -Infinity : Date.parse(current);
  if (Number.isNaN(bestStamp)) bestStamp = -Infinity;

  for (const row of rows) {
    const stamp = serverStamp(row);
    if (stamp === null || stamp <= bestStamp) continue;

    bestStamp = stamp;
    bestText = isObject(row) ? asText(row.server_updated_at) : null;
  }

  return bestText;
}

/**
 * De que ponto pedir os registros do servidor: o marcador menos a folga.
 * `null` significa "traga tudo" (primeira sincronizacao neste aparelho).
 */
export function pullSince(cursor: string | null): string | null {
  if (cursor === null) return null;

  const stamp = Date.parse(cursor);
  if (Number.isNaN(stamp)) return null;

  return new Date(stamp - PULL_OVERLAP_MS).toISOString();
}
