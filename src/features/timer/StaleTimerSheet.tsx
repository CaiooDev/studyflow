import { useState } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import type { ActiveTimer } from '../../domain/types.ts';
import {
  formatDuration,
  formatTimeOfDay,
  fromDateTimeInput,
  toDateInputValue,
  toTimeInputValue,
} from '../../domain/time.ts';
import { suggestedEnd, timerElapsed } from '../../domain/timer.ts';
import styles from './TimerPage.module.css';

interface StaleTimerSheetProps {
  timer: ActiveTimer;
  now: number;
  /** Continuar estudando: so fecha o aviso. */
  onKeepGoing: () => void;
  /** Encerrar a sessao no instante informado. */
  onFinishAt: (end: number) => void;
}

/**
 * Aviso de cronometro esquecido. Aparece quando o app volta com uma sessao
 * rodando ha mais de 4 h - quase sempre porque o app foi fechado sem finalizar.
 */
export function StaleTimerSheet({ timer, now, onKeepGoing, onFinishAt }: StaleTimerSheetProps) {
  const suggestion = suggestedEnd(timer, now);
  const [time, setTime] = useState(() => toTimeInputValue(suggestion));
  const [error, setError] = useState<string | null>(null);

  const startedAt = timer.currentStart ?? now;

  function handleFinish() {
    // O fim e lido no mesmo dia em que o trecho aberto comecou.
    const parsed = fromDateTimeInput(toDateInputValue(suggestion), time);

    if (parsed === null) {
      setError('Escreva um horario valido.');
      return;
    }
    if (parsed < startedAt) {
      setError(`Nao pode ser antes de ${formatTimeOfDay(startedAt)}.`);
      return;
    }
    if (parsed > now) {
      setError('Nao pode estar no futuro.');
      return;
    }

    onFinishAt(parsed);
  }

  return (
    <Sheet title="Ainda esta estudando?" onClose={onKeepGoing}>
      <p className={styles.sheetText}>
        O cronometro ficou ligado desde as {formatTimeOfDay(startedAt)} e ja marca{' '}
        {formatDuration(timerElapsed(timer, now))}. Se voce parou e esqueceu de finalizar, ajuste o
        horario abaixo.
      </p>

      <TextField
        label="Parei as"
        type="time"
        value={time}
        error={error}
        onChange={(event) => {
          setTime(event.target.value);
          setError(null);
        }}
      />

      <div className={styles.sheetActions}>
        <Button variant="ghost" onClick={onKeepGoing}>
          Ainda estou estudando
        </Button>
        <Button variant="primary" onClick={handleFinish}>
          Encerrar
        </Button>
      </div>
    </Sheet>
  );
}
