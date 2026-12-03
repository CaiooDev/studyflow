/**
 * Endereco e chave publica do Supabase, lidos do `.env` no momento do build.
 *
 * A chave `anon` e publica de proposito: ela vai dentro do app, que roda no
 * celular de quem usa. Quem protege os dados sao as politicas de seguranca por
 * linha (RLS) do `supabase/schema.sql`, nao o segredo da chave. A chave
 * `service_role` nunca entra aqui.
 *
 * Sem as duas variaveis, o app continua funcionando inteiro - so sem a aba de
 * sincronizacao. E assim que a v1 segue de pe.
 */
const rawUrl = import.meta.env.VITE_SUPABASE_URL ?? '';

/** Sem a barra do fim, para montar os caminhos sem barra dobrada. */
export const SUPABASE_URL = rawUrl.trim().replace(/\/+$/, '');

export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export function isSyncConfigured(): boolean {
  return SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== '';
}
