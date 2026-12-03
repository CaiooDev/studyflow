import { useRegisterSW } from 'virtual:pwa-register/react';
import styles from './UpdatePrompt.module.css';

/**
 * Aviso de nova versao. O service worker novo fica esperando ate o usuario
 * tocar em "Atualizar" - assim o app nunca recarrega sozinho no meio do estudo.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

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
