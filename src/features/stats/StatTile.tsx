import styles from './StatTile.module.css';

interface StatTileProps {
  label: string;
  value: string;
  /** Linha pequena embaixo do numero (ex.: "3 sessoes"). */
  hint?: string;
}

/** Cartao pequeno com um numero de destaque. */
export function StatTile({ label, value, hint }: StatTileProps) {
  return (
    <div className={styles.tile}>
      <span className={styles.label}>{label}</span>
      <strong className={styles.value}>{value}</strong>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}
