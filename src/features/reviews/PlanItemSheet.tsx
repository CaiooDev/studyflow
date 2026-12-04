import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { TimeField } from '../../ui/TimeField.tsx';
import { SubjectChips } from '../timer/SubjectChips.tsx';
import type { Subject } from '../../domain/types.ts';
import {
  DEFAULT_ESTIMATED_MINUTES,
  parseEstimatedMinutes,
  validateEstimatedMinutes,
} from '../../domain/reviews.ts';
import type { ClockCheck } from '../../domain/timeinput.ts';
import { formatDate, formatWeekdayLong, isSameDay } from '../../domain/time.ts';
import styles from './PlanItemSheet.module.css';

interface PlanItemSheetProps {
  /** Dia escolhido no calendario (meia-noite). */
  day: number;
  today: number;
  subjects: readonly Subject[];
  initialSubjectId: string | null;
  onClose: () => void;
  onCreate: (values: {
    subjectId: string;
    title: string;
    startTime: string | null;
    estimatedMinutes: number;
  }) => void;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Tarefa escrita a mao no plano de um dia - o de hoje, o da semana que vem ou
 * o de um dia que ja passou.
 *
 * O dia nao e escolhido aqui: ele vem da fita do calendario, que e onde a
 * pessoa ja estava olhando. A hora de comecar e opcional, porque "estudar
 * portugues no sabado" e um plano legitimo sem hora marcada.
 */
export function PlanItemSheet({
  day,
  today,
  subjects,
  initialSubjectId,
  onClose,
  onCreate,
}: PlanItemSheetProps) {
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [title, setTitle] = useState('');
  const [clock, setClock] = useState<ClockCheck>({ status: 'empty' });
  const [minutes, setMinutes] = useState(String(DEFAULT_ESTIMATED_MINUTES));

  const [subjectError, setSubjectError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [minutesError, setMinutesError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const clean = title.trim();
    const minutesProblem = validateEstimatedMinutes(minutes);

    setSubjectError(subjectId === null ? 'Escolha a matéria.' : null);
    setTitleError(clean === '' ? 'Escreva o que você vai estudar.' : null);
    setTimeError(clock.status === 'error' ? clock.message : null);
    setMinutesError(minutesProblem);

    if (subjectId === null || clean === '' || clock.status === 'error' || minutesProblem) return;

    onCreate({
      subjectId,
      title: clean,
      startTime: clock.status === 'ok' ? clock.value : null,
      estimatedMinutes: parseEstimatedMinutes(minutes) ?? DEFAULT_ESTIMATED_MINUTES,
    });
  }

  const label = isSameDay(day, today) ? 'hoje' : `${formatWeekdayLong(day)}, ${formatDate(day)}`;

  return (
    <Sheet title="Adicionar ao plano" onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <p className={styles.day}>{capitalize(label)}</p>

        <div>
          <SubjectChips
            subjects={subjects}
            selectedId={subjectId}
            onSelect={(next) => {
              setSubjectId(next);
              setSubjectError(null);
            }}
          />
          {subjectError ? <p className={styles.error}>{subjectError}</p> : null}
        </div>

        <TextField
          label="O que estudar"
          value={title}
          error={titleError}
          placeholder="Revisar derivadas"
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(null);
          }}
        />

        <TimeField
          label="Começa às (opcional)"
          error={timeError}
          hint="Deixe em branco para uma tarefa sem hora marcada."
          onChange={(next) => {
            setClock(next);
            // Hora impossivel avisa na hora; campo vazio, so ao adicionar.
            setTimeError(next.status === 'error' && next.kind === 'range' ? next.message : null);
          }}
        />

        <TextField
          label="Tempo previsto (minutos)"
          type="text"
          inputMode="numeric"
          value={minutes}
          error={minutesError}
          onChange={(event) => {
            setMinutes(event.target.value.replace(/\D/g, '').slice(0, 3));
            setMinutesError(null);
          }}
        />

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
