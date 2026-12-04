import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons.tsx';
import { formatMonthYear, formatWeekdayShort, isSameDay, weekDays } from '../../domain/time.ts';
import styles from './WeekStrip.module.css';

interface WeekStripProps {
  /** Dia que esta sendo mostrado (meia-noite). Define a semana da fita. */
  selected: number;
  /** Agora: define qual bloco e "hoje". */
  today: number;
  /** Dias (meia-noite) que tem revisao pendente, para o ponto de aviso. */
  marked: ReadonlySet<number>;
  onSelect: (day: number) => void;
  /** Anda semanas: -1 para a anterior, 1 para a seguinte. */
  onShiftWeek: (weeks: number) => void;
  /** Volta para hoje. */
  onToday: () => void;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Calendario em fita com os 7 dias da semana, de segunda a domingo, e setas
 * para andar pelas semanas - para tras e para frente, sem limite.
 *
 * A fita mostra a semana do dia escolhido, entao a seta anda uma semana e o
 * toque escolhe o dia. Hoje fica com a cor de destaque do tema; o dia escolhido
 * ganha um contorno. Sao botoes de verdade (nao divs com clique) porque no
 * celular nao existe passar o mouse, e porque assim o teclado e o leitor de
 * tela andam pela fita.
 */
export function WeekStrip({
  selected,
  today,
  marked,
  onSelect,
  onShiftWeek,
  onToday,
}: WeekStripProps) {
  const days = weekDays(selected);
  const viewingToday = isSameDay(selected, today);

  return (
    <section className={styles.wrapper} aria-label="Calendário da semana">
      <header className={styles.header}>
        <span className={styles.month}>{capitalize(formatMonthYear(selected))}</span>
        {viewingToday ? null : (
          <button type="button" className={styles.todayLink} onClick={onToday}>
            Voltar para hoje
          </button>
        )}
      </header>

      <div className={styles.bar}>
        <button
          type="button"
          className={styles.arrow}
          aria-label="Semana anterior"
          onClick={() => onShiftWeek(-1)}
        >
          <ChevronLeftIcon />
        </button>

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

        <button
          type="button"
          className={styles.arrow}
          aria-label="Semana seguinte"
          onClick={() => onShiftWeek(1)}
        >
          <ChevronRightIcon />
        </button>
      </div>
    </section>
  );
}
