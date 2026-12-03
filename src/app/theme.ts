/**
 * Tema do app: claro, escuro ou seguir o sistema.
 *
 * A escolha vive no `localStorage`, e nao no IndexedDB, por dois motivos: e uma
 * preferencia do aparelho (nunca vai sincronizar) e precisa ser lida de forma
 * sincrona antes da primeira pintura. Por isso tambem existe um script pequeno
 * no index.html: ele aplica o tema antes de o React subir, para o app nao
 * piscar claro antes de ficar escuro.
 */
import { readString, writeString } from './storage.ts';

export type ThemeChoice = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'studyflow.theme';

export const DEFAULT_THEME: ThemeChoice = 'system';

export const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Do sistema' },
];

function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** Le a escolha guardada, ou o tema do sistema se nao houver nenhuma. */
export function readTheme(): ThemeChoice {
  const stored = readString(THEME_STORAGE_KEY);
  return isThemeChoice(stored) ? stored : DEFAULT_THEME;
}

/**
 * Cores da barra de status (Android e Chrome) guardadas como estao no
 * index.html: uma para tema claro e outra para escuro, cada uma com seu
 * `media`. Guardar aqui permite voltar a elas quando a escolha e "do sistema".
 */
let authoredThemeColors: { meta: HTMLMetaElement; content: string }[] | null = null;

function themeColorMetas(): { meta: HTMLMetaElement; content: string }[] {
  authoredThemeColors ??= [
    ...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
  ].map((meta) => ({ meta, content: meta.content }));

  return authoredThemeColors;
}

function syncThemeColor(choice: ThemeChoice): void {
  const metas = themeColorMetas();

  if (choice === 'system') {
    for (const { meta, content } of metas) meta.content = content;
    return;
  }

  // A cor sai do proprio token --bg: assim nao existe hex repetido no codigo.
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (background === '') return;

  for (const { meta } of metas) meta.content = background;
}

function applyTheme(choice: ThemeChoice): void {
  document.documentElement.dataset.theme = choice;
  syncThemeColor(choice);
}

/** Aplica o tema guardado. Chamado quando o app sobe. */
export function initTheme(): void {
  applyTheme(readTheme());
}

/** Troca o tema e guarda a escolha. */
export function setTheme(choice: ThemeChoice): void {
  applyTheme(choice);
  writeString(THEME_STORAGE_KEY, choice);
}
