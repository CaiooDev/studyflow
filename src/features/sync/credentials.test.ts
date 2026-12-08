import { describe, expect, it } from 'vitest';
import {
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  validateEmail,
  validatePassword,
  validatePasswordAgain,
} from './credentials.ts';

describe('normalizeEmail', () => {
  it('tira espacos e passa para minusculas', () => {
    expect(normalizeEmail('  Alguem@Exemplo.COM ')).toBe('alguem@exemplo.com');
  });
});

describe('validateEmail', () => {
  it('aceita um e-mail comum', () => {
    expect(validateEmail('alguem@exemplo.com')).toBeNull();
  });

  it('aceita ponto e sinal de mais antes da arroba', () => {
    expect(validateEmail('nome.sobrenome+estudo@exemplo.com.br')).toBeNull();
  });

  it('cobra o campo vazio', () => {
    expect(validateEmail('   ')).toBe('Escreva seu e-mail.');
  });

  it('recusa endereco sem arroba, sem dominio ou com espaco', () => {
    expect(validateEmail('alguem')).toBe('Escreva um e-mail válido.');
    expect(validateEmail('alguem@exemplo')).toBe('Escreva um e-mail válido.');
    expect(validateEmail('al guem@exemplo.com')).toBe('Escreva um e-mail válido.');
    expect(validateEmail('@exemplo.com')).toBe('Escreva um e-mail válido.');
  });
});

describe('validatePassword', () => {
  it('aceita senha com o tamanho minimo', () => {
    expect(validatePassword('a'.repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });

  it('cobra a senha vazia', () => {
    expect(validatePassword('')).toBe('Escreva uma senha.');
  });

  it('recusa senha curta', () => {
    expect(validatePassword('a'.repeat(MIN_PASSWORD_LENGTH - 1))).toBe(
      `A senha precisa de pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  });

  it('nao mexe em espacos: a senha vai como foi digitada', () => {
    expect(validatePassword('  '.repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });
});

describe('validatePasswordAgain', () => {
  it('aceita as duas iguais', () => {
    expect(validatePasswordAgain('segredo123', 'segredo123')).toBeNull();
  });

  it('cobra a repeticao vazia', () => {
    expect(validatePasswordAgain('segredo123', '')).toBe('Repita a senha.');
  });

  it('avisa quando as duas nao batem', () => {
    expect(validatePasswordAgain('segredo123', 'segredo124')).toBe(
      'As duas senhas não são iguais.',
    );
  });
});
