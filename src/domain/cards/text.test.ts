import { describe, expect, it } from 'vitest';
import {
  cardFrontKey,
  cardKey,
  cardPreview,
  checkCard,
  isBlankCardText,
  MAX_CARD_LENGTH,
  normalizeCardText,
  parseCardSegments,
} from './text.ts';

describe('normalizeCardText', () => {
  it('arruma fim de linha, espacos e linhas vazias demais', () => {
    expect(normalizeCardText('  oi  ')).toBe('oi');
    expect(normalizeCardText('a\r\nb')).toBe('a\nb');
    expect(normalizeCardText('a   \nb')).toBe('a\nb');
    expect(normalizeCardText('a\n\n\n\nb')).toBe('a\n\nb');
    expect(normalizeCardText('\n\ntexto\n\n')).toBe('texto');
  });

  it('preserva a quebra de linha simples e dupla', () => {
    expect(normalizeCardText('a\nb')).toBe('a\nb');
    expect(normalizeCardText('a\n\nb')).toBe('a\n\nb');
  });
});

describe('isBlankCardText', () => {
  it('considera vazio o que e so espaco', () => {
    expect(isBlankCardText('')).toBe(true);
    expect(isBlankCardText('   \n  ')).toBe(true);
    expect(isBlankCardText('a')).toBe(false);
  });
});

describe('cardFrontKey / cardKey', () => {
  it('ignora maiusculas e espacos repetidos', () => {
    expect(cardFrontKey('O que é um  ponteiro?')).toBe(cardFrontKey('o que é UM ponteiro?'));
    expect(cardFrontKey(' malloc ')).toBe('malloc');
    expect(cardFrontKey('a\nb')).toBe('a b');
  });

  it('nao confunde acento com letra sem acento', () => {
    expect(cardFrontKey('calculo')).not.toBe(cardFrontKey('cálculo'));
  });

  it('separa a materia da frente', () => {
    expect(cardKey('s1', 'malloc')).not.toBe(cardKey('s2', 'malloc'));
    expect(cardKey(null, 'malloc')).not.toBe(cardKey('s1', 'malloc'));
    expect(cardKey('s1', 'Malloc')).toBe(cardKey('s1', 'malloc'));
  });
});

describe('parseCardSegments', () => {
  it('texto sem crase vira um pedaco so', () => {
    expect(parseCardSegments('um texto')).toEqual([{ kind: 'text', value: 'um texto' }]);
  });

  it('separa o trecho entre crases', () => {
    expect(parseCardSegments('use `malloc` aqui')).toEqual([
      { kind: 'text', value: 'use ' },
      { kind: 'code', value: 'malloc' },
      { kind: 'text', value: ' aqui' },
    ]);
  });

  it('aceita mais de um trecho e o trecho no comeco', () => {
    expect(parseCardSegments('`a` e `b`')).toEqual([
      { kind: 'code', value: 'a' },
      { kind: 'text', value: ' e ' },
      { kind: 'code', value: 'b' },
    ]);
  });

  it('crase sozinha, vazia ou em outra linha fica como letra', () => {
    expect(parseCardSegments('custa 5` a unidade')).toEqual([
      { kind: 'text', value: 'custa 5` a unidade' },
    ]);
    expect(parseCardSegments('`` vazio')).toEqual([{ kind: 'text', value: '`` vazio' }]);
    expect(parseCardSegments('`abre\nfecha`')).toEqual([{ kind: 'text', value: '`abre\nfecha`' }]);
  });
});

describe('checkCard', () => {
  it('aceita frente e verso escritos, devolvendo o texto limpo', () => {
    expect(checkCard({ front: '  malloc  ', back: ' aloca memória ' })).toEqual({
      status: 'ok',
      front: 'malloc',
      back: 'aloca memória',
    });
  });

  it('cobra a frente antes do verso', () => {
    const check = checkCard({ front: '   ', back: '' });

    expect(check).toEqual({ status: 'error', field: 'front', message: 'Escreva a frente.' });
  });

  it('cobra o verso quando so a frente esta escrita', () => {
    const check = checkCard({ front: 'malloc', back: '  ' });

    expect(check.status).toBe('error');
    if (check.status === 'error') expect(check.field).toBe('back');
  });

  it('recusa texto gigante', () => {
    const huge = 'a'.repeat(MAX_CARD_LENGTH + 1);

    expect(checkCard({ front: huge, back: 'b' }).status).toBe('error');
    expect(checkCard({ front: 'a', back: huge }).status).toBe('error');
  });
});

describe('cardPreview', () => {
  it('junta as linhas numa so', () => {
    expect(cardPreview('a\nb')).toBe('a b');
  });

  it('corta o texto longo com reticencias', () => {
    const preview = cardPreview('a'.repeat(100), 10);

    expect(preview).toHaveLength(10);
    expect(preview.endsWith('…')).toBe(true);
  });
});
