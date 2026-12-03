import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { QuestionsBlock } from './QuestionsBlock.tsx';
import { useQuestions } from './useQuestions.ts';
import type { QuestionsInitial } from './useQuestions.ts';
import type { QuestionsCheck } from '../../domain/stats/questions.ts';
import styles from './TimerPage.module.css';

interface SessionQuestionsSheetProps {
  title: string;
  /** Linha de contexto: de qual sessao sao as questoes. */
  intro: string;
  /** Valores que ja estavam gravados, quando se esta corrigindo um registro. */
  initial?: QuestionsInitial;
  closeLabel: string;
  onClose: () => void;
  onSubmit: (values: { check: QuestionsCheck; requireCorrect: boolean }) => void;
}

/**
 * Painel de registrar as questoes de uma sessao que ja esta salva.
 *
 * A sessao e gravada antes de este painel abrir, de proposito: fechar sem
 * preencher nada nunca perde o tempo estudado.
 */
export function SessionQuestionsSheet({
  title,
  intro,
  initial,
  closeLabel,
  onClose,
  onSubmit,
}: SessionQuestionsSheetProps) {
  const questions = useQuestions(initial);

  function handleSubmit() {
    if (questions.check.status === 'error') {
      questions.reveal();
      return;
    }

    onSubmit({ check: questions.check, requireCorrect: questions.requireCorrect });
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <div className={styles.manualForm}>
        <p className={styles.sheetText}>{intro}</p>

        <QuestionsBlock questions={questions} />

        <div className={styles.sheetActions}>
          <Button variant="ghost" onClick={onClose}>
            {closeLabel}
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            Salvar
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
