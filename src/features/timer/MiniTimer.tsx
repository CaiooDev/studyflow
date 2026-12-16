import type { CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useNow } from '../../app/useNow.ts';
import { useActiveTimer, useSubjectsWithProgress } from '../../db/hooks.ts';
import { pause, resume } from '../../db/timer.ts';
import { isCountdownFinished, timerDisplayMs } from '../../domain/timer.ts';
import { formatClock } from '../../domain/time.ts';
import { PauseIcon, PlayIcon } from '../../ui/icons.tsx';
import styles from './MiniTimer.module.css';

/**
 * Barrinha do cronometro, visivel em todas as abas enquanto houver sessao em
 * andamento. Na propria aba do cronometro ela nao aparece, para nao repetir.
 */
export function MiniTimer() {
  const timer = useActiveTimer();
  const subjects = useSubjectsWithProgress();
  const location = useLocation();

  const running = timer?.status === 'running';
  const now = useNow(running);

  if (!timer || location.pathname === '/cronometro') return null;

  const subject = subjects?.find((item) => item.subject.id === timer.subjectId)?.subject ?? null;
  const done = isCountdownFinished(timer, now);

  return (
    <div className={styles.bar}>
      <Link to="/cronometro" className={styles.link}>
        <span
          className={`${styles.dot} ${running ? styles.running : ''}`}
          style={subject ? ({ '--dot-color': subject.color } as CSSProperties) : undefined}
          aria-hidden="true"
        />
        {/* No temporizador a barrinha mostra o que falta, igual ao visor da
            aba: dois numeros diferentes para a mesma sessao confundiriam. */}
        <span className={styles.time}>{formatClock(timerDisplayMs(timer, now))}</span>
        <span className={styles.subject}>
          {done ? 'Tempo esgotado' : subject ? subject.name : running ? 'Em andamento' : 'Pausado'}
        </span>
      </Link>

      <button
        type="button"
        className={styles.action}
        aria-label={running ? 'Pausar cronômetro' : 'Retomar cronômetro'}
        onClick={() => void (running ? pause() : resume())}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
    </div>
  );
}
