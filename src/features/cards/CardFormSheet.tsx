import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextArea } from '../../ui/TextArea.tsx';
import { SubjectChips } from '../../ui/SubjectChips.tsx';
import { checkCard, MAX_CARD_LENGTH } from '../../domain/cards/text.ts';
import type { CardField } from '../../domain/cards/text.ts';
import type { Subject } from '../../domain/types.ts';
import styles from './CardFormSheet.module.css';

export interface CardFormValues {
  subjectId: string | null;
  front: string;
  back: string;
}

interface CardFormSheetProps {
  title: string;
  submitLabel: string;
  subjects: readonly Subject[];
  initial?: Partial<CardFormValues>;
  onClose: () => void;
  onSubmit: (values: CardFormValues) => void | Promise<void>;
}

/** Painel de criar / editar cartao: frente, verso e materia. */
export function CardFormSheet({
  title,
  submitLabel,
  subjects,
  initial,
  onClose,
  onSubmit,
}: CardFormSheetProps) {
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [subjectId, setSubjectId] = useState<string | null>(initial?.subjectId ?? null);
  /** Vira true quando a pessoa tenta salvar algo incompleto. */
  const [revealed, setRevealed] = useState(false);

  const check = checkCard({ front, back });

  /*
   * Campo vazio so reclama depois de uma tentativa de salvar: cobrar o verso
   * de quem ainda esta escrevendo a frente seria grosseiro.
   */
  function errorFor(field: CardField): string | null {
    if (!revealed || check.status !== 'error' || check.field !== field) return null;

    return check.message;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (check.status !== 'ok') {
      setRevealed(true);
      return;
    }

    void onSubmit({ subjectId, front: check.front, back: check.back });
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <TextArea
          label="Frente"
          placeholder="O que é um ponteiro?"
          value={front}
          rows={3}
          maxLength={MAX_CARD_LENGTH}
          autoComplete="off"
          error={errorFor('front')}
          onChange={(event) => setFront(event.target.value)}
        />

        <TextArea
          label="Verso"
          placeholder="Uma variável que guarda um endereço de memória"
          value={back}
          rows={4}
          maxLength={MAX_CARD_LENGTH}
          autoComplete="off"
          hint="Trecho entre crases vira código: `malloc`."
          error={errorFor('back')}
          onChange={(event) => setBack(event.target.value)}
        />

        <SubjectChips subjects={subjects} selectedId={subjectId} onSelect={setSubjectId} />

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
