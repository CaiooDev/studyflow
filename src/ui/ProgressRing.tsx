import type { CSSProperties } from 'react';
import styles from './ProgressRing.module.css';

interface ProgressRingProps {
  /** 0 a 1. */
  ratio: number;
  /** Diametro em pixels. */
  size?: number;
  color?: string;
  /** Mostra a porcentagem no meio do anel. */
  showLabel?: boolean;
  /** Texto para leitores de tela (ex.: "3 de 10 aulas"). */
  label?: string;
  /**
   * Da uma "batidinha" no anel. Serve de comemoracao quando o progresso fecha:
   * no iPhone nao existe vibracao, entao o retorno tem que ser visual.
   */
  celebrate?: boolean;
}

/** Anel de progresso em SVG proprio, sem biblioteca de graficos. */
export function ProgressRing({
  ratio,
  size = 44,
  color,
  showLabel = false,
  label,
  celebrate = false,
}: ProgressRingProps) {
  const safe = Math.min(1, Math.max(0, ratio));
  const stroke = Math.max(3, Math.round(size / 11));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const style = color ? ({ '--ring-color': color } as CSSProperties) : undefined;

  return (
    <div className={styles.wrap} style={style}>
      <svg
        className={`${styles.ring} ${celebrate ? styles.celebrate : ''}`}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={label ?? `${Math.round(safe * 100)}% concluído`}
      >
        <circle
          className={styles.track}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        <circle
          className={styles.value}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - safe)}
        />
      </svg>
      {showLabel ? <span className={styles.label}>{Math.round(safe * 100)}%</span> : null}
    </div>
  );
}
