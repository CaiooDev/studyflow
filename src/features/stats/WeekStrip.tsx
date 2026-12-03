import { formatWeekdayShort, isSameDay, weekDays } from '../../domain/time.ts';
import styles from './WeekStrip.module.css';

interface WeekStripProps {
  /** Dia que esta sendo mostrado (meia-noite). */
  selected: number;
  /** Agora: define qual e a semana e qual bloco e "hoje". */
  today: number;
  /** Dias (meia-noite) que tem revisao pendente, para o ponto de aviso. */
  marked: ReadonlySet<number>;
  onSelect: (day: number) => void;
}

/**
 * Calendario em fita com os 7 dias da semana atual, de segunda a domingo.
 *
 * Hoje fica com a cor de destaque do tema; o dia escolhido ganha um contorno.
 * Sao botoes de verdade (nao divs com clique) porque no celular nao existe
 * passar o mouse, e porque assim o teclado e o leitor de tela andam pela fita.
 */
export function WeekStrip({ selected, today, marked, onSelect }: WeekStripProps) {
  const days = weekDays(today);

  return (
    <div className={styles.strip} role="group" aria-label="Dias da semana">
      {days.map((day) => {
        const isToday = isSameDay(day, today);
        const isSelected = isSameDay(day, selected);
        const future = day > today && !isToday;

        return (
          <button
            key={day}
            type="button"
            className={[
              styles.day,
              isToday ? styles.today : '',
              isSelected ? styles.selected : '',
              future ? styles.future : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-pressed={isSelected}
            onClick={() => onSelect(day)}
          >
            <span className={styles.weekday}>{formatWeekdayShort(day)}</span>
            <span className={styles.number}>{new Date(day).getDate()}</span>
            <span
              className={`${styles.mark} ${marked.has(day) ? styles.marked : ''}`}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}
