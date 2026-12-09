/**
 * Leitura defensiva de registros que vem de fora do app: o texto de um arquivo
 * de backup escolhido pela pessoa, ou uma linha devolvida pelo servidor da
 * sincronizacao. Em nenhum dos dois casos o conteudo e confiavel, e nos dois a
 * conferencia e a mesma - por isso ela mora aqui, num lugar so.
 *
 * Todo leitor devolve o registro pronto ou `null`. Nada e corrigido no caminho:
 * registro fora do formato e descartado, nunca remendado.
 *
 * Aqui tambem fica a regra de juntar dois lados (`mergeRecords`): ganha quem
 * tem o `updatedAt` maior (_last-write-wins_). E a mesma regra para o backup em
 * arquivo e para a sincronizacao na nuvem.
 */
import { isBlankCardText } from './cards/text.ts';
import { clampNewPerDay, DEFAULT_NEW_PER_DAY } from './cards/settings.ts';
import { asDeckLanguage } from './decks.ts';
import { isClockTime } from './timeinput.ts';
import type {
  Card,
  CardChoice,
  CardKind,
  CardRating,
  CardState,
  Deck,
  FsrsState,
  Lesson,
  QuestionLog,
  ReviewLog,
  ReviewSource,
  ReviewStatus,
  ScheduledReview,
  StudySession,
  Segment,
  Subject,
  SyncableRecord,
} from './types.ts';

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Numero ou null, como em `deletedAt` e `completedAt`. */
export function asStamp(value: unknown): number | null | undefined {
  if (value === null) return null;
  const number = asNumber(value);
  return number === null ? undefined : number;
}

/**
 * Texto, null quando ausente, ou `undefined` quando veio algo que nao e texto
 * (arquivo estragado). Serve para os campos opcionais que apontam para outro
 * registro, como `sessionId` e `subjectId`.
 */
export function optionalText(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value : undefined;
}

/** Campos que todo registro sincronizavel tem. */
export function asSyncable(value: Record<string, unknown>): SyncableRecord | null {
  const id = asText(value.id);
  const createdAt = asNumber(value.createdAt);
  const updatedAt = asNumber(value.updatedAt);
  const deletedAt = asStamp(value.deletedAt);

  if (id === null || id === '' || createdAt === null || updatedAt === null) return null;
  if (deletedAt === undefined) return null;

  return { id, createdAt, updatedAt, deletedAt };
}

export function asSubject(value: unknown): Subject | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const name = asText(value.name);
  const color = asText(value.color);
  const order = asNumber(value.order);
  const archivedAt = asStamp(value.archivedAt);
  const icon = asText(value.icon);

  if (!base || name === null || color === null || order === null) return null;

  return {
    ...base,
    name,
    color,
    order,
    archivedAt: archivedAt ?? null,
    ...(icon === null ? {} : { icon }),
  };
}

/**
 * Um baralho.
 *
 * O limite de novos por dia e o idioma passam por leitura desconfiada em vez de
 * serem recusados: um arquivo com `newPerDay: 9999` nao e um arquivo invalido,
 * e um idioma que o app nao conhece so quer dizer que aquele baralho fica sem o
 * botao de ouvir.
 */
export function asDeck(value: unknown): Deck | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const name = asText(value.name);
  const color = asText(value.color);
  const order = asNumber(value.order);
  const subjectId = optionalText(value.subjectId);
  const newPerDay = asNumber(value.newPerDay);

  if (!base || name === null || name.trim() === '' || color === null) return null;
  if (order === null) return null;
  // Baralho solto e normal; `subjectId` que exista e nao seja texto, nao.
  if (subjectId === undefined || subjectId === '') return null;

  return {
    ...base,
    name,
    color,
    icon: asText(value.icon) ?? '',
    subjectId,
    newPerDay: clampNewPerDay(newPerDay ?? DEFAULT_NEW_PER_DAY),
    order,
    language: asDeckLanguage(value.language),
  };
}

