/**
 * Backup em arquivo JSON: exportar, ler e juntar com o que ja existe.
 *
 * Duas coisas moram aqui de proposito. A primeira e que o texto de um arquivo
 * escolhido pelo usuario vem de fora do app: nada e confiado, todo registro e
 * conferido campo por campo antes de chegar perto do banco. A segunda e a
 * regra de juntar: ganha o registro alterado por ultimo (`updatedAt` maior).
 * E a mesma regra que a sincronizacao da v2 vai usar, entao ela ja nasce aqui,
 * pura e testada.
 */
import type {
  Lesson,
  QuestionLog,
  ReviewStatus,
  ScheduledReview,
  StudySession,
  Segment,
  Subject,
  SyncableRecord,
} from './types.ts';

export const BACKUP_APP = 'studyflow';

/** Versao do formato do arquivo. Sobe se o formato mudar de um jeito quebrado. */
export const BACKUP_FORMAT = 1;

export interface BackupData {
  subjects: Subject[];
  lessons: Lesson[];
  sessions: StudySession[];
  /**
   * Questoes resolvidas. Chegou depois do formato 1, entao um arquivo antigo
   * simplesmente nao tem essa lista - e ler isso como "nenhuma questao" esta
   * certo, por isso o numero do formato nao precisou subir.
   */
  questionLogs: QuestionLog[];
  /** Revisoes espacadas. Tambem chegou depois do formato 1. */
  scheduledReviews: ScheduledReview[];
}

export interface BackupFile {
  app: string;
  format: number;
  /** Quando o arquivo foi gerado (epoch em milissegundos). */
  exportedAt: number;
  /** Versao do app que gerou o arquivo, so para quem for ler. */
  appVersion: string;
  data: BackupData;
}

export function buildBackup(
  data: BackupData,
  meta: { exportedAt: number; appVersion: string },
): BackupFile {
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: meta.exportedAt,
    appVersion: meta.appVersion,
    data,
  };
}

/** Nome do arquivo baixado: "studyflow-2026-12-03.json". */
export function backupFileName(exportedAt: number): string {
  const date = new Date(exportedAt);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `studyflow-${date.getFullYear()}-${month}-${day}.json`;
}

// ------------------------------------------------------------ conferencia

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Numero ou null, como em `deletedAt` e `completedAt`. */
function asStamp(value: unknown): number | null | undefined {
  if (value === null) return null;
  const number = asNumber(value);
  return number === null ? undefined : number;
}

/**
 * Texto, null quando ausente, ou `undefined` quando veio algo que nao e texto
 * (arquivo estragado). Serve para os campos opcionais que apontam para outro
 * registro, como `sessionId` e `subjectId`.
 */
function optionalText(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value : undefined;
}

/** Campos que todo registro sincronizavel tem. */
function asSyncable(value: Record<string, unknown>): SyncableRecord | null {
  const id = asText(value.id);
  const createdAt = asNumber(value.createdAt);
  const updatedAt = asNumber(value.updatedAt);
  const deletedAt = asStamp(value.deletedAt);

  if (id === null || id === '' || createdAt === null || updatedAt === null) return null;
  if (deletedAt === undefined) return null;

  return { id, createdAt, updatedAt, deletedAt };
}

function asSubject(value: unknown): Subject | null {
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

function asLesson(value: unknown): Lesson | null {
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

function asSegments(value: unknown): Segment[] | null {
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

function asSession(value: unknown): StudySession | null {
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

function asQuestionLog(value: unknown): QuestionLog | null {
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

function asReviewStatus(value: unknown): ReviewStatus | null {
  return value === 'pending' || value === 'completed' || value === 'skipped' ? value : null;
}

function asScheduledReview(value: unknown): ScheduledReview | null {
  if (!isObject(value)) return null;

  const base = asSyncable(value);
  const subjectId = asText(value.subjectId);
  const title = asText(value.title);
  const scheduledFor = asNumber(value.scheduledFor);
  const estimatedMinutes = asNumber(value.estimatedMinutes);
  const status = asReviewStatus(value.status);
  const targetRetention = asNumber(value.targetRetention);
  const stability = asNumber(value.stability);
  const difficulty = asNumber(value.difficulty);
  const lessonId = optionalText(value.lessonId);

  if (!base || subjectId === null || subjectId === '' || title === null) return null;
  if (scheduledFor === null || estimatedMinutes === null || status === null) return null;
  if (targetRetention === null || stability === null || difficulty === null) return null;
  if (lessonId === undefined) return null;

  return {
    ...base,
    subjectId,
    lessonId,
    title,
    scheduledFor,
    estimatedMinutes,
    status,
    targetRetention,
    stability,
    difficulty,
  };
}

export interface BackupParsed {
  file: BackupFile;
  /** Registros jogados fora por estarem fora do formato. */
  skipped: number;
}

export type BackupParseResult = { ok: true; parsed: BackupParsed } | { ok: false; error: string };

const NOT_A_BACKUP = 'Esse arquivo não parece um backup do StudyFlow.';

function readList<T>(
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

/** Le o texto de um arquivo escolhido pelo usuario. */
export function parseBackup(text: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Esse arquivo não é um JSON válido.' };
  }

  if (!isObject(raw) || raw.app !== BACKUP_APP) return { ok: false, error: NOT_A_BACKUP };

  const format = asNumber(raw.format);
  if (format === null) return { ok: false, error: NOT_A_BACKUP };
  if (format > BACKUP_FORMAT) {
    return { ok: false, error: 'Esse backup foi feito por uma versão mais nova do app.' };
  }

  if (!isObject(raw.data)) return { ok: false, error: NOT_A_BACKUP };

  const subjects = readList(raw.data.subjects, asSubject);
  const lessons = readList(raw.data.lessons, asLesson);
  const sessions = readList(raw.data.sessions, asSession);
  const questionLogs = readList(raw.data.questionLogs, asQuestionLog);
  const scheduledReviews = readList(raw.data.scheduledReviews, asScheduledReview);

  return {
    ok: true,
    parsed: {
      file: {
        app: BACKUP_APP,
        format,
        exportedAt: asNumber(raw.exportedAt) ?? 0,
        appVersion: asText(raw.appVersion) ?? '',
        data: {
          subjects: subjects.items,
          lessons: lessons.items,
          sessions: sessions.items,
          questionLogs: questionLogs.items,
          scheduledReviews: scheduledReviews.items,
        },
      },
      skipped:
        subjects.skipped +
        lessons.skipped +
        sessions.skipped +
        questionLogs.skipped +
        scheduledReviews.skipped,
    },
  };
}

// ------------------------------------------------------------------ juntar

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
