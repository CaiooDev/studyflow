import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { MAX_NAME_LENGTH, validateName } from '../../domain/subjects.ts';
import styles from './SubjectFormSheet.module.css';

interface RenameLessonSheetProps {
  initialTitle: string;
  onClose: () => void;
  onSubmit: (title: string) => void | Promise<void>;
}

/** Painel de renomear uma aula. */
export function RenameLessonSheet({ initialTitle, onClose, onSubmit }: RenameLessonSheetProps) {
  const [title, setTitle] = useState(initialTitle);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const problem = validateName(title);
    if (problem) {
      setError(problem);
      return;
    }

    void onSubmit(title);
  }

  return (
    <Sheet title="Renomear aula" onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <TextField
          label="Nome da aula"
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
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            Salvar
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
