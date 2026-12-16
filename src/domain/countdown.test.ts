import { describe, expect, it } from 'vitest';
import { HOUR_MS, MINUTE_MS, SECOND_MS } from './time.ts';
import {
  ALARM_GRACE_MS,
  clampDuration,
  DEFAULT_DURATION_MS,
  durationParts,
  DURATION_PRESETS_MS,
  formatPresetLabel,
  isValidDuration,
  MAX_DURATION_MS,
  MIN_DURATION_MS,
  partsToMs,
  readDuration,
  setPart,
  shouldPlayAlarm,
  stepPart,
} from './countdown.ts';

describe('DURATION_PRESETS_MS', () => {
  it('todos os atalhos sao duracoes validas', () => {
    for (const preset of DURATION_PRESETS_MS) {
      expect(isValidDuration(preset)).toBe(true);
    }
  });

  it('estao em ordem crescente', () => {
    const sorted = [...DURATION_PRESETS_MS].sort((a, b) => a - b);

    expect(DURATION_PRESETS_MS).toEqual(sorted);
  });
});

describe('clampDuration', () => {
  it('mantem uma duracao comum', () => {
    expect(clampDuration(25 * MINUTE_MS)).toBe(25 * MINUTE_MS);
  });

  it('levanta o que esta abaixo do minimo', () => {
    expect(clampDuration(10 * SECOND_MS)).toBe(MIN_DURATION_MS);
  });

  it('corta o que passa do maximo', () => {
    expect(clampDuration(30 * HOUR_MS)).toBe(MAX_DURATION_MS);
  });

  it('joga fora os milissegundos quebrados', () => {
    expect(clampDuration(5 * MINUTE_MS + 400)).toBe(5 * MINUTE_MS);
  });

  it('numero invalido volta ao padrao', () => {
    expect(clampDuration(Number.NaN)).toBe(DEFAULT_DURATION_MS);
  });
});

describe('isValidDuration', () => {
  it('aceita o minimo e o maximo exatos', () => {
    expect(isValidDuration(MIN_DURATION_MS)).toBe(true);
    expect(isValidDuration(MAX_DURATION_MS)).toBe(true);
  });

  it('recusa zero, negativo e invalido', () => {
    expect(isValidDuration(0)).toBe(false);
    expect(isValidDuration(-MINUTE_MS)).toBe(false);
    expect(isValidDuration(Number.NaN)).toBe(false);
  });

  it('recusa o que passa de 12 h', () => {
    expect(isValidDuration(MAX_DURATION_MS + SECOND_MS)).toBe(false);
  });
});

describe('durationParts e partsToMs', () => {
  it('quebra uma duracao nos tres campos', () => {
    expect(durationParts(2 * HOUR_MS + 5 * MINUTE_MS + 30 * SECOND_MS)).toEqual({
      hours: 2,
      minutes: 5,
      seconds: 30,
    });
  });

  it('vai e volta sem perder nada', () => {
    const ms = 1 * HOUR_MS + 37 * MINUTE_MS + 12 * SECOND_MS;

    expect(partsToMs(durationParts(ms))).toBe(ms);
  });

  it('zero e zero nos tres campos', () => {
    expect(durationParts(0)).toEqual({ hours: 0, minutes: 0, seconds: 0 });
    expect(partsToMs({ hours: 0, minutes: 0, seconds: 0 })).toBe(0);
  });

  it('nao aperta nos limites: quem digita pode passar por zero', () => {
    expect(partsToMs({ hours: 0, minutes: 0, seconds: 5 })).toBe(5 * SECOND_MS);
    expect(isValidDuration(partsToMs({ hours: 0, minutes: 0, seconds: 5 }))).toBe(false);
  });

  it('campo fora da faixa e trazido de volta', () => {
    expect(partsToMs({ hours: 0, minutes: 90, seconds: 0 })).toBe(59 * MINUTE_MS);
    expect(partsToMs({ hours: 0, minutes: -3, seconds: 0 })).toBe(0);
  });
});

describe('setPart', () => {
  it('escreve so o campo pedido', () => {
    const parts = { hours: 1, minutes: 10, seconds: 0 };

    expect(setPart(parts, 'minutes', 45)).toEqual({ hours: 1, minutes: 45, seconds: 0 });
  });

  it('segura o campo na faixa dele', () => {
    const parts = { hours: 0, minutes: 0, seconds: 0 };

    expect(setPart(parts, 'seconds', 80).seconds).toBe(59);
    expect(setPart(parts, 'hours', 99).hours).toBe(12);
    expect(setPart(parts, 'minutes', -5).minutes).toBe(0);
  });
});

