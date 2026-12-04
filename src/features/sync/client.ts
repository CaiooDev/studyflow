/**
 * Conversa com o Supabase por HTTP puro (`fetch`), sem biblioteca.
 *
 * Sao poucos caminhos: criar a conta, entrar, renovar o token, enviar
 * registros (_upsert_), pedir registros e apagar a conta. Escrever isso
 * a mao custa umas 150 linhas e evita somar um pacote de cliente ao app, que e
 * instalado no celular e precisa ser leve.
 *
 * Todo erro sai daqui como `SyncError`, com texto pronto para a tela.
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSyncConfigured } from './config.ts';
import { clearSession, isExpiring, readSession, writeSession } from './session.ts';
import type { SyncSession } from './session.ts';

/** Erro de sincronizacao, com uma mensagem que pode aparecer na tela. */
export class SyncError extends Error {
  /** true quando nao vale a pena tentar de novo sem mudar algo. */
  readonly permanent: boolean;

  constructor(message: string, permanent = false) {
    super(message);
    this.name = 'SyncError';
    this.permanent = permanent;
  }
}

const OFFLINE =
  'Sem conexão agora. O que você fez está guardado no aparelho e sobe na próxima sincronização.';

const NOT_CONFIGURED = 'A sincronização não está configurada nesta versão do app.';

const NO_SESSION = 'Sua sessão expirou. Entre de novo com seu e-mail e senha.';

/**
 * Mensagens do Supabase vem em ingles. As que a pessoa pode ver sao poucas e
 * previsiveis, entao viram texto em portugues; o resto passa como veio, que e
 * melhor do que esconder o motivo da falha.
 */
const TRANSLATIONS: readonly [string, string][] = [
  ['invalid login credentials', 'E-mail ou senha incorretos.'],
  ['already registered', 'Já existe uma conta com este e-mail. Entre com a senha dela.'],
  ['user already exists', 'Já existe uma conta com este e-mail. Entre com a senha dela.'],
  ['password should be at least', 'A senha é curta demais para este projeto.'],
  ['email not confirmed', 'Este e-mail ainda não foi confirmado no Supabase.'],
  ['unable to validate email', 'E-mail inválido.'],
  ['address is invalid', 'E-mail inválido.'],
  ['invalid refresh token', NO_SESSION],
  ['refresh token not found', NO_SESSION],
  ['for security purposes', 'Espere alguns segundos antes de tentar de novo.'],
  ['signups not allowed', 'Este projeto não está aceitando contas novas.'],
];

function translate(detail: string): string {
  const lower = detail.toLowerCase();
  for (const [needle, text] of TRANSLATIONS) {
    if (lower.includes(needle)) return text;
  }

  return detail;
}

function headers(token?: string): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/** Mensagem de erro que o Supabase devolve, quando devolve. */
function readErrorMessage(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;

  const record = body as Record<string, unknown>;
  for (const key of ['error_description', 'msg', 'message', 'error', 'hint']) {
    const value = record[key];
    if (typeof value === 'string' && value !== '') return value;
  }

  return null;
}

