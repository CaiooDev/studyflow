import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { SubjectChips } from './SubjectChips.tsx';
import type { Subject } from '../../domain/types.ts';
import {
  DAY_MS,
  formatDuration,
  fromDateTimeInput,
  toDateInputValue,
  toTimeInputValue,
} from '../../domain/time.ts';
import { validateManualSession } from '../../domain/timer.ts';
import type { QuestionsCheck } from '../../domain/stats/questions.ts';
import { QuestionsBlock } from './QuestionsBlock.tsx';
import { useQuestions } from './useQuestions.ts';
import styles from './TimerPage.module.css';

interface ManualSessionSheetProps {
  subjects: readonly Subject[];
  /** Materia ja escolhida na tela, se houver. */
  initialSubjectId: string | null;
  onClose: () => void;
  onSubmit: (values: {
    subjectId: string | null;
    start: number;
    end: number;
    questions: { check: QuestionsCheck; requireCorrect: boolean };
  }) => void;
}

/** Painel de registrar uma sessao que aconteceu fora do cronometro. */
export function ManualSessionSheet({
  subjects,
  initialSubjectId,
  onClose,
  onSubmit,
}: ManualSessionSheetProps) {
  // Congela o instante da abertura: o painel e montado de novo a cada vez.
  const [now] = useState(() => Date.now());

  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [date, setDate] = useState(() => toDateInputValue(now));
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState(() => toTimeInputValue(now));
  const [error, setError] = useState<string | null>(null);
  const questions = useQuestions();

  const start = fromDateTimeInput(date, startTime);
  const rawEnd = fromDateTimeInput(date, endTime);
  /* Fim igual ou anterior ao inicio significa que a sessao virou o dia. */
  const end = start !== null && rawEnd !== null && rawEnd <= start ? rawEnd + DAY_MS : rawEnd;

  const crossesMidnight = end !== null && rawEnd !== null && end !== rawEnd;
  const duration = start !== null && end !== null ? end - start : null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (start === null || end === null) {
      setError('Preencha a data, o início e o fim.');
      return;
    }

    const problem = validateManualSession({ start, end, now: Date.now() });
    if (problem) {
      setError(problem);
      return;
    }

    // As questoes sao parte do mesmo registro: erro ali tambem barra o salvar.
    if (questions.check.status === 'error') {
      questions.reveal();
      return;
    }

    onSubmit({
      subjectId,
      start,
      end,
      questions: { check: questions.check, requireCorrect: questions.requireCorrect },
    });
  }

  return (
    <Sheet title="Registrar sessão" onClose={onClose}>
      <form className={styles.manualForm} onSubmit={handleSubmit}>
        <SubjectChips subjects={subjects} selectedId={subjectId} onSelect={setSubjectId} />

        <TextField
          label="Dia"
          type="date"
          value={date}
          max={toDateInputValue(now)}
          onChange={(event) => {
            setDate(event.target.value);
            setError(null);
          }}
        />

        <div className={styles.manualRow}>
          <TextField
            label="Começou"
            type="time"
            value={startTime}
            onChange={(event) => {
              setStartTime(event.target.value);
              setError(null);
            }}
          />
          <TextField
            label="Terminou"
            type="time"
            value={endTime}
            onChange={(event) => {
              setEndTime(event.target.value);
              setError(null);
            }}
          />
        </div>

        {error ? <p className={styles.sheetError}>{error}</p> : null}

        {duration !== null && duration > 0 && !error ? (
          <p className={styles.sheetText}>
            {formatDuration(duration)} de estudo
            {crossesMidnight ? ', terminando no dia seguinte' : ''}.
          </p>
        ) : null}

        <QuestionsBlock questions={questions} />

        <div className={styles.sheetActions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            Registrar
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
