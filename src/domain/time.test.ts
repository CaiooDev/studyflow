import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, HOUR_MS, MINUTE_MS, SECOND_MS } from './time.ts';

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
