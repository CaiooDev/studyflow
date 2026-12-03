import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { ProgressRing } from '../../ui/ProgressRing.tsx';
import { ChevronRightIcon, SettingsIcon, SparkIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { useActiveTimer, useSessionsWithSubject, useSubjectsWithProgress } from '../../db/hooks.ts';
import { closeTimer } from '../../domain/timer.ts';
import {
  countBetween,
  dayTotal,
  lastDaysRange,
  totalBetween,
  totalEver,
  totalsBySubject,
} from '../../domain/stats/index.ts';
import {
  formatDate,
  formatDuration,
  formatWeekdayLong,
  MINUTE_MS,
  SECOND_MS,
  shiftDay,
  startOfDay,
} from '../../domain/time.ts';
import { WelcomeSheet } from '../settings/WelcomeSheet.tsx';
import { markWelcomeSeen, welcomeSeen } from '../settings/welcome.ts';
import { StatTile } from './StatTile.tsx';
import { SubjectBars } from './SubjectBars.tsx';
import styles from './TodayPage.module.css';

/** Quantas materias em andamento aparecem no atalho. */
const SHORTCUT_LIMIT = 3;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function TodayPage() {
  const timer = useActiveTimer();
  const history = useSessionsWithSubject();
  const subjectsWithProgress = useSubjectsWithProgress();
  const navigate = useNavigate();

  /** Boas-vindas: aparecem uma vez, na primeira abertura do app. */
  const [welcomeDone, setWelcomeDone] = useState(() => welcomeSeen());

  function closeWelcome() {
    markWelcomeSeen();
    setWelcomeDone(true);
  }

  const running = timer?.status === 'running';
  // Com o cronometro rodando, a linha "em andamento" precisa acompanhar; sem
  // ele, o relogio so serve para a virada do dia chegar na tela.
  const now = useNow(true, running ? SECOND_MS : MINUTE_MS);

  const settings = <IconButton label="Ajustes" to="/ajustes" icon={<SettingsIcon />} />;

  if (timer === undefined || history === undefined || subjectsWithProgress === undefined) {
    return <Page title="Hoje" action={settings} />;
  }

  // Mesma base do historico e das estatisticas: so sessoes finalizadas.
  const sessions = history.map(({ session, subject }) => ({
    subjectId: subject?.id ?? null,
    segments: session.segments,
  }));

  const empty = sessions.length === 0 && subjectsWithProgress.length === 0;
  // Na primeira abertura nao ha nada criado: e a hora das boas-vindas.
  const welcome = !welcomeDone && empty ? <WelcomeSheet onClose={closeWelcome} /> : null;

  if (empty) {
    return (
      <Page title="Hoje" subtitle="Seu resumo do dia aparece aqui." action={settings}>
        <EmptyState
          icon={<SparkIcon />}
          title="Tudo pronto para começar"
          description="Crie sua primeira matéria para acompanhar o progresso das aulas, ou vá direto para o cronômetro."
          action={
            <div className={styles.emptyActions}>
              <Button variant="primary" onClick={() => void navigate('/materias')}>
                Criar matéria
              </Button>
              <Button variant="secondary" onClick={() => void navigate('/cronometro')}>
                Iniciar estudo
              </Button>
            </div>
          }
        />
        {welcome}
      </Page>
    );
  }

  const dayStart = startOfDay(now);
  const dayEnd = shiftDay(now, 1);

  const todayMs = dayTotal(sessions, now);
  const todaySessions = countBetween(sessions, dayStart, dayEnd);
  const byToday = totalsBySubject(sessions, dayStart, dayEnd);

  const week = lastDaysRange(now, 7);
  const weekMs = totalBetween(sessions, week.from, week.to);

  /**
   * Tempo do cronometro em andamento que caiu em hoje. Fica numa linha
   * separada, e nao somado ao total: o total e o que esta no historico, e a
   * sessao atual so entra no total quando for finalizada.
   */
  const liveToday = timer
    ? totalBetween([{ segments: closeTimer(timer, now) }], dayStart, dayEnd)
    : 0;

  const inProgress = subjectsWithProgress
    .filter(({ progress }) => progress.total > 0 && progress.done < progress.total)
    .slice(0, SHORTCUT_LIMIT);

  return (
    <Page
      title="Hoje"
      subtitle={`${capitalize(formatWeekdayLong(now))}, ${formatDate(now)}`}
      action={settings}
    >
      <section className={styles.hero}>
        <span className={styles.heroLabel}>Estudado hoje</span>
        <strong className={styles.heroValue}>{formatDuration(todayMs)}</strong>
        <span className={styles.heroHint}>
          {todaySessions > 0
            ? plural(todaySessions, 'sessão finalizada', 'sessões finalizadas')
            : 'Nenhuma sessão finalizada ainda'}
          {liveToday > 0 ? ` - mais ${formatDuration(liveToday)} em andamento` : ''}
        </span>
        <Button variant="primary" block onClick={() => void navigate('/cronometro')}>
          {timer ? 'Ver cronômetro' : 'Iniciar estudo'}
        </Button>
      </section>

      <div className={styles.tiles}>
        <StatTile
          label="Últimos 7 dias"
          value={formatDuration(weekMs)}
          hint={`desde ${formatDate(week.from)}`}
        />
        <StatTile label="Total" value={formatDuration(totalEver(sessions))} hint="desde o início" />
      </div>

      {byToday.length > 0 ? (
        <Card title="Hoje por matéria">
          <SubjectBars
            totals={byToday}
            subjects={subjectsWithProgress.map((item) => item.subject)}
          />
        </Card>
      ) : null}

      {inProgress.length > 0 ? (
        <Card title="Continuar de onde parou">
          <ul className={styles.subjects}>
            {inProgress.map(({ subject, progress }) => (
              <li key={subject.id}>
                <Link to={`/materias/${subject.id}`} className={styles.subject}>
                  <ProgressRing
                    ratio={progress.ratio}
                    size={40}
                    color={subject.color}
                    label={`${progress.done} de ${progress.total} aulas`}
                  />
                  <span className={styles.subjectInfo}>
                    <span className={styles.subjectName}>{subject.name}</span>
                    <span className={styles.subjectHint}>
                      {progress.done} de {progress.total} aulas
                    </span>
                  </span>
                  <ChevronRightIcon />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Button variant="ghost" block onClick={() => void navigate('/estatisticas')}>
        Ver estatísticas
      </Button>

      {welcome}
    </Page>
  );
}
