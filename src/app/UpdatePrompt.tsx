import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { checkForUpdate, shouldCheckForUpdate, UPDATE_INTERVAL_MS } from './updates.ts';
import styles from './UpdatePrompt.module.css';

/**
 * Aviso de nova versao. O service worker novo fica esperando ate o usuario
 * tocar em "Atualizar" - assim o app nunca recarrega sozinho no meio do estudo.
 *
 * A procura por versao nova e feita na mao (ver `updates.ts`): ao voltar ao app
 * e de hora em hora. Sem isso, no iPhone o aviso so apareceria quando o app
 * fosse aberto do zero, o que quase nunca acontece.
 */
export function UpdatePrompt() {
  /** O service worker registrado, assim que ele existir. */
  const target = useRef<{ swUrl: string; registration: ServiceWorkerRegistration } | null>(null);
  const lastCheckedAt = useRef(0);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;

      target.current = { swUrl, registration };
      // O registro que acabou de acontecer ja foi uma verificacao.
      lastCheckedAt.current = Date.now();
    },
  });

  useEffect(() => {
    function check() {
      const current = target.current;
      if (!current) return;

      const now = Date.now();
      const input = {
        lastCheckedAt: lastCheckedAt.current,
        now,
        online: navigator.onLine,
        installing: current.registration.installing !== null,
      };

      if (!shouldCheckForUpdate(input)) return;

      lastCheckedAt.current = now;
      void checkForUpdate(current.swUrl, current.registration);
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') check();
    }

    document.addEventListener('visibilitychange', handleVisibility);
    // `focus` cobre o computador, onde trocar de janela nao esconde a pagina.
    window.addEventListener('focus', handleVisibility);
    const timer = setInterval(check, UPDATE_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
      clearInterval(timer);
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <div className={styles.banner} role="status">
      <p className={styles.text}>Nova versão disponível.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.dismiss} onClick={() => setNeedRefresh(false)}>
          Agora não
        </button>
        <button
          type="button"
          className={styles.update}
          onClick={() => void updateServiceWorker(true)}
        >
          Atualizar
        </button>
      </div>
    </div>
  );
}
