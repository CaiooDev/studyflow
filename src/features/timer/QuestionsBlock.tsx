import { TextField } from '../../ui/TextField.tsx';
import { Switch } from '../../ui/Switch.tsx';
import { accuracyBadge } from '../../domain/stats/questions.ts';
import type { QuestionsState } from './useQuestions.ts';
import styles from './QuestionsBlock.module.css';

interface QuestionsBlockProps {
  questions: QuestionsState;
}

/** Bloco "Questoes resolvidas" usado ao finalizar e ao registrar a mao. */
export function QuestionsBlock({ questions }: QuestionsBlockProps) {
  const { check } = questions;
  const rate = check.status === 'ok' ? check.rate : null;

  return (
    <section className={styles.card}>
      <h3 className={styles.title}>Questões resolvidas</h3>
      <p className={styles.hint}>Opcional. Deixe em branco se não resolveu questões.</p>

      <Switch
        label="Exigir registro de acertos"
        description="Ligada, o campo de acertos passa a ser obrigatório."
        checked={questions.requireCorrect}
        onChange={questions.setRequireCorrect}
      />

      <div className={styles.fields}>
        <TextField
          label="Total de questões"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          placeholder="0"
          value={questions.total}
          error={questions.errorFor('total')}
          onChange={(event) => questions.setTotal(event.target.value)}
        />
        <TextField
          label={questions.requireCorrect ? 'Acertos' : 'Acertos (opcional)'}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          placeholder="0"
          value={questions.correct}
          error={questions.errorFor('correct')}
          onChange={(event) => questions.setCorrect(event.target.value)}
        />
      </div>

      {rate !== null ? <p className={styles.badge}>{accuracyBadge(rate)}</p> : null}
    </section>
  );
}
