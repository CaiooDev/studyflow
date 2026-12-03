/**
 * Repositorio de materias. Nenhum componente fala com o Dexie direto:
 * tudo passa por aqui.
 */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { Subject } from '../domain/types.ts';
import { activeInOrder, moveInList, nextOrder, normalizeName } from '../domain/subjects.ts';

export async function listSubjects(): Promise<Subject[]> {
  const all = await db.subjects.toArray();
  return activeInOrder(all);
}

export async function getSubject(id: string): Promise<Subject | undefined> {
  const subject = await db.subjects.get(id);
  return subject && subject.deletedAt === null ? subject : undefined;
}

export async function createSubject(input: { name: string; color: string }): Promise<string> {
  const timestamp = now();
  const id = createId();

  await db.transaction('rw', db.subjects, async () => {
    const existing = activeInOrder(await db.subjects.toArray());
    await db.subjects.add({
      id,
      name: normalizeName(input.name),
      color: input.color,
      order: nextOrder(existing),
      archivedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    });
  });

  return id;
}

export async function updateSubject(
  id: string,
  changes: { name?: string; color?: string },
): Promise<void> {
  const patch: Partial<Subject> = { updatedAt: now() };
  if (changes.name !== undefined) patch.name = normalizeName(changes.name);
  if (changes.color !== undefined) patch.color = changes.color;

  await db.subjects.update(id, patch);
}

/**
 * Exclusao "mole": a materia e as aulas dela recebem o mesmo carimbo de tempo.
 * O carimbo devolvido e o que permite desfazer so o que foi excluido agora.
 */
export async function deleteSubject(id: string): Promise<number> {
  const timestamp = now();

  await db.transaction('rw', db.subjects, db.lessons, async () => {
    await db.subjects.update(id, { deletedAt: timestamp, updatedAt: timestamp });

    const lessons = await db.lessons.where('subjectId').equals(id).toArray();
    const active = lessons.filter((lesson) => lesson.deletedAt === null);
    await db.lessons.bulkUpdate(
      active.map((lesson) => ({
        key: lesson.id,
        changes: { deletedAt: timestamp, updatedAt: timestamp },
      })),
    );
  });

  return timestamp;
}

/** Desfaz a exclusao: volta a materia e exatamente as aulas que sumiram com ela. */
export async function restoreSubject(id: string, deletedAt: number): Promise<void> {
  const timestamp = now();

  await db.transaction('rw', db.subjects, db.lessons, async () => {
    await db.subjects.update(id, { deletedAt: null, updatedAt: timestamp });

    const lessons = await db.lessons.where('subjectId').equals(id).toArray();
    const removedTogether = lessons.filter((lesson) => lesson.deletedAt === deletedAt);
    await db.lessons.bulkUpdate(
      removedTogether.map((lesson) => ({
        key: lesson.id,
        changes: { deletedAt: null, updatedAt: timestamp },
      })),
    );
  });
}

/** Move a materia uma posicao para cima (-1) ou para baixo (+1). */
export async function moveSubject(id: string, direction: -1 | 1): Promise<void> {
  const timestamp = now();

  await db.transaction('rw', db.subjects, async () => {
    const current = activeInOrder(await db.subjects.toArray());
    const moved = moveInList(current, id, direction);

    // So grava quem realmente mudou de lugar.
    const changes = moved
      .map((subject, index) => ({ subject, index }))
      .filter(({ subject, index }) => subject.order !== index)
      .map(({ subject, index }) => ({
        key: subject.id,
        changes: { order: index, updatedAt: timestamp },
      }));

    await db.subjects.bulkUpdate(changes);
  });
}
