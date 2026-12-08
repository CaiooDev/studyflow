import { describe, expect, it } from 'vitest';
import {
  answerRatings,
  asAnswerMode,
  clampNewPerDay,
  clampRetention,
  DEFAULT_ANSWER_MODE,
  DEFAULT_CARD_RETENTION,
  DEFAULT_NEW_PER_DAY,
  formatCardRetention,
  MAX_CARD_RETENTION,
  MAX_NEW_PER_DAY,
  MIN_CARD_RETENTION,
  parseNewPerDay,
  ratingLabel,
  readCardSettings,
  validateNewPerDay,
} from './settings.ts';

describe('asAnswerMode', () => {
  it('aceita os dois modos e cai no padrao no resto', () => {
    expect(asAnswerMode('two')).toBe('two');
    expect(asAnswerMode('four')).toBe('four');
    expect(asAnswerMode('tres')).toBe(DEFAULT_ANSWER_MODE);
    expect(asAnswerMode(null)).toBe(DEFAULT_ANSWER_MODE);
    expect(asAnswerMode(4)).toBe(DEFAULT_ANSWER_MODE);
  });
});

describe('clampRetention', () => {
  it('mantem o que esta na faixa, inclusive escrito em texto', () => {
    expect(clampRetention(0.9)).toBe(0.9);
    expect(clampRetention('0.8')).toBe(0.8);
    expect(clampRetention(MIN_CARD_RETENTION)).toBe(MIN_CARD_RETENTION);
    expect(clampRetention(MAX_CARD_RETENTION)).toBe(MAX_CARD_RETENTION);
  });

  it('prende o que passou dos limites', () => {
    expect(clampRetention(0.5)).toBe(MIN_CARD_RETENTION);
    expect(clampRetention(0.99)).toBe(MAX_CARD_RETENTION);
  });

  it('cai no padrao com valor que nao e numero', () => {
    expect(clampRetention('noventa')).toBe(DEFAULT_CARD_RETENTION);
    expect(clampRetention(undefined)).toBe(DEFAULT_CARD_RETENTION);
    expect(clampRetention(Number.NaN)).toBe(DEFAULT_CARD_RETENTION);
    expect(clampRetention(Infinity)).toBe(DEFAULT_CARD_RETENTION);
  });
});

describe('clampNewPerDay', () => {
  it('arredonda e prende na faixa', () => {
    expect(clampNewPerDay(20)).toBe(20);
    expect(clampNewPerDay('35')).toBe(35);
    expect(clampNewPerDay(20.6)).toBe(21);
    expect(clampNewPerDay(-3)).toBe(0);
    expect(clampNewPerDay(5000)).toBe(MAX_NEW_PER_DAY);
    expect(clampNewPerDay('muitos')).toBe(DEFAULT_NEW_PER_DAY);
  });
});

describe('readCardSettings', () => {
  it('monta as preferencias a partir de qualquer coisa guardada', () => {
    expect(readCardSettings({})).toEqual({
      answerMode: DEFAULT_ANSWER_MODE,
      targetRetention: DEFAULT_CARD_RETENTION,
      newPerDay: DEFAULT_NEW_PER_DAY,
    });

    expect(
      readCardSettings({ answerMode: 'four', targetRetention: '0.85', newPerDay: '10' }),
    ).toEqual({ answerMode: 'four', targetRetention: 0.85, newPerDay: 10 });
  });
});

describe('parseNewPerDay / validateNewPerDay', () => {
  it('aceita inteiro na faixa, zero incluido', () => {
    expect(parseNewPerDay('0')).toBe(0);
    expect(parseNewPerDay(' 20 ')).toBe(20);
    expect(validateNewPerDay('20')).toBeNull();
  });

  it('recusa fracao, negativo, texto e vazio', () => {
    expect(parseNewPerDay('2.5')).toBeNull();
    expect(parseNewPerDay('-1')).toBeNull();
    expect(parseNewPerDay('vinte')).toBeNull();
    expect(parseNewPerDay('')).toBeNull();
    expect(parseNewPerDay(String(MAX_NEW_PER_DAY + 1))).toBeNull();

    expect(validateNewPerDay('')).toContain('Escreva');
    expect(validateNewPerDay('mil')).toContain('número');
  });
});

describe('answerRatings', () => {
  it('dois botoes sao "errei" e "lembrei"; quatro sao as quatro notas', () => {
    expect(answerRatings('two')).toEqual([1, 3]);
    expect(answerRatings('four')).toEqual([1, 2, 3, 4]);
  });
});

describe('ratingLabel', () => {
  it('escreve os rotulos de cada modo', () => {
    expect(ratingLabel(1, 'two')).toBe('Errei');
    expect(ratingLabel(3, 'two')).toBe('Lembrei');

    expect(ratingLabel(1, 'four')).toBe('De novo');
    expect(ratingLabel(2, 'four')).toBe('Difícil');
    expect(ratingLabel(3, 'four')).toBe('Bom');
    expect(ratingLabel(4, 'four')).toBe('Fácil');
  });
});

describe('formatCardRetention', () => {
  it('mostra a retencao em porcentagem', () => {
    expect(formatCardRetention(0.9)).toBe('90%');
    expect(formatCardRetention(0.75)).toBe('75%');
  });
});
