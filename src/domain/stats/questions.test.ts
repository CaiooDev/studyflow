import { describe, expect, it } from 'vitest';
import {
  accuracyBadge,
  accuracyRate,
  checkQuestions,
  formatAccuracy,
  parseCount,
} from './questions.ts';

/** Rascunho padrao, com a chave de exigir acertos desligada. */
function draft(total: string, correct = '', requireCorrect = false) {
  return { total, correct, requireCorrect };
}

describe('accuracyRate', () => {
  it('divide os acertos pelo total em porcentagem', () => {
    expect(accuracyRate(17, 20)).toBe(85);
    expect(accuracyRate(10, 10)).toBe(100);
    expect(accuracyRate(0, 4)).toBe(0);
  });

  it('mantem a fracao sem arredondar', () => {
    expect(accuracyRate(1, 3)).toBeCloseTo(33.3333, 4);
    expect(accuracyRate(2, 3)).toBeCloseTo(66.6667, 4);
  });

  it('nao tenta calcular sem acertos informados', () => {
    expect(accuracyRate(null, 20)).toBeNull();
  });

  it('nao divide por zero', () => {
    expect(accuracyRate(0, 0)).toBeNull();
    expect(accuracyRate(3, -5)).toBeNull();
  });
});

describe('formatAccuracy', () => {
  it('mostra a porcentagem inteira', () => {
    expect(formatAccuracy(85)).toBe('85%');
    expect(formatAccuracy(33.3333)).toBe('33%');
    expect(formatAccuracy(66.6667)).toBe('67%');
    expect(formatAccuracy(0)).toBe('0%');
  });

  it('escreve o emblema de retorno', () => {
    expect(accuracyBadge(85)).toBe('85% de acertos');
  });
});

describe('parseCount', () => {
  it('aceita inteiro de zero para cima', () => {
    expect(parseCount('0')).toBe(0);
    expect(parseCount('42')).toBe(42);
    expect(parseCount(' 7 ')).toBe(7);
  });

  it('recusa o que nao e um inteiro simples', () => {
    expect(parseCount('')).toBeNull();
    expect(parseCount('-3')).toBeNull();
    expect(parseCount('1.5')).toBeNull();
    expect(parseCount('1,5')).toBeNull();
    expect(parseCount('dez')).toBeNull();
    expect(parseCount('1e3')).toBeNull();
    expect(parseCount('99999999999999999999')).toBeNull();
  });
});

describe('checkQuestions', () => {
  it('trata os dois campos vazios como "nao registrou questoes"', () => {
    expect(checkQuestions(draft(''))).toEqual({ status: 'empty' });
    expect(checkQuestions(draft('   ', '  '))).toEqual({ status: 'empty' });
  });

  it('exige o total mesmo com a chave desligada', () => {
    const result = checkQuestions(draft('', '5'));
    expect(result).toMatchObject({ status: 'error', field: 'total' });
  });

  it('calcula o aproveitamento quando esta tudo preenchido', () => {
    expect(checkQuestions(draft('20', '17'))).toEqual({
      status: 'ok',
      total: 20,
      correct: 17,
      rate: 85,
    });
  });

  it('aceita so o total quando a chave esta desligada', () => {
    expect(checkQuestions(draft('20'))).toEqual({
      status: 'ok',
      total: 20,
      correct: null,
      rate: null,
    });
  });

  it('cobra os acertos quando a chave esta ligada', () => {
    const result = checkQuestions(draft('20', '', true));
    expect(result).toEqual({
      status: 'error',
      field: 'correct',
      message: 'Informe quantas questões você acertou.',
    });
  });

  it('impede acertos maiores que o total', () => {
    const result = checkQuestions(draft('10', '11'));
    expect(result).toMatchObject({
      status: 'error',
      field: 'correct',
      message: 'Os acertos não podem passar do total de questões.',
    });
  });

  it('aceita acertar todas', () => {
    expect(checkQuestions(draft('10', '10', true))).toEqual({
      status: 'ok',
      total: 10,
      correct: 10,
      rate: 100,
    });
  });

  it('aceita total zero, sem inventar aproveitamento', () => {
    expect(checkQuestions(draft('0', '0'))).toEqual({
      status: 'ok',
      total: 0,
      correct: 0,
      rate: null,
    });
  });

  it('recusa numeros que nao sao inteiros simples', () => {
    expect(checkQuestions(draft('-1'))).toMatchObject({ status: 'error', field: 'total' });
    expect(checkQuestions(draft('10', '2,5'))).toMatchObject({ status: 'error', field: 'correct' });
    expect(checkQuestions(draft('10', '-2'))).toMatchObject({ status: 'error', field: 'correct' });
  });
});