async function send(path: string, init: RequestInit): Promise<unknown> {
  if (!isSyncConfigured()) throw new SyncError(NOT_CONFIGURED, true);

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}${path}`, init);
  } catch {
    // Sem rede, DNS fora do ar, celular no modo aviao: tudo cai aqui.
    throw new SyncError(OFFLINE);
  }

  const text = await response.text();
  let body: unknown = null;
  if (text !== '') {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (response.ok) return body;

  const raw = readErrorMessage(body);
  const detail = raw === null ? null : translate(raw);

  if (response.status === 401 || response.status === 403) {
    throw new SyncError(detail ?? NO_SESSION, true);
  }

  if (response.status === 429) {
    throw new SyncError('Muitas tentativas em pouco tempo. Espere um minuto e tente de novo.');
  }

  if (response.status >= 500) {
    throw new SyncError('O servidor da sincronização está fora do ar. Tente mais tarde.');
  }

  throw new SyncError(detail ?? `A sincronização falhou (erro ${response.status}).`, true);
}

// ----------------------------------------------------------------- login

export interface AuthTokens {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  user?: unknown;
}

function asSession(body: unknown): SyncSession {
  const tokens = (body ?? {}) as AuthTokens;
  const user = (tokens.user ?? {}) as Record<string, unknown>;

  const accessToken = typeof tokens.access_token === 'string' ? tokens.access_token : '';
  const refreshToken = typeof tokens.refresh_token === 'string' ? tokens.refresh_token : '';
  const userId = typeof user.id === 'string' ? user.id : '';
  const email = typeof user.email === 'string' ? user.email : '';
  const expiresIn = typeof tokens.expires_in === 'number' ? tokens.expires_in : 3600;

  if (accessToken === '' || refreshToken === '' || userId === '') {
    throw new SyncError('O servidor respondeu sem a sessão. Tente entrar de novo.', true);
  }

  return {
    accessToken,
    refreshToken,
    expiresAt: Date.now() + expiresIn * 1000,
    userId,
    email,
  };
}

/** Diz se a resposta do login trouxe mesmo uma sessao. */
function hasTokens(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false;
  const token = (body as AuthTokens).access_token;

  return typeof token === 'string' && token !== '';
}

/**
 * Cria a conta e entra.
 *
 * Com _Confirm email_ desligado no projeto, o Supabase responde com a sessao
 * pronta. Ligado, ele responde so com o usuario - e ai nao da para entrar sem
 * clicar num link no e-mail, que e justamente o que este app evita.
 */
export async function signUp(email: string, password: string): Promise<SyncSession> {
  const body = await send('/auth/v1/signup', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, password }),
  });

  if (!hasTokens(body)) {
    throw new SyncError(
      'A conta foi criada, mas o projeto está pedindo confirmação por e-mail. Desligue "Confirm email" no Supabase para entrar direto.',
      true,
    );
  }

  const session = asSession(body);
  writeSession(session);

  return session;
}

/** Entra numa conta que ja existe. */
export async function signIn(email: string, password: string): Promise<SyncSession> {
  const body = await send('/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, password }),
  });

  const session = asSession(body);
  writeSession(session);

  return session;
}

/** Renovacao em andamento, para duas chamadas juntas nao renovarem duas vezes. */
let refreshing: Promise<SyncSession> | null = null;

async function refresh(session: SyncSession): Promise<SyncSession> {
  const body = await send('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });

  const next = asSession(body);
  writeSession(next);

  return next;
}

/**
 * Token de acesso valido. Renova sozinho quando esta perto de vencer, e, se a
 * renovacao for recusada, apaga a sessao - o login venceu de verdade.
 */
export async function getAccessToken(): Promise<string> {
  const session = readSession();
  if (!session) throw new SyncError(NO_SESSION, true);

  if (!isExpiring(session, Date.now())) return session.accessToken;

  refreshing ??= refresh(session).finally(() => {
    refreshing = null;
  });

  try {
    return (await refreshing).accessToken;
  } catch (error) {
    if (error instanceof SyncError && error.permanent) clearSession();
    throw error;
  }
}

export async function signOut(): Promise<void> {
  const session = readSession();
  clearSession();
  if (!session) return;

  try {
    await send('/auth/v1/logout', { method: 'POST', headers: headers(session.accessToken) });
  } catch {
    // A sessao local ja foi apagada: avisar o servidor e so educacao.
  }
}

// ------------------------------------------------------------------ dados

/** Envia (ou atualiza) registros de uma tabela de uma vez. */
export async function upsertRows(table: string, rows: readonly unknown[]): Promise<void> {
  if (rows.length === 0) return;

  const token = await getAccessToken();

  await send(`/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      ...headers(token),
      // merge-duplicates = atualiza o registro que ja existe, pela chave.
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
}

export interface FetchRowsOptions {
  /** Traz o que tem `server_updated_at` maior ou igual a este carimbo. */
  since: string | null;
  limit: number;
  offset: number;
}

/** Pede uma pagina de registros de uma tabela. */
export async function fetchRows(
  table: string,
  options: FetchRowsOptions,
): Promise<Record<string, unknown>[]> {
  const token = await getAccessToken();

  const params = new URLSearchParams({
    select: '*',
    order: 'server_updated_at.asc,id.asc',
    limit: String(options.limit),
    offset: String(options.offset),
  });

  if (options.since !== null) params.set('server_updated_at', `gte.${options.since}`);

  const body = await send(`/rest/v1/${table}?${params.toString()}`, {
    method: 'GET',
    headers: headers(token),
  });

  return Array.isArray(body) ? (body as Record<string, unknown>[]) : [];
}

/** Apaga a conta no servidor (e os dados dela, por cascata). */
export async function deleteAccount(): Promise<void> {
  const token = await getAccessToken();

  await send('/rest/v1/rpc/delete_account', {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({}),
  });

  clearSession();
}
