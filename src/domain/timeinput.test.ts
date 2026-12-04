import { describe, expect, it } from 'vitest';
import {
  checkClock,
  composeTime,
  isClockTime,
  MAX_HOUR,
  MAX_MINUTE,
  MINUTE_STEP,
  padClockPart,
  parseClockPart,
  splitTime,
  stepClockPart,
} from './timeinput.ts';

describe('padClockPart', () => {
  it('poe zero a esquerda em um digito', () => {
    expect(padClockPart(9)).toBe('09');
    expect(padClockPart(0)).toBe('00');
  });

  it('deixa dois digitos como estao', () => {
    expect(padClockPart(23)).toBe('23');
  });
});

describe('parseClockPart', () => {
  it('le um e dois digitos', () => {
    expect(parseClockPart('9', MAX_HOUR)).toBe(9);
    expect(parseClockPart('09', MAX_HOUR)).toBe(9);
    expect(parseClockPart('00', MAX_HOUR)).toBe(0);
  });

  it('aceita o maximo de cada casa', () => {
    expect(parseClockPart('23', MAX_HOUR)).toBe(23);
    expect(parseClockPart('59', MAX_MINUTE)).toBe(59);
  });

  it('recusa acima do maximo', () => {
    expect(parseClockPart('24', MAX_HOUR)).toBeNull();
    expect(parseClockPart('60', MAX_MINUTE)).toBeNull();
  });

  it('recusa vazio, texto, negativo e tres digitos', () => {
    expect(parseClockPart('', MAX_HOUR)).toBeNull();
    expect(parseClockPart('ab', MAX_HOUR)).toBeNull();
    expect(parseClockPart('-1', MAX_HOUR)).toBeNull();
    expect(parseClockPart('012', MAX_HOUR)).toBeNull();
    expect(parseClockPart('1,5', MAX_HOUR)).toBeNull();
  });

  it('ignora espacos em volta', () => {
    expect(parseClockPart(' 7 ', MAX_HOUR)).toBe(7);
  });
});

describe('stepClockPart', () => {
  it('anda um de cada vez na hora', () => {
    expect(stepClockPart(9, 1, MAX_HOUR)).toBe(10);
    expect(stepClockPart(9, -1, MAX_HOUR)).toBe(8);
  });

  it('da a volta nas duas pontas da hora', () => {
    expect(stepClockPart(23, 1, MAX_HOUR)).toBe(0);
    expect(stepClockPart(0, -1, MAX_HOUR)).toBe(23);
  });

  it('da a volta nas duas pontas do minuto', () => {
    expect(stepClockPart(55, 1, MAX_MINUTE, MINUTE_STEP)).toBe(0);
    expect(stepClockPart(0, -1, MAX_MINUTE, MINUTE_STEP)).toBe(55);
  });

  it('encaixa no multiplo do passo, no sentido do movimento', () => {
    expect(stepClockPart(7, 1, MAX_MINUTE, MINUTE_STEP)).toBe(10);
    expect(stepClockPart(7, -1, MAX_MINUTE, MINUTE_STEP)).toBe(5);
  });

  it('num valor que ja esta no multiplo, anda um passo inteiro', () => {
    expect(stepClockPart(10, 1, MAX_MINUTE, MINUTE_STEP)).toBe(15);
    expect(stepClockPart(10, -1, MAX_MINUTE, MINUTE_STEP)).toBe(5);
  });
});

describe('composeTime e splitTime', () => {
  it('monta com zero a esquerda', () => {
    expect(composeTime(9, 5)).toBe('09:05');
    expect(composeTime(0, 0)).toBe('00:00');
  });

  it('vai e volta sem perder nada', () => {
    expect(splitTime(composeTime(23, 59))).toEqual({ hour: 23, minute: 59 });
  });

  it('le horario sem o zero da hora', () => {
    expect(splitTime('9:05')).toEqual({ hour: 9, minute: 5 });
  });

  it('recusa horario fora de faixa ou mal escrito', () => {
    expect(splitTime('24:00')).toBeNull();
    expect(splitTime('09:60')).toBeNull();
    expect(splitTime('09:5')).toBeNull();
    expect(splitTime('0905')).toBeNull();
    expect(splitTime('')).toBeNull();
  });
});

describe('isClockTime', () => {
  it('aceita horario e recusa o resto', () => {
    expect(isClockTime('09:05')).toBe(true);
    expect(isClockTime('9:05')).toBe(true);
    expect(isClockTime('25:00')).toBe(false);
    expect(isClockTime(null)).toBe(false);
    expect(isClockTime(905)).toBe(false);
  });
});

describe('checkClock', () => {
  it('dois campos vazios significam "sem horario"', () => {
    expect(checkClock('', '')).toEqual({ status: 'empty' });
    expect(checkClock('  ', ' ')).toEqual({ status: 'empty' });
  });

  it('monta o horario com zero a esquerda', () => {
    expect(checkClock('9', '5')).toEqual({ status: 'ok', value: '09:05', hour: 9, minute: 5 });
  });

  it('cobra a hora quando so o minuto foi escrito', () => {
    expect(checkClock('', '30')).toEqual({
      status: 'error',
      kind: 'blank',
      field: 'hour',
      message: 'Escreva a hora.',
    });
  });

  it('cobra o minuto quando so a hora foi escrita', () => {
    expect(checkClock('8', '')).toEqual({
      status: 'error',
      kind: 'blank',
      field: 'minute',
      message: 'Escreva os minutos.',
    });
  });

  it('avisa a faixa de cada casa', () => {
    expect(checkClock('24', '00')).toEqual({
      status: 'error',
      kind: 'range',
      field: 'hour',
      message: 'A hora vai de 00 a 23.',
    });
    expect(checkClock('10', '60')).toEqual({
      status: 'error',
      kind: 'range',
      field: 'minute',
      message: 'Os minutos vão de 00 a 59.',
    });
  });

  it('reclama primeiro da hora, quando as duas estao erradas', () => {
    expect(checkClock('99', '99')).toMatchObject({ field: 'hour' });
  });

  it('separa campo vazio de valor impossivel', () => {
    expect(checkClock('', '30')).toMatchObject({ kind: 'blank' });
    expect(checkClock('99', '30')).toMatchObject({ kind: 'range' });
  });
});
