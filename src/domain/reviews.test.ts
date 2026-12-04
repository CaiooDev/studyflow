import { describe, expect, it } from 'vitest';
import {
  buildDayPlan,
  DEFAULT_ESTIMATED_MINUTES,
  formatRetention,
  FREE_STUDY_TITLE,
  MAX_ESTIMATED_MINUTES,
  parseEstimatedMinutes,
  planItemTitle,
  validateEstimatedMinutes,
} from './reviews.ts';
import type { DayPlanInput, PlanLesson } from './reviews.ts';
import type { ScheduledReview } from './types.ts';
import { shiftDay, startOfDay } from './time.ts';

describe('parseEstimatedMinutes', () => {
  it('aceita inteiro dentro do limite', () => {
    expect(parseEstimatedMinutes('20')).toBe(20);
    expect(parseEstimatedMinutes(' 1 ')).toBe(1);
    expect(parseEstimatedMinutes(String(MAX_ESTIMATED_MINUTES))).toBe(MAX_ESTIMATED_MINUTES);
    expect(parseEstimatedMinutes(String(DEFAULT_ESTIMATED_MINUTES))).toBe(
      DEFAULT_ESTIMATED_MINUTES,
    );
  });

  it('recusa zero, negativo, fracao e texto', () => {
    expect(parseEstimatedMinutes('0')).toBeNull();
    expect(parseEstimatedMinutes('-5')).toBeNull();
    expect(parseEstimatedMinutes('2.5')).toBeNull();
    expect(parseEstimatedMinutes('')).toBeNull();
    expect(parseEstimatedMinutes('vinte')).toBeNull();
    expect(parseEstimatedMinutes(String(MAX_ESTIMATED_MINUTES + 1))).toBeNull();
  });
});

describe('validateEstimatedMinutes', () => {
  it('nao reclama de um valor bom', () => {
    expect(validateEstimatedMinutes('20')).toBeNull();
  });

  it('cobra o campo vazio e avisa do limite', () => {
    expect(validateEstimatedMinutes('')).toContain('Informe');
    expect(validateEstimatedMinutes('0')).toContain('1 a 600');
  });
});

describe('formatRetention', () => {
  it('mostra a retencao em porcentagem', () => {
    expect(formatRetention(0.8)).toBe('80%');
    expect(formatRetention(0.85)).toBe('85%');
    expect(formatRetention(0.9)).toBe('90%');
    expect(formatRetention(0.95)).toBe('95%');
  });
});

describe('planItemTitle', () => {
  it('usa o que foi escrito, sem espacos em volta', () => {
    expect(planItemTitle('  Revisar derivadas  ', 'Cálculo I')).toBe('Revisar derivadas');
  });

  it('sem texto, usa o nome da materia', () => {
    expect(planItemTitle('', 'Cálculo I')).toBe('Cálculo I');
    expect(planItemTitle('   ', 'Cálculo I')).toBe('Cálculo I');
  });

  it('sem texto e sem materia, e estudo livre', () => {
    expect(planItemTitle('', null)).toBe(FREE_STUDY_TITLE);
  });

  it('texto escrito ganha da materia', () => {
    expect(planItemTitle('Lista 3', 'Cálculo I')).toBe('Lista 3');
  });
});

// ------------------------------------------------------ plano de um dia

const HOJE = new Date(2026, 2, 10, 15, 0).getTime();
const DIA = startOfDay(HOJE);

function review(over: Partial<ScheduledReview> = {}): ScheduledReview {
  return {
    id: 'r1',
    subjectId: 's1',
    lessonId: null,
    title: 'Aula 01',
    scheduledFor: DIA,
    startTime: null,
    estimatedMinutes: 20,
    status: 'pending',
    targetRetention: 0.9,
    stability: 3.17,
    difficulty: 5.28,
    source: 'fsrs',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...over,
  };
}

function lesson(id: string, subjectId: string, completedAt: number | null = null): PlanLesson {
  return { id, subjectId, title: `Aula ${id}`, completedAt };
}

function plan(over: Partial<DayPlanInput> = {}) {
  return buildDayPlan({
    day: HOJE,
    today: HOJE,
    reviews: [],
    lessons: [],
    subjectIds: ['s1'],
    ...over,
  });
}

