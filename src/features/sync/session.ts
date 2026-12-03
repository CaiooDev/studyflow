/**
 * Sessao do login (os tokens) guardada no aparelho.
 *
 * Fica no `localStorage`, como o tema: precisa de leitura sincrona na abertura
 * e e informacao deste aparelho. A leitura e desconfiada - o conteudo pode ter
 * sido mexido a mao, e nesse caso vale tratar como "ninguem esta logado".
 */
import { readString, writeString } from '../../app/storage.ts';

export const SESSION_KEY = 'studyflow.session';

export interface SyncSession {
  accessToken: string;
  refreshToken: string;
  /** Quando o token de acesso expira (epoch em milissegundos). */
  expiresAt: number;
  userId: string;
  email: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function parseSession(raw: string | null): SyncSession | null {
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isObject(value)) return null;

  const accessToken = asText(value.accessToken);
  const refreshToken = asText(value.refreshToken);
  const userId = asText(value.userId);
  const email = asText(value.email);
  const expiresAt = typeof value.expiresAt === 'number' ? value.expiresAt : null;

  if (!accessToken || !refreshToken || !userId || !email || expiresAt === null) return null;

  return { accessToken, refreshToken, expiresAt, userId, email };
}

export function readSession(): SyncSession | null {
  return parseSession(readString(SESSION_KEY));
}

export function writeSession(session: SyncSession): void {
  writeString(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  writeString(SESSION_KEY, '');
}

/** Margem para renovar o token antes de ele vencer de verdade. */
export const REFRESH_MARGIN_MS = 60_000;

export function isExpiring(session: SyncSession, at: number): boolean {
  return session.expiresAt - REFRESH_MARGIN_MS <= at;
}
