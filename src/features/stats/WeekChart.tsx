import type { DayTotal } from '../../domain/stats/index.ts';
import {
  formatDate,
  formatDuration,
  formatWeekdayLong,
  formatWeekdayShort,
  HOUR_MS,
  isSameDay,
} from '../../domain/time.ts';
import styles from './WeekChart.module.css';

/** Largura e altura de cada barra, em pixels. */
const BAR_WIDTH = 22;
const BAR_HEIGHT = 104;

/**
 * Escala minima do grafico. Sem esse piso, um dia de 5 minutos viraria uma
 * barra cheia - tecnicamente certo (e o maior do periodo) e visualmente
 * mentiroso.
 */
const MIN_SCALE = HOUR_MS;

interface WeekChartProps {
  /** Um total por dia, do mais antigo para o mais novo. */
  days: readonly DayTotal[];
  today: number;
  selectedDay: number;
  onSelect: (day: number) => void;
}

/**
 * Grafico de barras dos ultimos dias, em SVG proprio (sem biblioteca de
 * graficos). Cada barra e um botao de verdade: no celular nao existe passar o
 * mouse, entao tocar na barra e o jeito de ver o numero do dia.
 */
export function WeekChart({ days, today, selectedDay, onSelect }: WeekChartProps) {
  const max = Math.max(MIN_SCALE, ...days.map((day) => day.ms));

  return (
    <div className={styles.chart}>
      {days.map(({ day, ms }) => {
        const selected = day === selectedDay;
        // Um dia com pouquissimo tempo ainda precisa aparecer.
        const height = ms > 0 ? Math.max(5, Math.round((ms / max) * BAR_HEIGHT)) : 0;
        const isToday = isSameDay(day, today);

        const classes = [styles.column, selected ? styles.columnSelected : '']
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={day}
            type="button"
            className={classes}
            aria-pressed={selected}
            aria-label={`${formatWeekdayLong(day)}, ${formatDate(day)}: ${formatDuration(ms)}`}
            onClick={() => onSelect(day)}
          >
            <svg
              className={styles.bar}
              width={BAR_WIDTH}
              height={BAR_HEIGHT}
              viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
              aria-hidden="true"
            >
              <rect
                className={styles.track}
                x={0}
                y={0}
                width={BAR_WIDTH}
                height={BAR_HEIGHT}
                rx={BAR_WIDTH / 2}
              />
              {height > 0 ? (
                <rect
                  className={styles.value}
                  x={0}
                  y={BAR_HEIGHT - height}
                  width={BAR_WIDTH}
                  height={height}
                  rx={BAR_WIDTH / 2}
                />
              ) : null}
            </svg>
            <span className={`${styles.day} ${isToday ? styles.dayToday : ''}`}>
              {isToday ? 'hoje' : formatWeekdayShort(day)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
