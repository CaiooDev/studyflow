/** Repositorio de aulas. */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { Lesson } from '../domain/types.ts';
import { activeInOrder, moveInList, nextOrder, normalizeName } from '../domain/subjects.ts';

export async function listLessons(subjectId: string): Promise<Lesson[]> {
  const all = await db.lessons.where('subjectId').equals(subjectId).toArray();
  return activeInOrder(all);
}

/** Cria varias aulas de uma vez, uma atras da outra no fim da lista. */
export async function addLessons(subjectId: string, titles: readonly string[]): Promise<number> {
  const clean = titles.map(normalizeName).filter((title) => title.length > 0);
  if (clean.length === 0) return 0;

  const timestamp = now();

  await db.transaction('rw', db.lessons, async () => {
    const existing = activeInOrder(await db.lessons.where('subjectId').equals(subjectId).toArray());
    const start = nextOrder(existing);

    await db.lessons.bulkAdd(
      clean.map((title, index) => ({
        id: createId(),
        subjectId,
        title,
        order: start + index,
        completedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      })),
    );
  });

  return clean.length;
}

/** Marca como concluida ou volta para pendente. */
export async function toggleLesson(id: string): Promise<void> {
  const timestamp = now();

  await db.transaction('rw', db.lessons, async () => {
    const lesson = await db.lessons.get(id);
    if (!lesson) return;

    await db.lessons.update(id, {
      completedAt: lesson.completedAt === null ? timestamp : null,
      updatedAt: timestamp,
    });
  });
}

export async function renameLesson(id: string, title: string): Promise<void> {
  const clean = normalizeName(title);
  if (clean.length === 0) return;

  await db.lessons.update(id, { title: clean, updatedAt: now() });
}

export async function deleteLesson(id: string): Promise<number> {
  const timestamp = now();
  await db.lessons.update(id, { deletedAt: timestamp, updatedAt: timestamp });
  return timestamp;
}

export async function restoreLesson(id: string): Promise<void> {
  await db.lessons.update(id, { deletedAt: null, updatedAt: now() });
}

/** Move a aula uma posicao para cima (-1) ou para baixo (+1) dentro da materia. */
export async function moveLesson(subjectId: string, id: string, direction: -1 | 1): Promise<void> {
  const timestamp = now();

  await db.transaction('rw', db.lessons, async () => {
    const current = activeInOrder(await db.lessons.where('subjectId').equals(subjectId).toArray());
    const moved = moveInList(current, id, direction);

    const changes = moved
      .map((lesson, index) => ({ lesson, index }))
      .filter(({ lesson, index }) => lesson.order !== index)
      .map(({ lesson, index }) => ({
        key: lesson.id,
        changes: { order: index, updatedAt: timestamp },
      }));

    await db.lessons.bulkUpdate(changes);
  });
}
