import type { CSSProperties } from 'react';
import type { Subject } from '../../domain/types.ts';
import styles from './SubjectChips.module.css';

interface SubjectChipsProps {
  subjects: readonly Subject[];
  selectedId: string | null;
  onSelect: (subjectId: string | null) => void;
  label?: string;
}

/** Escolha da materia da sessao. A opcao "Sem materia" vem sempre primeiro. */
export function SubjectChips({
  subjects,
  selectedId,
  onSelect,
  label = 'Matéria',
}: SubjectChipsProps) {
  return (
    <div className={styles.picker}>
      <span className={styles.label}>{label}</span>
      <div className={styles.chips} role="group" aria-label={label}>
        <button
          type="button"
          className={`${styles.chip} ${selectedId === null ? styles.chipActive : ''}`}
          aria-pressed={selectedId === null}
          onClick={() => onSelect(null)}
        >
          Sem matéria
        </button>

        {subjects.map((subject) => {
          const active = subject.id === selectedId;

          return (
            <button
              key={subject.id}
              type="button"
              className={`${styles.chip} ${active ? styles.chipActive : ''}`}
              style={{ '--chip-color': subject.color } as CSSProperties}
              aria-pressed={active}
              onClick={() => onSelect(subject.id)}
            >
              <span
                className={styles.swatch}
                style={{ '--swatch-color': subject.color } as CSSProperties}
                aria-hidden="true"
              />
              {subject.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
