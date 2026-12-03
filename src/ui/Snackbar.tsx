import { useEffect } from 'react';
import styles from './Snackbar.module.css';

interface SnackbarProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  /** Milissegundos ate sumir sozinho. */
  duration?: number;
}

/** Aviso curto no rodape, com uma acao opcional (ex.: "Desfazer"). */
export function Snackbar({
  message,
  actionLabel,
  onAction,
  onDismiss,
  duration = 6000,
}: SnackbarProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [duration, onDismiss, message]);

  return (
    <div className={styles.bar} role="status">
      <span className={styles.message}>{message}</span>
      {actionLabel && onAction ? (
        <button type="button" className={styles.action} onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
