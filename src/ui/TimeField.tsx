import { useId, useState } from 'react';
import { MinusIcon, PlusIcon } from './icons.tsx';
import type { ClockCheck } from '../domain/timeinput.ts';
import {
  checkClock,
  MAX_HOUR,
  MAX_MINUTE,
  MINUTE_STEP,
  padClockPart,
  parseClockPart,
  stepClockPart,
} from '../domain/timeinput.ts';
import styles from './TimeField.module.css';

interface TimeFieldProps {
  label: string;
  /**
   * Horario de partida, "HH:mm". So serve para o primeiro desenho: depois dele
   * quem manda e o que foi digitado - por isso `default`, e nao `value`.
   */
  defaultValue?: string | null;
  /**
   * Chamado a cada mudanca com o que os dois campos dizem juntos: horario
   * pronto, "sem horario" ou erro. Quem usa o campo decide se vazio serve.
   */
  onChange: (check: ClockCheck) => void;
  error?: string | null;
  hint?: string;
}

/**
 * Horario digitado: dois campos numericos, `[ HH ] : [ MM ]`, com um botao de
 * menos e um de mais em cada um.
 *
 * Nao e `<input type="time">` de proposito: no celular ele abre um mostrador em
 * forma de relogio, e girar um disco para dizer "09:05" da mais trabalho do que
 * digitar quatro numeros. `inputMode="numeric"` faz o teclado do aparelho abrir
 * so com numeros.
 *
 * Os dois campos guardam texto, nao numero, porque enquanto a pessoa digita o
 * valor passa por estados que nao sao horario nenhum ("1", "", "0"). O zero a
 * esquerda e aplicado ao sair do campo, para nao atropelar quem digita.
 */
export function TimeField({
  label,
  defaultValue = null,
  onChange,
  error,
  hint,
}: TimeFieldProps) {
  const id = useId();

  const [parts] = useState(() => splitValue(defaultValue));
  const [hourText, setHourText] = useState(parts.hour);
  const [minuteText, setMinuteText] = useState(parts.minute);

  function report(nextHour: string, nextMinute: string) {
    onChange(checkClock(nextHour, nextMinute));
  }

  function typeHour(text: string) {
    const clean = onlyDigits(text);
    setHourText(clean);
    report(clean, minuteText);
  }

  function typeMinute(text: string) {
    const clean = onlyDigits(text);
    setMinuteText(clean);
    report(hourText, clean);
  }

  /** Botoes de mais e de menos. Campo vazio comeca do zero. */
  function step(field: 'hour' | 'minute', delta: number) {
    const max = field === 'hour' ? MAX_HOUR : MAX_MINUTE;
    const text = field === 'hour' ? hourText : minuteText;
    const current = parseClockPart(text, max) ?? 0;
    const next = padClockPart(
      stepClockPart(current, delta, max, field === 'minute' ? MINUTE_STEP : 1),
    );

    if (field === 'hour') {
      setHourText(next);
      report(next, minuteText === '' ? '00' : minuteText);
      if (minuteText === '') setMinuteText('00');
    } else {
      setMinuteText(next);
      report(hourText === '' ? '00' : hourText, next);
      if (hourText === '') setHourText('00');
    }
  }

  /** Zero a esquerda ao sair do campo: "9" fica "09". */
  function pad(field: 'hour' | 'minute') {
    const max = field === 'hour' ? MAX_HOUR : MAX_MINUTE;
    const text = field === 'hour' ? hourText : minuteText;
    const parsed = parseClockPart(text, max);
    if (parsed === null) return;

    if (field === 'hour') setHourText(padClockPart(parsed));
    else setMinuteText(padClockPart(parsed));
  }

  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className={styles.field}>
      <span className={styles.label} id={`${id}-label`}>
        {label}
      </span>

      <div
        className={`${styles.row} ${error ? styles.invalid : ''}`}
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy}
      >
        <Part
          id={`${id}-hour`}
          label="Hora"
          value={hourText}
          invalid={error !== null && error !== undefined}
          onType={typeHour}
          onBlur={() => pad('hour')}
          onStep={(delta) => step('hour', delta)}
        />

        <span className={styles.colon} aria-hidden="true">
          :
        </span>

        <Part
          id={`${id}-minute`}
          label="Minutos"
          value={minuteText}
          invalid={error !== null && error !== undefined}
          onType={typeMinute}
          onBlur={() => pad('minute')}
          onStep={(delta) => step('minute', delta)}
        />
      </div>

      {error ? (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface PartProps {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  onType: (text: string) => void;
  onBlur: () => void;
  onStep: (delta: number) => void;
}

/**
 * Uma das duas casas: o campo e os dois botoes.
 *
 * O campo vazio mostra "--", e nao "00": com zeros, um horario em branco
 * parecia meia-noite escolhida de proposito.
 */
function Part({ id, label, value, invalid, onType, onBlur, onStep }: PartProps) {
  return (
    <div className={styles.part}>
      <button
        type="button"
        className={styles.step}
        aria-label={`Diminuir ${label.toLowerCase()}`}
        onClick={() => onStep(-1)}
      >
        <MinusIcon />
      </button>

      <input
        id={id}
        className={styles.input}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={2}
        placeholder="--"
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        value={value}
        onChange={(event) => onType(event.target.value)}
        onBlur={onBlur}
        onFocus={(event) => event.target.select()}
      />

      <button
        type="button"
        className={styles.step}
        aria-label={`Aumentar ${label.toLowerCase()}`}
        onClick={() => onStep(1)}
      >
        <PlusIcon />
      </button>
    </div>
  );
}

function onlyDigits(text: string): string {
  return text.replace(/\D/g, '').slice(0, 2);
}

/**
 * Horario de partida, separado nas duas casas. Serve so para o primeiro
 * desenho: depois disso quem manda e o que foi digitado.
 */
function splitValue(value: string | null): { hour: string; minute: string } {
  if (value === null) return { hour: '', minute: '' };

  const [hour = '', minute = ''] = value.split(':');

  return { hour, minute };
}
