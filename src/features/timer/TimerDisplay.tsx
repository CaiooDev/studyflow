import type { CSSProperties } from 'react';
import { formatClock, formatDuration } from '../../domain/time.ts';
import { TimerDial } from './TimerDial.tsx';
import styles from './TimerDisplay.module.css';

export type TimerState = 'idle' | 'running' | 'paused' | 'done';

interface TimerDisplayProps {
  /** O numero do visor: tempo decorrido ou o que falta. */
  ms: number;
  state: TimerState;
  /** Linha embaixo do numero ("Em andamento - Cálculo"). */
  status: string;
  /** Cor da materia escolhida, para o ponto e o anel. */
  color?: string | null;
  /** Quanto do temporizador ja passou (0 a 1). Null no cronometro: sem anel. */
  ratio?: number | null;
  /** Visor da tela cheia: numeros maiores e sem cartao em volta. */
  large?: boolean;
}

/**
 * O visor do cronometro: os numeros e a linha de estado.
 *
 * O mesmo componente serve a aba e a tela cheia - e tambem o unico lugar onde
 * os cuidados do visor ficam escritos:
 *
 * - **nada aqui se seleciona nem recebe foco.** O numero e uma `<div>` de
 *   exibicao: antes, o ponteiro virava um cursor de texto em cima dele, o toque
 *   duplo marcava os digitos e no iPhone o toque longo abria "Copiar". Quem
 *   recebe toque e foco sao os botoes, que ficam fora daqui.
 * - **leitores de tela ouvem uma frase, nao o numero.** Os digitos mudam duas
 *   vezes por segundo; se fossem lidos, falariam sem parar. Entao os digitos
 *   sao `aria-hidden` e o bloco todo e um `role="timer"` com um rotulo em
 *   portugues ("25min restantes").
 */
export function TimerDisplay({
  ms,
  state,
  status,
  color,
  ratio = null,
  large = false,
}: TimerDisplayProps) {
  const label = ratio === null ? formatDuration(ms) : `${formatDuration(ms)} restantes`;
  const style = color ? ({ '--dot-color': color } as CSSProperties) : undefined;

  const classes = [styles.display, large ? styles.large : '', styles[state] ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} style={style} role="timer" aria-label={`${label}. ${status}`}>
      <div className={`${styles.stage} ${ratio === null ? '' : styles.stageDial}`}>
        {ratio === null ? null : <TimerDial ratio={ratio} color={color ?? null} />}
        <div className={styles.digits} aria-hidden="true">
          {formatClock(ms)}
        </div>
      </div>

      <p className={styles.status} aria-hidden="true">
        <span className={styles.dot} />
        {status}
      </p>
    </div>
  );
}
