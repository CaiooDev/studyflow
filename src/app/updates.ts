/**
 * Quando procurar por uma versao nova do app.
 *
 * O navegador so procura sozinho quando a pagina e aberta do zero. No iPhone,
 * o app instalado quase nunca e aberto do zero: ele volta do segundo plano,
 * com a mesma pagina de horas atras - e aí o aviso de "Nova versao disponivel"
 * nunca aparecia, mesmo com o deploy no ar ha dias.
 *
 * A correcao e pedir a verificacao na mao (`registration.update()`) quando o
 * app volta a ficar visivel e, enquanto ele fica aberto, de hora em hora.
 * Quem decide *se* vale verificar e a funcao pura abaixo; quem faz a chamada e
 * `checkForUpdate`, e quem liga os eventos e o `UpdatePrompt`.
 */

/** De quanto em quanto tempo verificar, com o app aberto. */
export const UPDATE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Menor intervalo entre duas verificacoes.
 *
 * Trocar de app e voltar e coisa de segundos, e sem essa trava cada ida e
 * volta bateria na rede. Um minuto e curto o bastante para quem voltou ao app
 * depois de um deploy ver o aviso, e longo o bastante para nao incomodar.
 */
export const UPDATE_MIN_GAP_MS = 60 * 1000;

export interface UpdateCheckInput {
  /** Quando foi a ultima verificacao (0 = nenhuma ainda). */
  lastCheckedAt: number;
  now: number;
  /** Se o aparelho acha que tem internet. */
  online: boolean;
  /** Se ja ha um service worker sendo instalado agora. */
  installing: boolean;
}

/** Se vale a pena perguntar ao servidor se existe versao nova. */
export function shouldCheckForUpdate(input: UpdateCheckInput): boolean {
  // Sem internet nao ha o que perguntar.
  if (!input.online) return false;
  // Uma instalacao em andamento ja e a propria verificacao, acontecendo.
  if (input.installing) return false;

  return input.now - input.lastCheckedAt >= UPDATE_MIN_GAP_MS;
}

/**
 * Pergunta ao servidor se o service worker mudou.
 *
 * O arquivo e buscado antes com `cache: 'no-store'` porque e assim que a
 * propria documentacao do `vite-plugin-pwa` recomenda: `update()` contra um
 * servidor fora do ar, ou contra uma resposta que nao e o script, nao tem como
 * dar certo - e aqui ela nem chega a ser chamada. Qualquer erro e engolido: o
 * app continua funcionando com a versao que ja esta instalada.
 */
export async function checkForUpdate(
  swUrl: string,
  registration: ServiceWorkerRegistration,
): Promise<void> {
  try {
    const response = await fetch(swUrl, {
      cache: 'no-store',
      headers: { 'cache-control': 'no-cache' },
    });

    if (response.status !== 200) return;

    await registration.update();
  } catch {
    // Offline, servidor fora do ar ou resposta estranha: fica como esta.
  }
}