describe('buildDayPlan', () => {
  it('traz a revisao marcada para o dia', () => {
    const result = plan({ reviews: [review()] });

    expect(result.total).toBe(1);
    expect(result.done).toBe(0);
    expect(result.items[0]).toMatchObject({
      id: 'r1',
      kind: 'review',
      title: 'Aula 01',
      estimatedMinutes: 20,
      done: false,
      overdue: false,
    });
  });

  it('nao traz revisao de outro dia', () => {
    const result = plan({ reviews: [review({ scheduledFor: shiftDay(DIA, 3) })] });

    expect(result.items).toEqual([]);
  });

  it('puxa a revisao atrasada para hoje, marcada como atrasada', () => {
    const atrasada = review({ scheduledFor: shiftDay(DIA, -4) });
    const result = plan({ reviews: [atrasada] });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.overdue).toBe(true);
  });

  it('nao puxa atrasada para um dia que nao e hoje', () => {
    const result = buildDayPlan({
      day: shiftDay(DIA, 2),
      today: HOJE,
      reviews: [review({ scheduledFor: shiftDay(DIA, -4) })],
      lessons: [],
      subjectIds: ['s1'],
    });

    expect(result.items).toEqual([]);
  });

  it('ignora revisao excluida, dispensada ou de materia que sumiu', () => {
    const result = plan({
      reviews: [
        review({ id: 'a', deletedAt: 99 }),
        review({ id: 'b', status: 'skipped' }),
        review({ id: 'c', subjectId: 'outra' }),
      ],
    });

    expect(result.items).toEqual([]);
  });

  it('conta a revisao concluida do dia e joga ela para o fim', () => {
    const result = plan({
      reviews: [
        review({ id: 'feita', status: 'completed', scheduledFor: DIA }),
        review({ id: 'aberta', scheduledFor: DIA + 1000 }),
      ],
    });

    expect(result.items.map((item) => item.id)).toEqual(['aberta', 'feita']);
    expect(result).toMatchObject({ done: 1, total: 2 });
  });

  it('ordena as revisoes pelo horario marcado', () => {
    const result = plan({
      reviews: [
        review({ id: 'depois', scheduledFor: DIA + 2000 }),
        review({ id: 'antes', scheduledFor: DIA + 1000 }),
      ],
    });

    expect(result.items.map((item) => item.id)).toEqual(['antes', 'depois']);
  });

  it('acrescenta uma aula pendente por materia, respeitando o limite', () => {
    const result = plan({
      subjectIds: ['s1', 's2', 's3'],
      lessons: [lesson('1a', 's1'), lesson('1b', 's1'), lesson('2a', 's2'), lesson('3a', 's3')],
      lessonLimit: 2,
    });

    expect(result.items.map((item) => item.id)).toEqual(['1a', '2a']);
    expect(result.items[0]).toMatchObject({ kind: 'lesson', estimatedMinutes: null });
  });

  it('coloca as revisoes antes das aulas novas', () => {
    const result = plan({ reviews: [review()], lessons: [lesson('1a', 's1')] });

    expect(result.items.map((item) => item.kind)).toEqual(['review', 'lesson']);
  });

  it('conta a aula concluida hoje e nao oferece outra da mesma materia', () => {
    const result = plan({
      lessons: [lesson('1a', 's1', DIA + 1000), lesson('1b', 's1')],
    });

    expect(result.items.map((item) => item.id)).toEqual(['1a']);
    expect(result).toMatchObject({ done: 1, total: 1 });
  });

  it('deixa de fora a aula concluida em outro dia', () => {
    // Nem entra como feita (nao foi hoje), nem como pendente (ja esta feita).
    const result = plan({ lessons: [lesson('1a', 's1', shiftDay(DIA, -1) + 1000)] });

    expect(result.items).toEqual([]);
  });

  it('nao lista aulas quando o dia mostrado nao e hoje', () => {
    const result = buildDayPlan({
      day: shiftDay(DIA, 1),
      today: HOJE,
      reviews: [],
      lessons: [lesson('1a', 's1')],
      subjectIds: ['s1'],
    });

    expect(result.items).toEqual([]);
  });

  it('ignora aula de materia que sumiu', () => {
    const result = plan({ lessons: [lesson('1a', 'outra')] });

    expect(result.items).toEqual([]);
  });

  it('traz o plano sem materia, que nao depende de materia nenhuma existir', () => {
    const result = plan({
      reviews: [review({ id: 'livre', subjectId: null, source: 'manual', title: 'Estudo livre' })],
      subjectIds: [],
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: 'livre', subjectId: null, kind: 'plan' });
  });

  it('traz o plano escrito a mao num dia futuro', () => {
    const futuro = shiftDay(DIA, 4);
    const result = buildDayPlan({
      day: futuro,
      today: HOJE,
      reviews: [review({ id: 'p1', scheduledFor: futuro, source: 'manual', startTime: '09:05' })],
      lessons: [],
      subjectIds: ['s1'],
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: 'p1', kind: 'plan', startTime: '09:05' });
  });

  it('traz o plano escrito a mao num dia que passou, sem marcar como atrasado', () => {
    const passado = shiftDay(DIA, -3);
    const result = buildDayPlan({
      day: passado,
      today: HOJE,
      reviews: [review({ id: 'p1', scheduledFor: passado, source: 'manual' })],
      lessons: [],
      subjectIds: ['s1'],
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.overdue).toBe(false);
  });

  it('poe as tarefas com hora marcada na ordem do relogio', () => {
    const result = plan({
      reviews: [
        review({ id: 'b', startTime: '14:00' }),
        review({ id: 'a', startTime: '08:30' }),
        review({ id: 'c', startTime: '09:05' }),
      ],
    });

    expect(result.items.map((item) => item.id)).toEqual(['a', 'c', 'b']);
  });

  it('deixa as tarefas sem hora depois das com hora', () => {
    const result = plan({
      reviews: [review({ id: 'sem' }), review({ id: 'com', startTime: '23:00' })],
    });

    expect(result.items.map((item) => item.id)).toEqual(['com', 'sem']);
  });

  it('poe as aulas pendentes depois das tarefas agendadas', () => {
    const result = plan({
      reviews: [review({ id: 'r1' })],
      lessons: [lesson('1a', 's1')],
    });

    expect(result.items.map((item) => item.kind)).toEqual(['review', 'lesson']);
  });

  it('a tarefa concluida continua no fim, mesmo com hora cedo', () => {
    const result = plan({
      reviews: [
        review({ id: 'feita', startTime: '06:00', status: 'completed' }),
        review({ id: 'aberta', startTime: '22:00' }),
      ],
    });

    expect(result.items.map((item) => item.id)).toEqual(['aberta', 'feita']);
    expect(result.done).toBe(1);
  });
});
