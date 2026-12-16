import { useId } from 'react';
import { MinusIcon, PlusIcon } from '../../ui/icons.tsx';
import {
  DURATION_PRESETS_MS,
  durationParts,
  formatPresetLabel,
  partsToMs,
  setPart,
  stepPart,
  UNIT_MAX,
} from '../../domain/countdown.ts';
import type { DurationUnit } from '../../domain/countdown.ts';
import styles from './DurationPicker.module.css';

interface DurationPickerProps {
  /** Duracao escolhida, em milissegundos. */
  valueMs: number;
  onChange: (ms: number) => void;
  /** Mensagem quando a duracao nao serve para comecar. */
  error?: string | null;
}

const UNITS: { unit: DurationUnit; label: string; short: string }[] = [
  { unit: 'hours', label: 'Horas', short: 'h' },
  { unit: 'minutes', label: 'Minutos', short: 'min' },
  { unit: 'seconds', label: 'Segundos', short: 's' },
];

/**
 * Escolha da duracao do temporizador: os atalhos em cima e o ajuste fino
 * embaixo, um campo para horas, um para minutos e um para segundos.
 *
 * Os campos sao `<input inputMode="numeric">`, como no `ui/TimeField`, e nao
 * `<input type="time">`: no celular aquele abre um mostrador de relogio, que
 * nao tem nada a ver com "quanto tempo", so com "que horas". Os botoes de menos
 * e de mais ficam **em cima e embaixo** de cada numero, e nao dos lados: tres
 * campos com seis botoes de 44 px lado a lado nao cabem na largura de um
 * celular. As regras (passos, limites, ida e volta entre os tres campos) sao
 * puras e vivem em `domain/countdown.ts`.
 */
export function DurationPicker({ valueMs, onChange, error = null }: DurationPickerProps) {
  const id = useId();
  const parts = durationParts(valueMs);

  return (
    <section className={styles.picker} aria-labelledby={`${id}-label`}>
      <span className={styles.label} id={`${id}-label`}>
        Duração
      </span>

      <div className={styles.presets} role="group" aria-label="Durações rápidas">
        {DURATION_PRESETS_MS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`${styles.preset} ${preset === valueMs ? styles.presetActive : ''}`}
            aria-pressed={preset === valueMs}
            onClick={() => onChange(preset)}
          >
            {formatPresetLabel(preset)}
          </button>
        ))}
      </div>

      <div className={`${styles.row} ${error ? styles.invalid : ''}`}>
        {UNITS.map(({ unit, label, short }) => (
          <div key={unit} className={styles.part}>
            <button
              type="button"
              className={styles.step}
              aria-label={`Aumentar ${label.toLowerCase()}`}
              onClick={() => onChange(partsToMs(stepPart(parts, unit, 1)))}
            >
              <PlusIcon />
            </button>

            <input
              id={`${id}-${unit}`}
              className={styles.number}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              aria-label={label}
              aria-invalid={error ? true : undefined}
              value={String(parts[unit]).padStart(2, '0')}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, '').slice(0, 2);
                const typed = digits === '' ? 0 : Number(digits);

                onChange(partsToMs(setPart(parts, unit, Math.min(typed, UNIT_MAX[unit]))));
              }}
              onFocus={(event) => event.target.select()}
            />

            <span className={styles.unit} aria-hidden="true">
              {short}
            </span>

            <button
              type="button"
              className={styles.step}
              aria-label={`Diminuir ${label.toLowerCase()}`}
              onClick={() => onChange(partsToMs(stepPart(parts, unit, -1)))}
            >
              <MinusIcon />
            </button>
          </div>
        ))}
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
    </section>
  );
}
