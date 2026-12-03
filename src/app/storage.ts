/**
 * Acesso ao `localStorage` para as preferencias do aparelho (tema, boas-vindas
 * ja vistas). Nada de dados de estudo: esses vivem no IndexedDB.
 *
 * Toda leitura e gravacao fica dentro de `try`: no modo privado do Safari, e
 * com cookies bloqueados, o `localStorage` existe mas lanca erro no uso. Quando
 * isso acontece, o app continua funcionando - so nao lembra da preferencia.
 */

export function readString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sem onde guardar: a preferencia vale so nesta sessao.
  }
}

export function readFlag(key: string): boolean {
  return readString(key) === 'true';
}

export function writeFlag(key: string, value: boolean): void {
  writeString(key, value ? 'true' : 'false');
}
