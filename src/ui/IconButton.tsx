import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styles from './IconButton.module.css';

interface IconButtonProps {
  /** Texto para leitores de tela: o botao so mostra o icone. */
  label: string;
  icon: ReactNode;
  /** Quando informado, o botao vira um link de navegacao. */
  to?: string;
  onClick?: () => void;
}

/** Botao redondo so com icone, com alvo de toque de 44px. */
export function IconButton({ label, icon, to, onClick }: IconButtonProps) {
  if (to) {
    return (
      <Link to={to} className={styles.button} aria-label={label} title={label}>
        {icon}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={styles.button}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}
