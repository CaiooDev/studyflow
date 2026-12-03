import { useEffect, useState } from 'react';

/**
 * Devolve o instante atual, atualizado de tempos em tempos, so para a tela
 * poder se redesenhar.
 *
 * O `setInterval` NAO conta o tempo - ele so manda redesenhar. A conta do
 * cronometro sempre sai dos instantes gravados no banco. Por isso, quando o
 * iOS congela o app em segundo plano e os tiques param, nada se perde: ao
 * voltar, o evento `visibilitychange` pede um redesenho e o tempo aparece
 * certo.
 *
 * @param active liga e desliga o relogio (desligado, nao gasta bateria).
 */
export function useNow(active: boolean, intervalMs = 500): number {
  const [instant, setInstant] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;

    const ticker = setInterval(() => setInstant(Date.now()), intervalMs);

    function handleVisibility() {
      if (document.visibilityState === 'visible') setInstant(Date.now());
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);

    return () => {
      clearInterval(ticker);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [active, intervalMs]);

  return instant;
}
