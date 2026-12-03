import { useState } from 'react';
import { readTheme, setTheme as persistTheme } from './theme.ts';
import type { ThemeChoice } from './theme.ts';

/** Tema atual e como trocar. A troca vale na hora, sem recarregar a tela. */
export function useTheme(): { theme: ThemeChoice; changeTheme: (choice: ThemeChoice) => void } {
  const [theme, setThemeState] = useState<ThemeChoice>(() => readTheme());

  function changeTheme(choice: ThemeChoice) {
    persistTheme(choice);
    setThemeState(choice);
  }

  return { theme, changeTheme };
}
