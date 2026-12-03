/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

/** Versao do app injetada pelo Vite (ver `define` no vite.config.ts). */
declare const __APP_VERSION__: string;

/**
 * Variaveis de ambiente do app. Declaradas uma por uma (e opcionais) porque o
 * `.env` pode nao existir: a v1 funciona sem sincronizacao nenhuma.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
