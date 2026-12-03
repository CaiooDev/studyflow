import { useState } from 'react';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { ChartIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { useSessionsWithSubject, useSubjectsWithProgress } from '../../db/hooks.ts';
import {
  countBetween,
  dailyTotals,
  dayTotal,
  lastDaysRange,
  totalBetween,
  totalEver,
  totalsBySubject,
} from '../../domain/stats.ts';
import {
  formatDate,
  formatDayLabel,
  formatDuration,
  MINUTE_MS,
  shiftDay,
  startOfDay,
} from '../../domain/time.ts';
import { StatTile } from './StatTile.tsx';
import { WeekChart } from './WeekChart.tsx';
import { SubjectBars } from './SubjectBars.tsx';
import styles from './StatsPage.module.css';

/** Quantos dias o grafico mostra. */
const CHART_DAYS = 7;

/** Periodo do "tempo por materia". */
type Period = 'week' | 'all';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function StatsPage() {
  const history = useSessionsWithSubject();
  const subjectsWithProgress = useSubjectsWithProgress();

  // Nada aqui corre: o relogio so serve para a virada do dia chegar na tela.
  const now = useNow(true, MINUTE_MS);

  const [period, setPeriod] = useState<Period>('week');
  // null = o dia de hoje. Guardar "hoje" no estado deixaria a tela presa no
  // dia de ontem se o app ficasse aberto durante a virada.
  const [pickedDay, setPickedDay] = useState<number | null>(null);

  if (history === undefined || subjectsWithProgress === undefined) {
    return <Page title="Estatisticas" />;
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);

  /**
   * As contas saem do mesmo historico que a aba Cronometro mostra - inclusive
   * a materia: se ela foi excluida, o tempo vira "Sem materia" nos dois lugares.
   * Sessao em andamento nao entra: ela ainda nao e historico.
   */
  const sessions = history.map(({ session, subject }) => ({
    subjectId: subject?.id ?? null,
    segments: session.segments,
  }));

  if (sessions.length === 0) {
    return (
      <Page title="Estatisticas" subtitle="Seu tempo de estudo ao longo dos dias.">
        <EmptyState
          icon={<ChartIcon />}
          title="Sem dados por enquanto"
          description="Depois da primeira sessao de estudo, os graficos e totais aparecem aqui."
        />
      </Page>
    );
  }

  const week = lastDaysRange(now, CHART_DAYS);
  const days = dailyTotals(sessions, now, CHART_DAYS);

  const selectedDay = pickedDay ?? days[days.length - 1]?.day ?? now;
  const selected = days.find((day) => day.day === selectedDay);
  const selectedSessions = countBetween(sessions, selectedDay, shiftDay(selectedDay, 1));

  const range = period === 'week' ? week : { from: 0, to: Number.MAX_SAFE_INTEGER };
  const bySubject = totalsBySubject(sessions, range.from, range.to);

  return (
    <Page title="Estatisticas" subtitle="Seu tempo de estudo ao longo dos dias.">
      <div className={styles.tiles}>
        <StatTile
          label="Hoje"
          value={formatDuration(dayTotal(sessions, now))}
          hint={plural(
            countBetween(sessions, startOfDay(now), shiftDay(now, 1)),
            'sessao',
            'sessoes',
          )}
        />
        <StatTile
          label="Ultimos 7 dias"
          value={formatDuration(totalBetween(sessions, week.from, week.to))}
          hint={`desde ${formatDate(week.from)}`}
        />
        <StatTile label="Total" value={formatDuration(totalEver(sessions))} hint="desde o inicio" />
        <StatTile
          label="Sessoes"
          value={String(sessions.length)}
          hint={`${countBetween(sessions, week.from, week.to)} nos ultimos 7 dias`}
        />
      </div>

      <Card title="Ultimos 7 dias">
        <WeekChart
          days={days}
          today={now}
          selectedDay={selectedDay}
          onSelect={(day) => setPickedDay(day)}
        />
        <p className={styles.chartNote}>
          <strong>{formatDayLabel(selectedDay, now)}</strong>
          {` - ${formatDuration(selected?.ms ?? 0)}`}
          {selected && selected.ms > 0
            ? ` em ${plural(selectedSessions, 'sessao', 'sessoes')}`
            : ''}
        </p>
      </Card>

      <Card title="Tempo por materia">
        <div className={styles.periods} role="group" aria-label="Periodo">
          <button
            type="button"
            className={`${styles.period} ${period === 'week' ? styles.periodActive : ''}`}
            aria-pressed={period === 'week'}
            onClick={() => setPeriod('week')}
          >
            7 dias
          </button>
          <button
            type="button"
            className={`${styles.period} ${period === 'all' ? styles.periodActive : ''}`}
            aria-pressed={period === 'all'}
            onClick={() => setPeriod('all')}
          >
            Tudo
          </button>
        </div>

        {bySubject.length > 0 ? (
          <SubjectBars totals={bySubject} subjects={subjects} />
        ) : (
          <p className={styles.note}>Nenhum estudo nesse periodo.</p>
        )}
      </Card>
    </Page>
  );
}
