import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ESTIMATED_MINUTES,
  formatRetention,
  MAX_ESTIMATED_MINUTES,
  parseEstimatedMinutes,
  validateEstimatedMinutes,
} from './reviews.ts';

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
