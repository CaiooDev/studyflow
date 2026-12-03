import type { CSSProperties } from 'react';
import { CheckIcon, PlayIcon } from '../../ui/icons.tsx';
import type { PlanItem, DayPlan } from '../../domain/reviews.ts';
import type { Subject } from '../../domain/types.ts';
import styles from './TodayPlan.module.css';

interface TodayPlanProps {
  plan: DayPlan;
  /** Materias por id, para o nome e a cor de cada tarefa. */
  subjectsById: ReadonlyMap<string, Subject>;
  /** Abre a sessao de estudos da tarefa. */
  onStart: (item: PlanItem) => void;
  /** Marca a tarefa como concluida (ou volta atras). */
  onToggle: (item: PlanItem) => void;
}

/**
 * Linha do tempo vertical com as tarefas do dia: as revisoes agendadas pelo
 * FSRS e as aulas pendentes.
 *
 * A linha que liga as tarefas e feita em CSS (uma borda num pseudo-elemento),
 * sem imagem nem biblioteca.
 */
export function TodayPlan({ plan, subjectsById, onStart, onToggle }: TodayPlanProps) {
  return (
    <ul className={styles.timeline}>
      {plan.items.map((item) => {
        const subject = subjectsById.get(item.subjectId);
        const name = subject?.name ?? 'Matéria';

        return (
          <li
            key={`${item.kind}-${item.id}`}
            className={styles.item}
            style={subject ? ({ '--item-color': subject.color } as CSSProperties) : undefined}
          >
            <span className={`${styles.marker} ${item.done ? styles.markerDone : ''}`}>
              {item.done ? <CheckIcon /> : null}
            </span>

            <div className={`${styles.card} ${item.done ? styles.cardDone : ''}`}>
              <div className={styles.info}>
                <div className={styles.badges}>
                  <span
                    className={`${styles.badge} ${
                      item.kind === 'review' ? styles.badgeReview : styles.badgeLesson
                    }`}
                  >
                    {item.kind === 'review' ? 'Revisão FSRS' : 'Aula nova'}
                  </span>
                  {item.overdue ? (
                    <span className={`${styles.badge} ${styles.badgeOverdue}`}>Atrasada</span>
                  ) : null}
                  {item.estimatedMinutes !== null ? (
                    <span className={styles.minutes}>{item.estimatedMinutes}min</span>
                  ) : null}
                </div>
                <span className={styles.subject}>{name}</span>
                <span className={styles.title}>{item.title}</span>
              </div>

              <div className={styles.actions}>
                {item.done ? null : (
                  <button
                    type="button"
                    className={`${styles.action} ${styles.start}`}
                    aria-label={`Iniciar ${item.title} de ${name}`}
                    onClick={() => onStart(item)}
                  >
                    <PlayIcon />
                  </button>
                )}
                <button
                  type="button"
                  className={`${styles.action} ${item.done ? styles.undo : ''}`}
                  aria-label={
                    item.done
                      ? `Reabrir ${item.title} de ${name}`
                      : `Concluir ${item.title} de ${name}`
                  }
                  aria-pressed={item.done}
                  onClick={() => onToggle(item)}
                >
                  <CheckIcon />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
