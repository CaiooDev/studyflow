import { useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { SubjectChips } from '../../ui/SubjectChips.tsx';
import { CheckIcon } from '../../ui/icons.tsx';
import { MAX_NAME_LENGTH } from '../../domain/subjects.ts';
import { SUBJECT_COLORS } from '../../domain/types.ts';
import type { Deck, Subject } from '../../domain/types.ts';
import { DECK_EMOJIS, DECK_LANGUAGES, validateDeckName } from '../../domain/decks.ts';
import { parseNewPerDay, validateNewPerDay } from '../../domain/cards/settings.ts';
import styles from './DeckFormSheet.module.css';

export interface DeckFormValues {
  name: string;
  color: string;
  icon: string;
  subjectId: string | null;
  newPerDay: number;
  language: string | null;
}

interface DeckFormSheetProps {
  title: string;
  submitLabel: string;
  /** Todos os baralhos: e com eles que o nome repetido e recusado. */
  decks: readonly Deck[];
  subjects: readonly Subject[];
  initial?: Partial<DeckFormValues>;
  /** O baralho que esta sendo renomeado - ele nao briga com o proprio nome. */
  editingId?: string;
  onClose: () => void;
  onSubmit: (values: DeckFormValues) => void | Promise<void>;
}

/** Painel de criar / editar baralho. */
export function DeckFormSheet({
  title,
  submitLabel,
  decks,
  subjects,
  initial,
  editingId,
  onClose,
  onSubmit,
}: DeckFormSheetProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? (SUBJECT_COLORS[0] as string));
  const [icon, setIcon] = useState(initial?.icon ?? '');
  const [subjectId, setSubjectId] = useState<string | null>(initial?.subjectId ?? null);
  const [perDay, setPerDay] = useState(String(initial?.newPerDay ?? 20));
  const [language, setLanguage] = useState<string | null>(initial?.language ?? null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [perDayError, setPerDayError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const nameProblem = validateDeckName(name, decks, editingId);
    const perDayProblem = validateNewPerDay(perDay);

    setNameError(nameProblem);
    setPerDayError(perDayProblem);
    if (nameProblem !== null || perDayProblem !== null) return;

    void onSubmit({
      name,
      color,
      icon,
      subjectId,
      newPerDay: parseNewPerDay(perDay) ?? 20,
      language,
    });
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <TextField
          label="Nome do baralho"
          placeholder="Inglês"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          enterKeyHint="done"
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            if (nameError) setNameError(null);
          }}
        />

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Cor</legend>
          <div className={styles.swatches}>
            {SUBJECT_COLORS.map((option) => (
              <label key={option} className={styles.swatch}>
                <input
                  type="radio"
                  name="deck-color"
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

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Emoji (opcional)</legend>
          <div className={styles.emojis}>
            <button
              type="button"
              className={`${styles.emoji} ${icon === '' ? styles.emojiActive : ''}`}
              aria-pressed={icon === ''}
              onClick={() => setIcon('')}
            >
              Nenhum
            </button>
            {DECK_EMOJIS.map((option) => (
              <button
                key={option}
                type="button"
                className={`${styles.emoji} ${icon === option ? styles.emojiActive : ''}`}
                aria-pressed={icon === option}
                aria-label={`Emoji ${option}`}
                onClick={() => setIcon(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </fieldset>

        <TextField
          label="Cartões novos por dia"
          value={perDay}
          inputMode="numeric"
          autoComplete="off"
          hint="Vale só para este baralho. Em “Revisar tudo” os limites se somam."
          error={perDayError}
          onChange={(event) => {
            setPerDay(event.target.value);
            if (perDayError) setPerDayError(null);
          }}
        />

        <SubjectChips
          subjects={subjects}
          selectedId={subjectId}
          onSelect={setSubjectId}
          label="Matéria (opcional)"
        />

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Ouvir em voz alta</legend>
          <p className={styles.hint}>
            Escolha um idioma para o app ler o cartão com a voz do aparelho.
          </p>
          <div className={styles.emojis}>
            <button
              type="button"
              className={`${styles.emoji} ${language === null ? styles.emojiActive : ''}`}
              aria-pressed={language === null}
              onClick={() => setLanguage(null)}
            >
              Sem voz
            </button>
            {DECK_LANGUAGES.map((option) => (
              <button
                key={option.code}
                type="button"
                className={`${styles.emoji} ${language === option.code ? styles.emojiActive : ''}`}
                aria-pressed={language === option.code}
                onClick={() => setLanguage(option.code)}
              >
                {option.label}
              </button>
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
