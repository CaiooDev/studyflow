import { useMemo, useState } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { DEFAULT_RETENTION, planReviews, RETENTION_OPTIONS } from '../../domain/fsrs/index.ts';
import {
  DEFAULT_ESTIMATED_MINUTES,
  formatRetention,
  MAX_ESTIMATED_MINUTES,
  MIN_ESTIMATED_MINUTES,
  parseEstimatedMinutes,
  validateEstimatedMinutes,
} from '../../domain/reviews.ts';
import { formatDate, formatRelativeDay, formatWeekdayShort } from '../../domain/time.ts';
import { SCHEDULE_AHEAD } from '../../db/reviews.ts';
import styles from './ScheduleReviewSheet.module.css';

interface ScheduleReviewSheetProps {
  /** O que vai ser revisado: "Aula 03", ou o nome da materia. */
  title: string;
  subjectName: string;
  onClose: () => void;
  onConfirm: (values: { targetRetention: number; estimatedMinutes: number }) => void;
}

const RETENTION_LABELS = RETENTION_OPTIONS.map((retention) => ({
  value: String(retention),
  label: formatRetention(retention),
}));

/**
 * Painel de agendar as revisoes espacadas de um assunto.
 *
 * A previa das datas e recalculada a cada toque na retencao: quem escolhe 95%
 * ve as revisoes chegarem perto, quem escolhe 80% ve elas se afastarem. As
 * contas vem de `domain/fsrs` e nada e gravado antes do "Confirmar".
 */
export function ScheduleReviewSheet({
  title,
  subjectName,
  onClose,
  onConfirm,
}: ScheduleReviewSheetProps) {
  // Congela o instante da abertura: as datas da previa sao as que serao salvas.
  const [from] = useState(() => Date.now());

  const [retention, setRetention] = useState(String(DEFAULT_RETENTION));
  const [minutes, setMinutes] = useState(String(DEFAULT_ESTIMATED_MINUTES));
  const [error, setError] = useState<string | null>(null);

  const targetRetention = Number(retention);

  const plan = useMemo(
    () => planReviews({ from, count: SCHEDULE_AHEAD, targetRetention }),
    [from, targetRetention],
  );

  function handleConfirm() {
    const problem = validateEstimatedMinutes(minutes);
    if (problem) {
      setError(problem);
      return;
    }

    const estimatedMinutes = parseEstimatedMinutes(minutes) ?? DEFAULT_ESTIMATED_MINUTES;
    onConfirm({ targetRetention, estimatedMinutes });
  }

  return (
    <Sheet title="Agendar Revisão Espaçada (FSRS)" onClose={onClose}>
      <div className={styles.form}>
        <p className={styles.question}>Deseja agendar revisões espaçadas para este assunto?</p>
        <p className={styles.subject}>
          {subjectName} - {title}
        </p>

        <div className={styles.field}>
          <span className={styles.label}>Retenção alvo</span>
          <Segmented
            label="Retenção alvo"
            block
            options={RETENTION_LABELS}
            value={retention}
            onChange={setRetention}
          />
          <span className={styles.hint}>
            {targetRetention === DEFAULT_RETENTION
              ? 'Recomendado: 90% lembra bem sem revisar demais.'
              : targetRetention > DEFAULT_RETENTION
                ? 'Esquece menos, mas revisa com mais frequência.'
                : 'Revisa menos vezes, aceitando esquecer mais.'}
          </span>
        </div>

        <TextField
          label="Tempo estimado por revisão (minutos)"
          type="number"
          inputMode="numeric"
          min={MIN_ESTIMATED_MINUTES}
          max={MAX_ESTIMATED_MINUTES}
          step={1}
          value={minutes}
          error={error}
          onChange={(event) => {
            setMinutes(event.target.value);
            setError(null);
          }}
        />

        <div className={styles.field}>
          <span className={styles.label}>Próximas revisões</span>
          <ul className={styles.preview}>
            {plan.map((step) => (
              <li key={step.index} className={styles.step}>
                <span className={styles.stepDot} aria-hidden="true" />
                <span className={styles.stepName}>Rev. {step.index}</span>
                <span className={styles.stepWhen}>{formatRelativeDay(step.afterDays)}</span>
                <span className={styles.stepDate}>
                  {formatWeekdayShort(step.dueAt)}, {formatDate(step.dueAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Não agendar agora
          </Button>
          <Button variant="primary" onClick={handleConfirm}>
            Confirmar e agendar
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