describe('stepPart', () => {
  it('o mais encaixa na grade do passo', () => {
    const parts = { hours: 0, minutes: 23, seconds: 0 };

    expect(stepPart(parts, 'minutes', 1).minutes).toBe(25);
  });

  it('o menos tambem encaixa', () => {
    const parts = { hours: 0, minutes: 23, seconds: 0 };

    expect(stepPart(parts, 'minutes', -1).minutes).toBe(20);
  });

  it('em cima da grade, anda um passo inteiro', () => {
    const parts = { hours: 0, minutes: 25, seconds: 0 };

    expect(stepPart(parts, 'minutes', 1).minutes).toBe(30);
    expect(stepPart(parts, 'minutes', -1).minutes).toBe(20);
  });

  it('nao volta ao outro extremo', () => {
    expect(stepPart({ hours: 0, minutes: 0, seconds: 0 }, 'minutes', -1).minutes).toBe(0);
    expect(stepPart({ hours: 12, minutes: 0, seconds: 0 }, 'hours', 1).hours).toBe(12);
    expect(stepPart({ hours: 0, minutes: 55, seconds: 0 }, 'minutes', 1).minutes).toBe(59);
  });

  it('os segundos andam de 10 em 10', () => {
    expect(stepPart({ hours: 0, minutes: 0, seconds: 0 }, 'seconds', 1).seconds).toBe(10);
    expect(stepPart({ hours: 0, minutes: 0, seconds: 55 }, 'seconds', 1).seconds).toBe(59);
  });
});

describe('formatPresetLabel', () => {
  it('escreve minutos, horas e a mistura', () => {
    expect(formatPresetLabel(25 * MINUTE_MS)).toBe('25 min');
    expect(formatPresetLabel(HOUR_MS)).toBe('1 h');
    expect(formatPresetLabel(HOUR_MS + 30 * MINUTE_MS)).toBe('1 h 30');
  });
});

describe('readDuration', () => {
  it('sem nada guardado, usa o padrao', () => {
    expect(readDuration(null)).toBe(DEFAULT_DURATION_MS);
  });

  it('le o que esta guardado', () => {
    expect(readDuration(String(45 * MINUTE_MS))).toBe(45 * MINUTE_MS);
  });

  it('texto estragado volta ao padrao', () => {
    expect(readDuration('vinte minutos')).toBe(DEFAULT_DURATION_MS);
    expect(readDuration('0')).toBe(DEFAULT_DURATION_MS);
    expect(readDuration(String(50 * HOUR_MS))).toBe(DEFAULT_DURATION_MS);
  });
});

describe('shouldPlayAlarm', () => {
  const base = {
    finished: true,
    visible: true,
    enabled: true,
    alreadyPlayed: false,
    sinceFinishedMs: 0,
  };

  it('toca quando tudo esta no lugar', () => {
    expect(shouldPlayAlarm(base)).toBe(true);
  });

  it('nao toca antes de terminar', () => {
    expect(shouldPlayAlarm({ ...base, finished: false })).toBe(false);
  });

  it('nao toca com o app atras', () => {
    expect(shouldPlayAlarm({ ...base, visible: false })).toBe(false);
  });

  it('nao toca com o bipe desligado', () => {
    expect(shouldPlayAlarm({ ...base, enabled: false })).toBe(false);
  });

  it('nao toca duas vezes', () => {
    expect(shouldPlayAlarm({ ...base, alreadyPlayed: true })).toBe(false);
  });

  it('toca dentro da folga de alguns segundos', () => {
    expect(shouldPlayAlarm({ ...base, sinceFinishedMs: ALARM_GRACE_MS })).toBe(true);
  });

  it('nao toca ao voltar ao app muito depois do fim', () => {
    expect(shouldPlayAlarm({ ...base, sinceFinishedMs: 30 * MINUTE_MS })).toBe(false);
  });

  it('nao toca sem saber quando terminou', () => {
    expect(shouldPlayAlarm({ ...base, sinceFinishedMs: Number.POSITIVE_INFINITY })).toBe(false);
  });
});
