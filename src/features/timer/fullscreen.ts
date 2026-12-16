/**
 * A tela cheia de verdade, a do navegador.
 *
 * E um **extra**: quem faz o trabalho e o overlay em CSS, que ja cobre a barra
 * de abas e o mini-cronometro. Quando a Fullscreen API existe (computador,
 * Android), ela some tambem com a barra de endereco do navegador. No iPhone a
 * `requestFullscreen` nao existe para elementos comuns, e o app instalado ja
 * roda sem barra nenhuma - entao la isso simplesmente nao e chamado, e nada
 * quebra.
 *
 * Tudo dentro de `try`: a chamada pode ser recusada (sem gesto da pessoa, ou
 * por politica do navegador) e isso nunca pode derrubar o cronometro.
 */

/** Os nomes antigos, do Safari de computador. */
interface WebkitElement extends Element {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export function supportsFullscreen(): boolean {
  const element = document.documentElement as WebkitElement;

  return typeof element.requestFullscreen === 'function' || !!element.webkitRequestFullscreen;
}

export function isFullscreen(): boolean {
  const doc = document as WebkitDocument;

  return (doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null) !== null;
}

export async function enterFullscreen(element: Element | null): Promise<void> {
  const target = (element ?? document.documentElement) as WebkitElement;

  try {
    if (typeof target.requestFullscreen === 'function') await target.requestFullscreen();
    else if (target.webkitRequestFullscreen) await target.webkitRequestFullscreen();
  } catch {
    // Recusado: o overlay em CSS continua valendo sozinho.
  }
}

export async function leaveFullscreen(): Promise<void> {
  if (!isFullscreen()) return;

  const doc = document as WebkitDocument;

  try {
    if (typeof doc.exitFullscreen === 'function') await doc.exitFullscreen();
    else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  } catch {
    // Ja saiu, ou o navegador nao deixou. Nao ha o que fazer.
  }
}

/**
 * Avisa quando a tela cheia do navegador entra ou sai - inclusive quando quem
 * saiu foi o proprio navegador (o Esc dele, por exemplo). Sem isso, o botao da
 * tela diria "sair" com a tela cheia ja fechada.
 */
export function onFullscreenChange(listener: () => void): () => void {
  document.addEventListener('fullscreenchange', listener);
  document.addEventListener('webkitfullscreenchange', listener);

  return () => {
    document.removeEventListener('fullscreenchange', listener);
    document.removeEventListener('webkitfullscreenchange', listener);
  };
}