export function asLesson(value: unknown): Lesson | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const subjectId = asText(value.subjectId);
  const title = asText(value.title);
  const order = asNumber(value.order);
  const completedAt = asStamp(value.completedAt);

  if (!base || subjectId === null || title === null || order === null) return null;
  if (completedAt === undefined) return null;

  return { ...base, subjectId, title, order, completedAt };
}

export function asSegments(value: unknown): Segment[] | null {
  if (!Array.isArray(value)) return null;

  const segments: Segment[] = [];
  for (const item of value) {
    if (!isObject(item)) return null;
    const start = asNumber(item.start);
    const end = asNumber(item.end);
    if (start === null || end === null) return null;
    segments.push({ start, end });
  }

  return segments;
}

export function asSession(value: unknown): StudySession | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const segments = asSegments(value.segments);
  const source = value.source === 'timer' || value.source === 'manual' ? value.source : null;
  const note = asText(value.note);

  if (!base || segments === null || source === null) return null;

  // Sessao sem materia e normal, mas um `subjectId` que exista e nao seja
  // texto significa arquivo estragado: melhor jogar o registro fora.
  let subjectId: string | null = null;
  if (value.subjectId !== null && value.subjectId !== undefined) {
    subjectId = asText(value.subjectId);
    if (subjectId === null) return null;
  }

  return {
    ...base,
    subjectId,
    segments,
    source,
    ...(note === null ? {} : { note }),
  };
}

export function asQuestionLog(value: unknown): QuestionLog | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const totalQuestions = asNumber(value.totalQuestions);
  const correctQuestions = asStamp(value.correctQuestions);

  if (!base || totalQuestions === null || totalQuestions < 0) return null;
  if (correctQuestions === undefined) return null;
  if (correctQuestions !== null && correctQuestions > totalQuestions) return null;

  // Sessao e materia sao opcionais, mas um valor que exista e nao seja texto
  // significa arquivo estragado: melhor jogar o registro fora.
  const sessionId = optionalText(value.sessionId);
  const subjectId = optionalText(value.subjectId);
  if (sessionId === undefined || subjectId === undefined) return null;

  return {
    ...base,
    sessionId,
    subjectId,
    totalQuestions,
    correctQuestions,
    isCorrectRequired: value.isCorrectRequired === true,
  };
}

export function asReviewStatus(value: unknown): ReviewStatus | null {
  return value === 'pending' || value === 'completed' || value === 'skipped' ? value : null;
}

/**
 * Hora de comecar, "HH:mm". Ausente vira `null`: e assim que um registro
 * gravado antes de o campo existir (ou um arquivo de backup antigo) continua
 * sendo lido. Texto que nao e horario, isso sim, estraga o registro.
 */
export function asClockTime(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return undefined;

  return isClockTime(value) ? value : undefined;
}

/** Origem da tarefa. Ausente e sempre `fsrs`: o plano a mao nao existia antes. */
export function asReviewSource(value: unknown): ReviewSource | undefined {
  if (value === null || value === undefined) return 'fsrs';

  return value === 'fsrs' || value === 'manual' ? value : undefined;
}

export function asScheduledReview(value: unknown): ScheduledReview | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const subjectId = optionalText(value.subjectId);
  const title = asText(value.title);
  const scheduledFor = asNumber(value.scheduledFor);
  const estimatedMinutes = asNumber(value.estimatedMinutes);
  const status = asReviewStatus(value.status);
  const targetRetention = asNumber(value.targetRetention);
  const stability = asNumber(value.stability);
  const difficulty = asNumber(value.difficulty);
  const lessonId = optionalText(value.lessonId);
  const startTime = asClockTime(value.startTime);
  const source = asReviewSource(value.source);

  if (!base || subjectId === undefined || subjectId === '' || title === null) return null;
  if (scheduledFor === null || estimatedMinutes === null || status === null) return null;
  if (targetRetention === null || stability === null || difficulty === null) return null;
  if (lessonId === undefined || startTime === undefined || source === undefined) return null;

  return {
    ...base,
    subjectId,
    lessonId,
    title,
    scheduledFor,
    startTime,
    estimatedMinutes,
    status,
    targetRetention,
    stability,
    difficulty,
    source,
  };
}

