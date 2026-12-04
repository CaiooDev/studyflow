/**
 * Dois hooks, com papeis diferentes:
 *
 * - `useSync` e o estado e as acoes para a tela de Ajustes (entrar,
 *   sincronizar agora, sair, apagar a conta);
 * - `useAutoSync` e o gatilho automatico, montado uma vez no app inteiro: ao
 *   abrir, ao voltar para o app, quando a internet volta e um pouco depois de
 *   uma mudanca local.
 *
 * O app e local-first: a tela nunca espera a rede. Sincronizar e sempre uma
 * coisa que acontece atras, e falhar nao atrapalha nada.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSyncInfo } from '../../db/hooks.ts';
import { getSyncState, prepareForUser, wipeLocalData } from '../../db/sync.ts';
import {
  deleteAccount,
  signIn,
  signOut as signOutRemote,
  signUp,
  SyncError,
} from './client.ts';
import { normalizeEmail } from './credentials.ts';
import { isSyncConfigured } from './config.ts';
import { countPending, syncNow } from './engine.ts';
import type { SyncOutcome } from './engine.ts';
import { readSession } from './session.ts';
import type { SyncSession } from './session.ts';

/** Espera depois de uma mudanca local antes de sincronizar sozinho. */
const CHANGE_DELAY_MS = 5000;

/** Tempo minimo entre duas sincronizacoes automaticas. */
const QUIET_MS = 60_000;

export type LoginResult = 'ok' | 'needs-wipe';

export interface SyncControls {
  configured: boolean;
  session: SyncSession | null;
  pending: number;
  syncing: boolean;
  lastSyncAt: number | null;
  error: string | null;
  outcome: SyncOutcome | null;
  /** Entra numa conta que ja existe. `needs-wipe` = o aparelho tem dados de outra conta. */
  enter: (email: string, password: string) => Promise<LoginResult>;
  /** Cria a conta e entra nela. */
  register: (email: string, password: string) => Promise<LoginResult>;
  /** Limpa o aparelho e assume a conta que acabou de entrar. */
  wipeAndEnter: () => Promise<void>;
  sync: () => Promise<void>;
  leave: () => Promise<void>;
  removeAccount: () => Promise<void>;
  dismissError: () => void;
  dismissOutcome: () => void;
}

function describe(error: unknown): string {
  if (error instanceof SyncError) return error.message;
  return 'Não foi possível sincronizar agora. Tente de novo em instantes.';
}

export function useSync(): SyncControls {
  const info = useSyncInfo();
  const configured = isSyncConfigured();

  const [session, setSession] = useState<SyncSession | null>(() => readSession());
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<SyncOutcome | null>(null);

  const pending = info?.pending ?? 0;
  const lastSyncAt = info?.state.lastSyncAt ?? null;

  const run = useCallback(async (silent: boolean) => {
    if (!isSyncConfigured() || !readSession()) return;

    setSyncing(true);
    setError(null);

    try {
      setOutcome(await syncNow());
    } catch (problem) {
      if (!silent) setError(describe(problem));
      // Sessao vencida: a tela precisa voltar a pedir login.
      setSession(readSession());
    } finally {
      setSyncing(false);
    }
  }, []);

  const sync = useCallback(() => run(false), [run]);

  /**
   * O que vale para os dois caminhos de login: guardar a sessao e decidir se os
   * dados que ja estao no aparelho sao desta conta ou de outra pessoa.
   */
  const adopt = useCallback(
    async (next: SyncSession): Promise<LoginResult> => {
      setSession(next);

      const state = await getSyncState();
      if (state.userId !== null && state.userId !== next.userId) return 'needs-wipe';

      await prepareForUser(next.userId);
      void run(false);

      return 'ok';
    },
    [run],
  );

  const enter = useCallback(
    async (email: string, password: string): Promise<LoginResult> =>
      adopt(await signIn(normalizeEmail(email), password)),
    [adopt],
  );

  const register = useCallback(
    async (email: string, password: string): Promise<LoginResult> =>
      adopt(await signUp(normalizeEmail(email), password)),
    [adopt],
  );

  const wipeAndEnter = useCallback(async () => {
    const current = readSession();
    if (!current) return;

    await prepareForUser(current.userId);
    void run(false);
  }, [run]);

  const leave = useCallback(async () => {
    await signOutRemote();
    setSession(null);
    setOutcome(null);
    setError(null);
  }, []);

  const removeAccount = useCallback(async () => {
    await deleteAccount();
    await wipeLocalData();
    setSession(null);
    setOutcome(null);
  }, []);

  return {
    configured,
    session,
    pending,
    syncing,
    lastSyncAt,
    error,
    outcome,
    enter,
    register,
    wipeAndEnter,
    sync,
    leave,
    removeAccount,
    dismissError: () => setError(null),
    dismissOutcome: () => setOutcome(null),
  };
}

/**
 * Gatilho automatico da sincronizacao. Deve ser montado **uma vez**, no
 * esqueleto do app - e nao numa tela, senao a sincronizacao so aconteceria
 * enquanto aquela tela estivesse aberta.
 *
 * Erro aqui nao vai para a tela: se nao deu, fica para a proxima. O que a
 * pessoa fez continua guardado no aparelho.
 */
export function useAutoSync(): void {
  const info = useSyncInfo();
  const pending = info?.pending ?? 0;

  /** Quando a ultima tentativa rodou, para nao repetir sem motivo. */
  const lastAttempt = useRef(0);

  const attempt = useCallback((force: boolean) => {
    if (!isSyncConfigured() || !readSession()) return;
    if (document.visibilityState !== 'visible') return;
    if (!force && Date.now() - lastAttempt.current < QUIET_MS) return;

    lastAttempt.current = Date.now();
    void syncNow().catch(() => {
      // Sem internet, servidor fora, sessao vencida: fica para a proxima.
    });
  }, []);

  /* Abrir o app, voltar para ele, e a internet voltando. */
  useEffect(() => {
    attempt(false);

    function onVisible() {
      attempt(false);
    }

    function onOnline() {
      attempt(true);
    }

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [attempt]);

  /* Mudou algo aqui: sobe daqui a pouco, sem correr atras de cada toque. */
  useEffect(() => {
    if (pending === 0) return;

    const timer = setTimeout(() => attempt(true), CHANGE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pending, attempt]);
}

/** Quantos registros faltam subir, para quem nao quer o hook inteiro. */
export { countPending };
