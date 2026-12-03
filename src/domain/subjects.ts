/**
 * Regras de negocio de materias e aulas: funcoes puras, sem React e sem banco.
 */
import type { Lesson, Subject } from './types.ts';
import { SUBJECT_COLORS } from './types.ts';

export interface Progress {
  done: number;
  total: number;
  /** 0 a 1. Materia sem aulas vale 0. */
  ratio: number;
  /** 0 a 100, arredondado. */
  percent: number;
}

/**
 * Progresso de uma materia: aulas concluidas sobre o total de aulas ativas.
 * Nunca e guardado no banco - sempre sai daqui.
 */
export function computeProgress(lessons: readonly Lesson[]): Progress {
  const active = lessons.filter((lesson) => lesson.deletedAt === null);
  const total = active.length;
  const done = active.filter((lesson) => lesson.completedAt !== null).length;
  const ratio = total === 0 ? 0 : done / total;

  return { done, total, ratio, percent: Math.round(ratio * 100) };
}

/** So os registros ativos, ja na ordem da lista. */
export function activeInOrder<T extends { order: number; deletedAt: number | null }>(
  records: readonly T[],
): T[] {
  return records.filter((r) => r.deletedAt === null).sort((a, b) => a.order - b.order);
}

/** Proxima posicao livre: vai para o fim da lista. */
export function nextOrder(records: readonly { order: number }[]): number {
  return records.reduce((max, record) => Math.max(max, record.order + 1), 0);
}

/**
 * Move um item uma posicao para cima (-1) ou para baixo (+1) e devolve a lista
 * inteira renumerada de 0 em diante. Nas pontas, devolve a lista como estava.
 */
export function moveInList<T extends { id: string }>(
  items: readonly T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const from = items.findIndex((item) => item.id === id);
  if (from === -1) return [...items];

  const to = from + direction;
  if (to < 0 || to >= items.length) return [...items];

  const reordered = [...items];
  const moved = reordered[from];
  const target = reordered[to];
  if (!moved || !target) return [...items];

  reordered[from] = target;
  reordered[to] = moved;
  return reordered;
}

/** Renumera a lista: a posicao de cada item passa a ser o seu indice. */
export function renumber<T extends { order: number }>(items: readonly T[]): T[] {
  return items.map((item, index) => ({ ...item, order: index }));
}

/** Tira espacos sobrando. O nome vazio e rejeitado na validacao. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export const MAX_NAME_LENGTH = 60;
export const MAX_BULK_LESSONS = 200;

/** Mensagem de erro do nome, ou null se estiver bom. */
export function validateName(name: string): string | null {
  const normalized = normalizeName(name);
  if (normalized.length === 0) return 'Escreva um nome.';
  if (normalized.length > MAX_NAME_LENGTH) return `No maximo ${MAX_NAME_LENGTH} caracteres.`;
  return null;
}

/**
 * Titulos de varias aulas de uma vez: "Aula 01" ate "Aula N".
 * O numero de digitos acompanha o total, para a lista ficar alinhada:
 * 9 aulas viram "Aula 1".."Aula 9"; 10 viram "Aula 01".."Aula 10".
 *
 * `startAt` permite continuar de onde a materia parou.
 */
export function buildLessonTitles(count: number, prefix = 'Aula', startAt = 1): string[] {
  const total = Math.min(Math.max(Math.trunc(count), 0), MAX_BULK_LESSONS);
  if (total === 0) return [];

  const last = startAt + total - 1;
  const width = String(last).length;
  const label = normalizeName(prefix);

  return Array.from({ length: total }, (_, index) => {
    const number = String(startAt + index).padStart(width, '0');
    return label.length > 0 ? `${label} ${number}` : number;
  });
}

/** Cor sugerida para uma materia nova: a proxima da paleta ainda nao usada. */
export function suggestColor(subjects: readonly Subject[]): string {
  const used = new Set(subjects.filter((s) => s.deletedAt === null).map((s) => s.color));
  const free = SUBJECT_COLORS.find((color) => !used.has(color));
  return free ?? (SUBJECT_COLORS[used.size % SUBJECT_COLORS.length] as string);
}
