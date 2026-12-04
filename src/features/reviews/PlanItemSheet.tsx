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
  planItemTitle,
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
  /**
   * Materia ja escolhida, quando a tela souber de uma. Comecar sem nenhuma e
   * de proposito na aba Hoje: o titulo da tarefa sai da materia escolhida, e
   * uma escolha errada por esquecimento batizaria a tarefa errado.
   */
  initialSubjectId: string | null;
  onClose: () => void;
  onCreate: (values: {
    subjectId: string | null;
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
 * pessoa ja estava olhando. So o tempo previsto e obrigatorio: "estudar
 * portugues no sabado" e um plano legitimo sem hora marcada, e quem escolheu a
 * materia ja disse o suficiente sem escrever nada no titulo.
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

  const [timeError, setTimeError] = useState<string | null>(null);
  const [minutesError, setMinutesError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const minutesProblem = validateEstimatedMinutes(minutes);

    setTimeError(clock.status === 'error' ? clock.message : null);
    setMinutesError(minutesProblem);

    if (clock.status === 'error' || minutesProblem) return;

    const subject = subjects.find((item) => item.id === subjectId);

    onCreate({
      subjectId,
      title: planItemTitle(title, subject?.name ?? null),
      startTime: clock.status === 'ok' ? clock.value : null,
      estimatedMinutes: parseEstimatedMinutes(minutes) ?? DEFAULT_ESTIMATED_MINUTES,
    });
  }

  /** O nome que a tarefa vai ter se ninguem escrever nada. */
  const placeholderTitle = planItemTitle(
    '',
    subjects.find((item) => item.id === subjectId)?.name ?? null,
  );

  const label = isSameDay(day, today) ? 'hoje' : `${formatWeekdayLong(day)}, ${formatDate(day)}`;

  return (
    <Sheet title="Adicionar ao plano" onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <p className={styles.day}>{capitalize(label)}</p>

        <SubjectChips subjects={subjects} selectedId={subjectId} onSelect={setSubjectId} />

        <TextField
          label="O que estudar (opcional)"
          value={title}
          placeholder={placeholderTitle}
          hint="Em branco, a tarefa fica com este nome."
          onChange={(event) => setTitle(event.target.value)}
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