// ------------------------------------------------------------------ cartoes

/** Fase do aprendizado: 0 novo, 1 aprendendo, 2 revisao, 3 reaprendendo. */
export function asCardState(value: unknown): CardState | null {
  return value === 0 || value === 1 || value === 2 || value === 3 ? value : null;
}

/** Nota de uma resposta: 1 a 4. */
export function asCardRating(value: unknown): CardRating | null {
  return value === 1 || value === 2 || value === 3 || value === 4 ? value : null;
}

/**
 * O estado FSRS de um cartao.
 *
 * `learning_steps` entrou no formato depois dos outros campos, entao ausente
 * vale zero - o resto e obrigatorio, porque um cartao com a estabilidade
 * faltando nao pode ser agendado e nao faria sentido remendar com um palpite.
 */
export function asFsrsState(value: Record<string, unknown>): FsrsState | null {
  const due = asNumber(value.due);
  const stability = asNumber(value.stability);
  const difficulty = asNumber(value.difficulty);
  const elapsedDays = asNumber(value.elapsed_days);
  const scheduledDays = asNumber(value.scheduled_days);
  const reps = asNumber(value.reps);
  const lapses = asNumber(value.lapses);
  const state = asCardState(value.state);
  const lastReview = asStamp(value.last_review);
  const learningSteps = asNumber(value.learning_steps) ?? 0;

  if (due === null || stability === null || difficulty === null) return null;
  if (elapsedDays === null || scheduledDays === null) return null;
  if (reps === null || lapses === null || state === null) return null;
  if (lastReview === undefined) return null;
  if (stability < 0 || difficulty < 0 || reps < 0 || lapses < 0) return null;

  return {
    due,
    stability,
    difficulty,
    elapsed_days: elapsedDays,
    scheduled_days: scheduledDays,
    learning_steps: learningSteps,
    reps,
    lapses,
    state,
    last_review: lastReview,
  };
}

/**
 * As alternativas de um cartao de multipla escolha.
 *
 * Alternativa sem texto, repetida ou com id repetido some: um cartao com duas
 * letras "b" nao tem como dizer qual delas e a correta. Lista que nao e lista
 * vira lista vazia, e o cartao cai no tratamento de "escolha sem alternativa"
 * logo abaixo.
 */
export function asCardChoices(value: unknown): CardChoice[] {
  if (!Array.isArray(value)) return [];

  const choices: CardChoice[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (!isObject(item)) continue;

    const id = asText(item.id);
    const text = asText(item.text);

    if (id === null || id === '' || text === null || isBlankCardText(text)) continue;
    if (seen.has(id)) continue;

    seen.add(id);
    choices.push({ id, text });
  }

  return choices;
}

/**
 * Um cartao.
 *
 * Os campos da multipla escolha entraram no formato depois dos outros, entao
 * ausentes valem o cartao comum de frente e verso - e assim um backup feito
 * antes desta versao continua abrindo. Cartao que **diz** ser de multipla
 * escolha mas chega sem alternativas, ou com a correta apontando para o nada,
 * e recusado: mostra-lo seria uma pergunta sem resposta possivel.
 *
 * O `fallbackDeckId` e para onde vai o cartao que chega **sem baralho**: e o
 * caso de todo backup feito antes dos baralhos existirem. Recusar esses
 * cartoes perderia o estudo de quem abriu um arquivo antigo, e inventar um id
 * aqui criaria um cartao apontando para um baralho que nao esta no banco -
 * entao quem chama garante o baralho de destino e passa o id dele.
 */
