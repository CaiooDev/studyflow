import { describe, expect, it } from 'vitest';
import { shouldCheckForUpdate, UPDATE_MIN_GAP_MS } from './updates.ts';

const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);

function input(patch: Partial<Parameters<typeof shouldCheckForUpdate>[0]> = {}) {
  return {
    lastCheckedAt: 0,
    now: NOW,
    online: true,
    installing: false,
    ...patch,
  };
}

describe('shouldCheckForUpdate', () => {
  it('verifica quando nunca verificou', () => {
    expect(shouldCheckForUpdate(input())).toBe(true);
  });

  it('nao verifica offline', () => {
    expect(shouldCheckForUpdate(input({ online: false }))).toBe(false);
  });

  it('nao verifica com uma instalacao em andamento', () => {
    expect(shouldCheckForUpdate(input({ installing: true }))).toBe(false);
  });

  it('segura verificacoes seguidas: trocar de app e voltar nao bate na rede', () => {
    const lastCheckedAt = NOW - 5000;

    expect(shouldCheckForUpdate(input({ lastCheckedAt }))).toBe(false);
  });

  it('volta a verificar passada a folga', () => {
    expect(shouldCheckForUpdate(input({ lastCheckedAt: NOW - UPDATE_MIN_GAP_MS }))).toBe(true);
    expect(shouldCheckForUpdate(input({ lastCheckedAt: NOW - UPDATE_MIN_GAP_MS + 1 }))).toBe(false);
  });

  it('o relogio do aparelho andando para tras nao trava a verificacao', () => {
    // `lastCheckedAt` no futuro so adia; a hora seguinte resolve.
    expect(shouldCheckForUpdate(input({ lastCheckedAt: NOW + 10_000 }))).toBe(false);
  });
});
