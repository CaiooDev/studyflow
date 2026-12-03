import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  formatClock,
  formatDayLabel,
  formatDuration,
  HOUR_MS,
  isSameDay,
  MINUTE_MS,
  SECOND_MS,
  startOfDay,
  toDateInputValue,
  toTimeInputValue,
  fromDateTimeInput,
  shiftDay,
  formatWeekdayShort,
  formatWeekdayLong,
  formatRelativeDay,
  startOfWeek,
  weekDays,
} from './time.ts';

describe('formatClock', () => {
  it('mostra minutos e segundos abaixo de uma hora', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(9 * SECOND_MS)).toBe('00:09');
    expect(formatClock(25 * MINUTE_MS + 7 * SECOND_MS)).toBe('25:07');
  });

  it('inclui as horas a partir de uma hora', () => {
    expect(formatClock(HOUR_MS)).toBe('1:00:00');
    expect(formatClock(2 * HOUR_MS + 5 * MINUTE_MS + 3 * SECOND_MS)).toBe('2:05:03');
  });

  it('trata tempo negativo como zero', () => {
    expect(formatClock(-5000)).toBe('00:00');
  });
});

describe('formatDuration', () => {
  it('mostra so os minutos abaixo de uma hora', () => {
    expect(formatDuration(0)).toBe('0min');
    expect(formatDuration(59 * SECOND_MS)).toBe('0min');
    expect(formatDuration(45 * MINUTE_MS)).toBe('45min');
  });

  it('mostra horas e minutos acima de uma hora', () => {
    expect(formatDuration(HOUR_MS)).toBe('1h 00min');
    expect(formatDuration(2 * HOUR_MS + 5 * MINUTE_MS)).toBe('2h 05min');
  });
});

describe('startOfDay, daysBetween e isSameDay', () => {
  // Datas montadas no fuso local, para o teste valer em qualquer maquina.
  const manhaDe10 = new Date(2026, 2, 10, 8, 30).getTime();
  const noiteDe10 = new Date(2026, 2, 10, 23, 59).getTime();
  const manhaDe11 = new Date(2026, 2, 11, 0, 30).getTime();

  it('leva qualquer instante para a meia-noite daquele dia', () => {
    expect(startOfDay(manhaDe10)).toBe(new Date(2026, 2, 10, 0, 0, 0, 0).getTime());
    expect(startOfDay(noiteDe10)).toBe(startOfDay(manhaDe10));
  });

  it('conta dias de calendario, nao blocos de 24 h', () => {
    // Uma hora de diferenca, mas a meia-noite passou no meio.
    expect(daysBetween(noiteDe10, manhaDe11)).toBe(1);
    expect(daysBetween(manhaDe10, noiteDe10)).toBe(0);
  });

  it('reconhece o mesmo dia', () => {
    expect(isSameDay(manhaDe10, noiteDe10)).toBe(true);
    expect(isSameDay(noiteDe10, manhaDe11)).toBe(false);
  });
});

describe('formatDayLabel', () => {
  const hoje = new Date(2026, 2, 10, 15, 0).getTime();

  it('chama o dia de hoje de "Hoje"', () => {
    expect(formatDayLabel(new Date(2026, 2, 10, 7, 0).getTime(), hoje)).toBe('Hoje');
  });

  it('chama o dia anterior de "Ontem"', () => {
    expect(formatDayLabel(new Date(2026, 2, 9, 22, 0).getTime(), hoje)).toBe('Ontem');
  });

  it('usa a data em dias mais antigos', () => {
    expect(formatDayLabel(new Date(2026, 2, 3, 10, 0).getTime(), hoje)).toContain('3');
  });
});