export function asCard(value: unknown, fallbackDeckId: string): Card | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const fsrs = asFsrsState(value);
  const front = asText(value.front);
  const back = asText(value.back);
  const deckId = optionalText(value.deckId);
  const pairId = optionalText(value.pairId);
  const suspendedAt = asStamp(value.suspendedAt ?? null);

  if (!base || fsrs === null || front === null || back === null) return null;
  // Texto que nao e texto e arquivo estragado; ausente e arquivo antigo.
  if (deckId === undefined || pairId === undefined) return null;
  // Cartao sem pergunta ou sem resposta nao e cartao. "So espaco" tambem nao.
  if (isBlankCardText(front) || isBlankCardText(back)) return null;
  if (suspendedAt === undefined) return null;

  const deck = deckId === null || deckId === '' ? fallbackDeckId : deckId;
  const kind: CardKind = value.kind === 'choice' ? 'choice' : 'basic';
  const explanation = asText(value.explanation) ?? '';

  if (kind === 'basic') {
    return {
      ...base,
      ...fsrs,
      deckId: deck,
      front,
      back,
      kind,
      choices: [],
      correctChoiceId: null,
      shuffleChoices: true,
      explanation,
      suspendedAt,
      pairId,
    };
  }

  const choices = asCardChoices(value.choices);
  const correctChoiceId = optionalText(value.correctChoiceId);

  if (choices.length < 2) return null;
  if (correctChoiceId === undefined || correctChoiceId === null) return null;
  if (!choices.some((choice) => choice.id === correctChoiceId)) return null;

  return {
    ...base,
    ...fsrs,
    deckId: deck,
    front,
    back,
    kind,
    choices,
    correctChoiceId,
    // Ausente = embaralha, que e o padrao de quem cria um cartao na tela.
    shuffleChoices: value.shuffleChoices !== false,
    explanation,
    suspendedAt,
    pairId,
  };
}

/**
 * Uma resposta do historico.
 *
 * O registro e so de acrescentar, entao `deletedAt` e sempre null e
 * `updatedAt` e sempre igual ao `createdAt`. Mesmo assim os dois campos passam
 * pela mesma conferencia dos outros: o que chega de fora e so um texto, e nada
 * garante que seja o que diz ser.
 */
export function asReviewLog(value: unknown): ReviewLog | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const cardId = asText(value.cardId);
  const rating = asCardRating(value.rating);
  const reviewedAt = asNumber(value.reviewedAt);
  const state = asCardState(value.state);
  const due = asNumber(value.due);
  const stability = asNumber(value.stability);
  const difficulty = asNumber(value.difficulty);
  const elapsedDays = asNumber(value.elapsed_days);
  const scheduledDays = asNumber(value.scheduled_days);

  if (!base || cardId === null || cardId === '' || rating === null) return null;
  if (reviewedAt === null || state === null || due === null) return null;
  if (stability === null || difficulty === null) return null;
  if (elapsedDays === null || scheduledDays === null) return null;

  return {
    ...base,
    cardId,
    rating,
    reviewedAt,
    state,
    due,
    stability,
    difficulty,
    elapsed_days: elapsedDays,
    scheduled_days: scheduledDays,
  };
}

export function readList<T>(
  value: unknown,
  read: (item: unknown) => T | null,
): { items: T[]; skipped: number } {
  if (!Array.isArray(value)) return { items: [], skipped: 0 };

  const items: T[] = [];
  let skipped = 0;

  for (const item of value) {
    const parsed = read(item);
    if (parsed) items.push(parsed);
    else skipped += 1;
  }

  return { items, skipped };
}

export interface MergeResult<T> {
  /** So os registros que precisam ser gravados. */
  changed: T[];
  added: number;
  updated: number;
}

/**
 * Junta o que veio do arquivo com o que ja esta no aparelho.
 *
 * Nada e apagado: registro que existe so no aparelho fica como esta. Quando o
 * mesmo id esta nos dois lados, ganha o `updatedAt` mais novo - e empate fica
 * com o que esta no aparelho, para importar duas vezes nao mudar nada.
 */
export function mergeRecords<T extends SyncableRecord>(
  current: readonly T[],
  incoming: readonly T[],
): MergeResult<T> {
  const byId = new Map(current.map((record) => [record.id, record]));
  const changed: T[] = [];
  let added = 0;
  let updated = 0;

  for (const record of incoming) {
    const existing = byId.get(record.id);

    if (!existing) {
      changed.push(record);
      added += 1;
      continue;
    }

    if (record.updatedAt > existing.updatedAt) {
      changed.push(record);
      updated += 1;
    }
  }

  return { changed, added, updated };
}
