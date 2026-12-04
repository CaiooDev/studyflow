/**
 * Regras das revisoes espacadas que nao sao a matematica do FSRS (essa fica em
 * `domain/fsrs`): o tempo estimado por revisao e a montagem do plano do dia.
 * Funcoes puras, sem React e sem banco.
 */
import type { ScheduledReview } from './types.ts';
import { shiftDay, startOfDay } from './time.ts';
import { splitTime } from './timeinput.ts';

/** Minutos sugeridos por revisao, quando a pessoa nao mexe no campo. */
export const DEFAULT_ESTIMATED_MINUTES = 20;

export const MIN_ESTIMATED_MINUTES = 1;
/** 10 h e um limite generoso: acima disso e erro de digitacao. */
export const MAX_ESTIMATED_MINUTES = 600;

/** Inteiro de minutos escrito num campo de texto, ou null se nao der. */
export function parseEstimatedMinutes(text: string): number | null {
  const clean = text.trim();
  if (!/^\d+$/.test(clean)) return null;

  const value = Number(clean);
  if (!Number.isSafeInteger(value)) return null;
  if (value < MIN_ESTIMATED_MINUTES || value > MAX_ESTIMATED_MINUTES) return null;

  return value;
}

/** Aviso para a tela, ou null quando o valor serve. */
export function validateEstimatedMinutes(text: string): string | null {
  if (text.trim() === '') return 'Informe quantos minutos cada revisão deve levar.';
  if (parseEstimatedMinutes(text) === null) {
    return `Use um número inteiro de ${MIN_ESTIMATED_MINUTES} a ${MAX_ESTIMATED_MINUTES} minutos.`;
  }

  return null;
}

/** Titulo de uma tarefa escrita a mao sem materia. */
export const FREE_STUDY_TITLE = 'Estudo livre';

/**
 * Titulo da tarefa escrita a mao no plano.
 *
 * Escrever o que estudar e opcional: quem marca "Cálculo I" na quinta as 9h ja
 * disse o suficiente. Sem texto, o titulo e o nome da materia - e, sem materia
 * nenhuma, "Estudo livre".
 */
export function planItemTitle(typed: string, subjectName: string | null): string {
  const clean = typed.trim();
  if (clean !== '') return clean;

  return subjectName ?? FREE_STUDY_TITLE;
}

/** Retencao alvo em texto: 0.9 vira "90%". */
export function formatRetention(retention: number): string {
  return `${Math.round(retention * 100)}%`;
}

// -------------------------------------------------------- plano de um dia

/**
 * De onde a tarefa veio: uma revisao marcada pelo FSRS, um plano escrito a mao
 * no calendario, ou uma aula ainda pendente da materia.
 */
export type PlanItemKind = 'review' | 'plan' | 'lesson';

export interface PlanItem {
  /** Id do registro de origem: a revisao ou a aula. */
  id: string;
  kind: PlanItemKind;
  /** `null` num plano escrito a mao sem materia. */
  subjectId: string | null;
  title: string;
  /** Minutos reservados (revisao) ou null (aula nova, sem estimativa). */
  estimatedMinutes: number | null;
  /** Hora de comecar, "HH:mm", quando a tarefa tem hora marcada. */
  startTime: string | null;
  done: boolean;
  /** Revisao que ficou para tras: estava marcada para um dia anterior. */
  overdue: boolean;
}

export interface DayPlan {
  items: PlanItem[];
  done: number;
  total: number;
}

export interface DayPlanInput {
  /** Qualquer instante do dia mostrado. */
  day: number;
  /** Agora, para saber se o dia mostrado e hoje. */
  today: number;
  /** Revisoes ativas (ja sem as excluidas). */
  reviews: readonly ScheduledReview[];
  /** Aulas ativas, na ordem em que aparecem na materia. */
  lessons: readonly PlanLesson[];
  /** Materias ativas, na ordem da lista. */
  subjectIds: readonly string[];
  /** Quantas aulas novas entram no plano. */
  lessonLimit?: number;
}

/** O que o plano precisa saber de uma aula. */
export interface PlanLesson {
  id: string;
  subjectId: string;
  title: string;
  completedAt: number | null;
}

/** Quantas aulas novas entram no plano do dia, quando nao se diz outro numero. */
export const DEFAULT_LESSON_LIMIT = 3;

