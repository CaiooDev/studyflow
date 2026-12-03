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
