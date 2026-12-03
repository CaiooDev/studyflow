import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import {
  buildLessonTitles,
  MAX_BULK_LESSONS,
  MAX_NAME_LENGTH,
  validateName,
} from '../../domain/subjects.ts';
import styles from './AddLessonsSheet.module.css';

interface AddLessonsSheetProps {
  /** De qual numero a numeracao automatica continua. */
  startAt: number;
  onClose: () => void;
  onSubmit: (titles: string[]) => void | Promise<void>;
}

type Mode = 'many' | 'one';

/** Painel de adicionar aulas: varias numeradas de uma vez, ou uma com nome proprio. */
export function AddLessonsSheet({ startAt, onClose, onSubmit }: AddLessonsSheetProps) {
  const [mode, setMode] = useState<Mode>('many');
  const [count, setCount] = useState('10');
  const [prefix, setPrefix] = useState('Aula');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parsedCount = Number.parseInt(count, 10);
  const validCount = Number.isFinite(parsedCount) && parsedCount > 0;
  const preview = validCount ? buildLessonTitles(parsedCount, prefix, startAt) : [];
  const first = preview[0];
  const last = preview[preview.length - 1];

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (mode === 'one') {
      const problem = validateName(title);
      if (problem) {
        setError(problem);
        return;
      }
      void onSubmit([title]);
      return;
    }

    if (!validCount) {
      setError('Escreva quantas aulas, a partir de 1.');
      return;
    }
    if (parsedCount > MAX_BULK_LESSONS) {
      setError(`No maximo ${MAX_BULK_LESSONS} aulas de uma vez.`);
      return;
    }

    void onSubmit(buildLessonTitles(parsedCount, prefix, startAt));
  }

  return (
    <Sheet title="Adicionar aulas" onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.modes} role="group" aria-label="Como adicionar">
          <button
            type="button"
            className={`${styles.mode} ${mode === 'many' ? styles.modeActive : ''}`}
            aria-pressed={mode === 'many'}
            onClick={() => {
              setMode('many');
              setError(null);
            }}
          >
            Varias numeradas
          </button>
          <button
            type="button"
            className={`${styles.mode} ${mode === 'one' ? styles.modeActive : ''}`}
            aria-pressed={mode === 'one'}
            onClick={() => {
              setMode('one');
              setError(null);
            }}
          >
            Uma com nome
          </button>
        </div>

        {mode === 'many' ? (
          <>
            <div className={styles.row}>
              <div className={styles.count}>
                <TextField
                  label="Quantas"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_BULK_LESSONS}
                  value={count}
                  onChange={(event) => {
                    setCount(event.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>
              <div className={styles.grow}>
                <TextField
                  label="Nome"
                  value={prefix}
                  maxLength={30}
                  autoComplete="off"
                  onChange={(event) => setPrefix(event.target.value)}
                />
              </div>
            </div>

            {error ? <p className={styles.preview}>{error}</p> : null}

            {preview.length > 0 ? (
              <p className={styles.preview}>
                Vai criar{' '}
                <span className={styles.previewTitles}>
                  {preview.length === 1 ? first : `${first} ate ${last}`}
                </span>
                .
              </p>
            ) : null}
          </>
        ) : (
          <TextField
            label="Nome da aula"
            placeholder="Introducao"
            value={title}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            enterKeyHint="done"
            error={error}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError(null);
            }}
          />
        )}

        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            Adicionar
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
