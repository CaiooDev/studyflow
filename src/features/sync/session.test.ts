import { describe, expect, it } from 'vitest';
import { isExpiring, parseSession, REFRESH_MARGIN_MS } from './session.ts';
import type { SyncSession } from './session.ts';

const SESSION: SyncSession = {
  accessToken: 'token-de-acesso',
  refreshToken: 'token-de-renovacao',
  expiresAt: 1_800_000_000_000,
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'caio@exemplo.com',
};

describe('parseSession', () => {
  it('le a sessao que o app mesmo gravou', () => {
    expect(parseSession(JSON.stringify(SESSION))).toEqual(SESSION);
  });

  it('entende "ninguem logado" quando nao ha nada guardado', () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession('')).toBeNull();
  });

  it('recusa conteudo que nao e JSON de objeto', () => {
    expect(parseSession('nao sou json')).toBeNull();
    expect(parseSession('[1, 2]')).toBeNull();
    expect(parseSession('"texto"')).toBeNull();
    expect(parseSession('null')).toBeNull();
  });

  it('recusa sessao sem algum dos campos, em vez de entrar pela metade', () => {
    for (const key of ['accessToken', 'refreshToken', 'userId', 'email', 'expiresAt'] as const) {
      const quebrada: Record<string, unknown> = { ...SESSION };
      delete quebrada[key];

      expect(parseSession(JSON.stringify(quebrada))).toBeNull();
    }
  });

  it('recusa campo de tipo errado ou texto vazio', () => {
    expect(parseSession(JSON.stringify({ ...SESSION, expiresAt: 'amanha' }))).toBeNull();
    expect(parseSession(JSON.stringify({ ...SESSION, accessToken: '' }))).toBeNull();
    expect(parseSession(JSON.stringify({ ...SESSION, userId: 42 }))).toBeNull();
  });
});

describe('isExpiring', () => {
  it('avisa com a margem de antecedencia, nao na hora exata', () => {
    const quaseVencendo = SESSION.expiresAt - REFRESH_MARGIN_MS + 1;

    expect(isExpiring(SESSION, quaseVencendo)).toBe(true);
    expect(isExpiring(SESSION, SESSION.expiresAt - REFRESH_MARGIN_MS - 1)).toBe(false);
  });

  it('token ja vencido conta como vencendo', () => {
    expect(isExpiring(SESSION, SESSION.expiresAt + 1)).toBe(true);
  });
});
