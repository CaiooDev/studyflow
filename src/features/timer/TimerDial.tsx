import type { CSSProperties } from 'react';
import styles from './TimerDial.module.css';

interface TimerDialProps {
  /** Quanto do tempo ja passou, de 0 a 1. */
  ratio: number;
  color?: string | null;
}

/**
 * Anel do temporizador, em SVG proprio (sem biblioteca de graficos).
 *
 * O `pathLength="100"` reescala o contorno do circulo para 100 unidades, entao
 * o traco pode ser medido direto em porcentagem - sem a conta de 2*pi*r e sem
 * depender do raio escolhido. O desenho usa `viewBox` e largura de 100%, por
 * isso ele cresce junto com o visor na tela cheia; o `ui/ProgressRing` nao
 * serviria aqui, porque o tamanho dele e fixo em pixels.
 */
export function TimerDial({ ratio, color }: TimerDialProps) {
  const safe = Math.min(1, Math.max(0, ratio));
  const style = color ? ({ '--dial-color': color } as CSSProperties) : undefined;

  return (
    <svg
      className={styles.dial}
      viewBox="0 0 100 100"
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <circle className={styles.track} cx="50" cy="50" r="46" fill="none" strokeWidth="3" />
      <circle
        className={styles.value}
        cx="50"
        cy="50"
        r="46"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset={100 - safe * 100}
      />
    </svg>
  );
}
