/**
 * Repositorio das revisoes espacadas.
 *
 * O calculo das datas vem de `domain/fsrs` (funcoes puras); aqui so se grava o
 * resultado. Agendar cria de uma vez as proximas revisoes previstas: cada uma
 * guarda a estabilidade e a dificuldade do momento, entao o app nunca precisa
 * refazer a conta desde o inicio.
 */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { ReviewStatus, ScheduledReview } from '../domain/types.ts';
import { DEFAULT_RETENTION, planReviews } from '../domain/fsrs/index.ts';
import { shiftDay } from '../domain/time.ts';

/** Quantas revisoes sao agendadas (e mostradas na previa) de uma vez. */
export const SCHEDULE_AHEAD = 3;

export interface ScheduleInput {
  subjectId: string;
  lessonId: string | null;
  title: string;
  estimatedMinutes: number;
  targetRetention?: number;
  /** Instante do estudo que acabou de acontecer. */
  from: number;
  /** Quantas revisoes agendar. */
  count?: number;
}

/** Agenda as proximas revisoes de um assunto. Devolve os registros criados. */
export async function scheduleReviews(input: ScheduleInput): Promise<ScheduledReview[]> {
  const timestamp = now();

  const plan = planReviews({
    from: input.from,
    count: input.count ?? SCHEDULE_AHEAD,
    targetRetention: input.targetRetention ?? DEFAULT_RETENTION,
  });

  const records: ScheduledReview[] = plan.map((step) => ({
    id: createId(),
    subjectId: input.subjectId,
    lessonId: input.lessonId,
    title: input.title,
    scheduledFor: step.dueAt,
    estimatedMinutes: input.estimatedMinutes,
    status: 'pending',
    targetRetention: input.targetRetention ?? DEFAULT_RETENTION,
    stability: step.state.stability,
    difficulty: step.state.difficulty,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  }));

  if (records.length > 0) await db.scheduledReviews.bulkAdd(records);

  return records;
}

/** Revisoes ativas, da mais proxima para a mais distante. */
export async function listReviews(): Promise<ScheduledReview[]> {
  const all = await db.scheduledReviews.toArray();
  return all
    .filter((review) => review.deletedAt === null)
    .sort((a, b) => a.scheduledFor - b.scheduledFor);
}

/** Revisoes pendentes marcadas para o dia de `ts` (ou antes: atrasadas). */
export async function listReviewsDueBy(ts: number): Promise<ScheduledReview[]> {
  const limit = shiftDay(ts, 1);
  const all = await listReviews();
  return all.filter((review) => review.status === 'pending' && review.scheduledFor < limit);
}

async function setStatus(id: string, status: ReviewStatus): Promise<void> {
  const timestamp = now();
  await db.scheduledReviews.update(id, { status, updatedAt: timestamp });
}

export async function completeReview(id: string): Promise<void> {
  await setStatus(id, 'completed');
}

/** Volta a revisao para pendente (desfazer). */
export async function reopenReview(id: string): Promise<void> {
  await setStatus(id, 'pending');
}

/** Se a aula ja tem revisao pendente, nao vale oferecer agendamento de novo. */
export async function hasPendingReviewForLesson(lessonId: string): Promise<boolean> {
  const all = await db.scheduledReviews.where('lessonId').equals(lessonId).toArray();
  return all.some((review) => review.deletedAt === null && review.status === 'pending');
}