/**
 * Monta a lista de tarefas de um dia: as revisoes espacadas marcadas para ele
 * (mais as atrasadas, quando o dia mostrado e hoje) e, em seguida, as primeiras
 * aulas pendentes de cada materia.
 *
 * Regras que valem a pena guardar:
 * - revisao de materia que nao existe mais fica de fora;
 * - revisao pendente de um dia que passou aparece em **hoje**, marcada como
 *   atrasada, e nao no dia em que foi marcada (senao ela desapareceria);
 * - aula pendente so entra no plano de hoje - ela nao tem dia marcado;
 * - tarefa com hora marcada vem antes das sem hora, na ordem do relogio;
 * - o que ja foi concluido continua na lista, no fim, para o contador do
 *   cabecalho ("2 de 5") fazer sentido;
 * - revisao dispensada (`skipped`) sai da lista.
 */
export function buildDayPlan(input: DayPlanInput): DayPlan {
  const active = new Set(input.subjectIds);
  const day = startOfDay(input.day);
  const isToday = day === startOfDay(input.today);
  const limit = input.lessonLimit ?? DEFAULT_LESSON_LIMIT;

  const pendingReviews: PlanItem[] = [];
  const pendingLessons: PlanItem[] = [];
  const finished: PlanItem[] = [];

  const sortedReviews = [...input.reviews].sort((a, b) => a.scheduledFor - b.scheduledFor);

  for (const review of sortedReviews) {
    if (review.deletedAt !== null || review.status === 'skipped') continue;
    // Plano sem materia nao depende de materia nenhuma existir.
    if (review.subjectId !== null && !active.has(review.subjectId)) continue;

    const scheduledDay = startOfDay(review.scheduledFor);
    const overdue = scheduledDay < day;

    // Atrasada so aparece em hoje; no dia marcado, qualquer status aparece.
    if (overdue && !(isToday && review.status === 'pending')) continue;
    if (!overdue && scheduledDay !== day) continue;

    const item: PlanItem = {
      id: review.id,
      kind: review.source === 'manual' ? 'plan' : 'review',
      subjectId: review.subjectId,
      title: review.title,
      estimatedMinutes: review.estimatedMinutes,
      startTime: review.startTime,
      done: review.status === 'completed',
      overdue,
    };

    if (item.done) finished.push(item);
    else pendingReviews.push(item);
  }

  // Quem tem hora marcada vem primeiro, na ordem do relogio.
  pendingReviews.sort(byStartTime);

  if (isToday) {
    const dayEnd = shiftDay(day, 1);
    const used = new Set<string>();

    // Aula concluida hoje continua na lista, para o contador fechar.
    for (const lesson of input.lessons) {
      if (!active.has(lesson.subjectId)) continue;
      if (lesson.completedAt === null) continue;
      if (lesson.completedAt < day || lesson.completedAt >= dayEnd) continue;

      used.add(lesson.subjectId);
      finished.push(toLessonItem(lesson, true));
    }

    // Uma aula nova por materia, na ordem das materias, ate o limite.
    for (const subjectId of input.subjectIds) {
      if (pendingLessons.length >= limit) break;
      if (used.has(subjectId)) continue;

      const next = input.lessons.find(
        (lesson) => lesson.subjectId === subjectId && lesson.completedAt === null,
      );

      if (next) pendingLessons.push(toLessonItem(next, false));
    }
  }

  const items = [...pendingReviews, ...pendingLessons, ...finished];

  return { items, done: finished.length, total: items.length };
}

/** Minutos desde a meia-noite, ou `null` quando a tarefa nao tem hora. */
function minuteOfDay(item: PlanItem): number | null {
  if (item.startTime === null) return null;

  const parts = splitTime(item.startTime);

  return parts === null ? null : parts.hour * 60 + parts.minute;
}

/** Com hora marcada primeiro, na ordem do relogio; sem hora, no fim. */
function byStartTime(a: PlanItem, b: PlanItem): number {
  const first = minuteOfDay(a);
  const second = minuteOfDay(b);

  if (first === null && second === null) return 0;
  if (first === null) return 1;
  if (second === null) return -1;

  return first - second;
}

function toLessonItem(lesson: PlanLesson, done: boolean): PlanItem {
  return {
    id: lesson.id,
    kind: 'lesson',
    subjectId: lesson.subjectId,
    title: lesson.title,
    estimatedMinutes: null,
    startTime: null,
    done,
    overdue: false,
  };
}
