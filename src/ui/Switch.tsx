import { useId } from 'react';
import styles from './Switch.module.css';

interface SwitchProps {
  label: string;
  /** Linha de apoio embaixo do rotulo. */
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * Chave de liga/desliga. E um <button role="switch"> em vez de uma caixa de
 * marcar porque o efeito e imediato: nao existe "confirmar" depois.
 *
 * A linha toda tem 44 px de altura, entao o alvo de toque fica dentro do
 * minimo mesmo com a chave sendo pequena na tela.
 */
export function Switch({ label, description, checked, onChange }: SwitchProps) {
  const id = useId();

  return (
    <div className={styles.row}>
      <span className={styles.text}>
        <span className={styles.label} id={id}>
          {label}
        </span>
        {description ? <span className={styles.description}>{description}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        className={styles.button}
        onClick={() => onChange(!checked)}
      >
        <span className={`${styles.track} ${checked ? styles.trackOn : ''}`} aria-hidden="true">
          <span className={styles.thumb} />
        </span>
      </button>
    </div>
  );
}
