/** Repositorio de sessoes de estudo finalizadas. */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { Segment, StudySession } from '../domain/types.ts';
import { normalizeSegments, sessionRange } from '../domain/timer.ts';

/** Sessoes ativas, da mais recente para a mais antiga. */
export async function listSessions(): Promise<StudySession[]> {
  const all = await db.sessions.toArray();
  return sortByNewest(all.filter((session) => session.deletedAt === null));
}

/** Ordena pelo fim da sessao, da mais recente para a mais antiga. */
export function sortByNewest(sessions: readonly StudySession[]): StudySession[] {
  return [...sessions].sort((a, b) => {
    const endA = sessionRange(a)?.end ?? a.createdAt;
    const endB = sessionRange(b)?.end ?? b.createdAt;
    return endB - endA;
  });
}

export async function createSession(input: {
  subjectId: string | null;
  segments: readonly Segment[];
  source: 'timer' | 'manual';
  note?: string;
}): Promise<string | null> {
  const segments = normalizeSegments(input.segments);
  // Sessao sem tempo nenhum nao vira registro.
  if (segments.length === 0) return null;

  const timestamp = now();
  const id = createId();

  await db.sessions.add({
    id,
    subjectId: input.subjectId,
    segments,
    source: input.source,
    ...(input.note ? { note: input.note } : {}),
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  });

  return id;
}

export async function updateSessionSubject(id: string, subjectId: string | null): Promise<void> {
  await db.sessions.update(id, { subjectId, updatedAt: now() });
}

export async function deleteSession(id: string): Promise<void> {
  const timestamp = now();
  await db.sessions.update(id, { deletedAt: timestamp, updatedAt: timestamp });
}

export async function restoreSession(id: string): Promise<void> {
  await db.sessions.update(id, { deletedAt: null, updatedAt: now() });
}
