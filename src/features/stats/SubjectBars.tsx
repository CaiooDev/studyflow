import type { SubjectTotal } from '../../domain/stats/index.ts';
import type { Subject } from '../../domain/types.ts';
import { formatDuration } from '../../domain/time.ts';
import styles from './SubjectBars.module.css';

interface SubjectBarsProps {
  /** Totais por materia, da maior para a menor. */
  totals: readonly SubjectTotal[];
  /** Materias ativas, para achar nome e cor. */
  subjects: readonly Subject[];
}

/** Lista de barras horizontais: quanto cada materia pegou do periodo. */
export function SubjectBars({ totals, subjects }: SubjectBarsProps) {
  const byId = new Map(subjects.map((subject) => [subject.id, subject]));

  return (
    <ul className={styles.list}>
      {totals.map((item) => {
        const subject = item.subjectId === null ? undefined : byId.get(item.subjectId);
        const percent = Math.round(item.ratio * 100);

        return (
          <li key={item.subjectId ?? 'sem-materia'} className={styles.row}>
            <div className={styles.head}>
              <span className={styles.name}>{subject ? subject.name : 'Sem matéria'}</span>
              <span className={styles.time}>{formatDuration(item.ms)}</span>
            </div>
            <div className={styles.track}>
              <div
                className={styles.fill}
                style={{
                  width: `${Math.max(2, item.ratio * 100)}%`,
                  ...(subject ? { '--bar-color': subject.color } : {}),
                }}
              />
            </div>
            <span className={styles.percent}>{percent}% do período</span>
          </li>
        );
      })}
    </ul>
  );
}