describe('valores de campos de data e hora', () => {
  const instante = new Date(2026, 2, 10, 14, 5).getTime();

  it('escreve a data no formato do campo', () => {
    expect(toDateInputValue(instante)).toBe('2026-03-10');
  });

  it('escreve a hora no formato do campo', () => {
    expect(toTimeInputValue(instante)).toBe('14:05');
  });

  it('volta do campo para o instante, sem perder nada', () => {
    expect(fromDateTimeInput('2026-03-10', '14:05')).toBe(instante);
  });

  it('recusa campo vazio ou mal escrito', () => {
    expect(fromDateTimeInput('', '14:05')).toBeNull();
    expect(fromDateTimeInput('2026-03-10', '')).toBeNull();
    expect(fromDateTimeInput('10/03/2026', '14:05')).toBeNull();
  });
});

describe('shiftDay', () => {
  const instante = new Date(2026, 2, 10, 14, 5).getTime();

  it('devolve a meia-noite do dia pedido', () => {
    expect(shiftDay(instante, 0)).toBe(new Date(2026, 2, 10, 0, 0).getTime());
    expect(shiftDay(instante, 1)).toBe(new Date(2026, 2, 11, 0, 0).getTime());
    expect(shiftDay(instante, -1)).toBe(new Date(2026, 2, 9, 0, 0).getTime());
  });

  it('atravessa a virada do mes', () => {
    const fimDoMes = new Date(2026, 2, 31, 23, 30).getTime();
    expect(shiftDay(fimDoMes, 1)).toBe(new Date(2026, 3, 1, 0, 0).getTime());
  });

  it('anda pelo calendario, nao somando 24 h', () => {
    // Em todo dia deslocado, a hora local tem que ser meia-noite cravada -
    // o que falharia se a conta fosse "mais 86.400.000 ms" num fuso com
    // horario de verao.
    for (let offset = -400; offset <= 400; offset += 7) {
      const data = new Date(shiftDay(instante, offset));
      expect(data.getHours()).toBe(0);
      expect(data.getMinutes()).toBe(0);
    }
  });
});

describe('dias da semana', () => {
  // 10 de marco de 2026 foi uma terca-feira.
  const terca = new Date(2026, 2, 10, 14, 0).getTime();

  it('escreve o rotulo curto em minusculas e sem ponto', () => {
    expect(formatWeekdayShort(terca)).toBe('ter');
  });

  it('escreve o rotulo longo', () => {
    expect(formatWeekdayLong(terca)).toContain('ter');
  });
});

describe('formatRelativeDay', () => {
  it('escreve os dias vizinhos por nome', () => {
    expect(formatRelativeDay(0)).toBe('hoje');
    expect(formatRelativeDay(1)).toBe('amanhã');
    expect(formatRelativeDay(-1)).toBe('ontem');
  });

  it('conta os dias para frente e para tras', () => {
    expect(formatRelativeDay(6)).toBe('em 6 dias');
    expect(formatRelativeDay(16)).toBe('em 16 dias');
    expect(formatRelativeDay(-3)).toBe('há 3 dias');
  });
});

describe('startOfWeek e weekDays', () => {
  /** 10/03/2026 e uma terca-feira. */
  const TERCA = new Date(2026, 2, 10, 15, 0).getTime();

  it('volta para a segunda-feira da semana', () => {
    const monday = startOfWeek(TERCA);

    expect(new Date(monday).getDay()).toBe(1);
    expect(startOfDay(monday)).toBe(monday);
    expect(daysBetween(monday, TERCA)).toBe(1);
  });

  it('entende o domingo como fim da semana, nao como comeco', () => {
    const domingo = new Date(2026, 2, 15, 10, 0).getTime();

    expect(startOfWeek(domingo)).toBe(startOfWeek(TERCA));
  });

  it('lista os sete dias, de segunda a domingo', () => {
    const days = weekDays(TERCA);

    expect(days).toHaveLength(7);
    expect(days.map((day) => new Date(day).getDay())).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(days[0]).toBe(startOfWeek(TERCA));
    expect(days[6]).toBe(shiftDay(startOfWeek(TERCA), 6));
    expect(days.every((day) => startOfDay(day) === day)).toBe(true);
  });
});
