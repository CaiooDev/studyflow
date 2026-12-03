/**
 * Estatisticas do tempo de estudo. Funcoes puras: as sessoes e o instante
 * atual sempre chegam por parametro.
 *
 * REGRA COMBINADA: uma sessao que passa da meia-noite e DIVIDIDA entre os dois
 * dias, continuando a ser um registro so no banco. Por isso nada aqui pergunta
 * "em que dia a sessao terminou": todo total sai do quanto dos trechos caiu
 * dentro de uma janela [inicio, fim), e um trecho que atravessa a virada entra
 * em parte num dia e em parte no outro.
 */
import type { Segment } from '../types.ts';
import { shiftDay, startOfDay } from '../time.ts';
import { normalizeSegments, segmentsDuration } from '../timer.ts';

/** Qualquer coisa com trechos: uma sessao salva ou o cronometro em andamento. */
export interface HasSegments {
  segments: readonly Segment[];
}

export interface HasSubject extends HasSegments {
  /** null = estudo sem materia escolhida. */
  subjectId: string | null;
}

/** Quanto do trecho caiu dentro da janela [from, to). */
export function segmentOverlap(segment: Segment, from: number, to: number): number {
  return Math.max(0, Math.min(segment.end, to) - Math.max(segment.start, from));
}

/** Tempo estudado dentro da janela [from, to). */
export function totalBetween(sessions: readonly HasSegments[], from: number, to: number): number {
  let total = 0;

  for (const session of sessions) {
    for (const segment of session.segments) {
      total += segmentOverlap(segment, from, to);
    }
  }

  return total;
}

/** Tempo de todas as sessoes, sem recorte de periodo. */
export function totalEver(sessions: readonly HasSegments[]): number {
  return sessions.reduce((total, session) => total + segmentsDuration(session.segments), 0);
}

/** Tempo estudado no dia de `ts`. */
export function dayTotal(sessions: readonly HasSegments[], ts: number): number {
  return totalBetween(sessions, startOfDay(ts), shiftDay(ts, 1));
}

/** Janela dos ultimos `days` dias, contando o dia de `today`: [from, to). */
export function lastDaysRange(today: number, days: number): { from: number; to: number } {
  return { from: shiftDay(today, 1 - days), to: shiftDay(today, 1) };
}

export interface DayTotal {
  /** Meia-noite do dia, no fuso do aparelho. */
  day: number;
  ms: number;
}

/**
 * Um total por dia, do mais antigo para o mais novo, terminando no dia de
 * `today`. Dias sem estudo entram com zero, para o grafico nao ter buracos.
 */
export function dailyTotals(
  sessions: readonly HasSegments[],
  today: number,
  days: number,
): DayTotal[] {
  const result: DayTotal[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = shiftDay(today, -offset);
    result.push({ day, ms: totalBetween(sessions, day, shiftDay(day, 1)) });
  }

  return result;
}

/** Quantas sessoes tiveram algum tempo dentro da janela [from, to). */
export function countBetween(sessions: readonly HasSegments[], from: number, to: number): number {
  return sessions.filter((session) => totalBetween([session], from, to) > 0).length;
}

export interface SubjectTotal {
  /** null = sessao sem materia, ou de uma materia que foi excluida. */
  subjectId: string | null;
  ms: number;
  /** Fatia do periodo, de 0 a 1. */
  ratio: number;
}

/**
 * Tempo por materia dentro da janela, da maior para a menor. Materias sem
 * tempo no periodo ficam fora da lista.
 */
export function totalsBySubject(
  sessions: readonly HasSubject[],
  from: number,
  to: number,
): SubjectTotal[] {
  const bySubject = new Map<string | null, number>();

  for (const session of sessions) {
    const ms = totalBetween([session], from, to);
    if (ms <= 0) continue;
    bySubject.set(session.subjectId, (bySubject.get(session.subjectId) ?? 0) + ms);
  }

  const total = [...bySubject.values()].reduce((sum, ms) => sum + ms, 0);

  return [...bySubject.entries()]
    .map(([subjectId, ms]) => ({ subjectId, ms, ratio: total > 0 ? ms / total : 0 }))
    .sort((a, b) => b.ms - a.ms);
}

export interface DaySlice {
  /** Meia-noite do dia, no fuso do aparelho. */
  day: number;
  /** Comeco e fim do pedaco que caiu nesse dia. */
  start: number;
  end: number;
  ms: number;
}

/**
 * Divide uma sessao nos dias que ela toca, do mais antigo para o mais novo.
 *
 * E o que faz o historico e as estatisticas contarem a mesma coisa: uma sessao
 * das 23:30 a 00:30 aparece como meia hora em cada dia, em vez de uma hora
 * inteira no dia em que terminou.
 */
export function sliceByDay(session: HasSegments): DaySlice[] {
  const segments = normalizeSegments(session.segments);
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last) return [];

  const slices: DaySlice[] = [];
  // Fim exatamente na meia-noite pertence ao dia que acabou, nao ao seguinte.
  const lastDay = startOfDay(last.end - 1);

  for (let day = startOfDay(first.start); day <= lastDay; day = shiftDay(day, 1)) {
    const next = shiftDay(day, 1);
    const inDay = segments.filter((segment) => segmentOverlap(segment, day, next) > 0);
    const firstInDay = inDay[0];
    const lastInDay = inDay[inDay.length - 1];
    if (!firstInDay || !lastInDay) continue;

    slices.push({
      day,
      start: Math.max(firstInDay.start, day),
      end: Math.min(lastInDay.end, next),
      ms: totalBetween([session], day, next),
    });
  }

  return slices;
}
