/** O que o app precisa saber sobre o aparelho e o navegador. */

/**
 * O app esta rodando instalado (aberto pela tela de inicio), e nao numa aba do
 * navegador. O iOS nao implementa `display-mode: standalone` em versoes
 * antigas, mas marca `navigator.standalone`.
 */
export function isInstalled(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || window.matchMedia('(display-mode: standalone)').matches;
}
