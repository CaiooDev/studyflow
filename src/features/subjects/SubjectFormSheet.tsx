import { useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { CheckIcon } from '../../ui/icons.tsx';
import { MAX_NAME_LENGTH, validateName } from '../../domain/subjects.ts';
import { SUBJECT_COLORS } from '../../domain/types.ts';
import styles from './SubjectFormSheet.module.css';

interface SubjectFormSheetProps {
  /** Valores iniciais: vazio cria uma materia, preenchido edita. */
  initialName?: string;
  initialColor: string;
  submitLabel: string;
  title: string;
  onClose: () => void;
  onSubmit: (values: { name: string; color: string }) => void | Promise<void>;
}

/** Painel de criar / editar materia: nome e cor. */
export function SubjectFormSheet({
  initialName = '',
  initialColor,
  submitLabel,
  title,
  onClose,
  onSubmit,
}: SubjectFormSheetProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const problem = validateName(name);
    if (problem) {
      setError(problem);
      return;
    }

    void onSubmit({ name, color });
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <TextField
          label="Nome da matéria"
          placeholder="Cálculo I"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          enterKeyHint="done"
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError(null);
          }}
        />

        <fieldset className={styles.colors}>
          <legend className={styles.legend}>Cor</legend>
          <div className={styles.swatches}>
            {SUBJECT_COLORS.map((option) => (
              <label key={option} className={styles.swatch}>
                <input
                  type="radio"
                  name="subject-color"
                  value={option}
                  checked={color === option}
                  onChange={() => setColor(option)}
                />
                <span
                  className={styles.dot}
                  style={{ '--dot-color': option } as CSSProperties}
                  aria-hidden="true"
                >
                  <CheckIcon />
                </span>
                <span className="visually-hidden">Cor {option}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            {submitLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
