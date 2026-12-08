import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { ProgressRing } from '../../ui/ProgressRing.tsx';
import { CardsIcon, ChevronRightIcon, SettingsIcon, SparkIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import {
  useActiveTimer,
  useCardQueue,
  usePlanData,
  useSessionsWithSubject,
  useSubjectsWithProgress,
} from '../../db/hooks.ts';
import { useCardSettings } from '../cards/settings.ts';
import { startTimer } from '../../db/timer.ts';
import { toggleLesson } from '../../db/lessons.ts';
import { completeReview, createPlanItem, removeReview, reopenReview } from '../../db/reviews.ts';
import { closeTimer } from '../../domain/timer.ts';
import {
  countBetween,
  dayTotal,
  lastDaysRange,
  totalBetween,
  totalEver,
  totalsBySubject,
} from '../../domain/stats/index.ts';
import { buildDayPlan } from '../../domain/reviews.ts';
import type { PlanItem } from '../../domain/reviews.ts';
import {
  formatDate,
  formatDuration,
  formatWeekdayLong,
  isSameDay,
  MINUTE_MS,
  SECOND_MS,
  shiftDay,
  startOfDay,
  startOfWeek,
} from '../../domain/time.ts';
import { PlanItemSheet } from '../reviews/PlanItemSheet.tsx';
import { WelcomeSheet } from '../settings/WelcomeSheet.tsx';
import { markWelcomeSeen, welcomeSeen } from '../settings/welcome.ts';
import { StatTile } from './StatTile.tsx';
import { SubjectBars } from './SubjectBars.tsx';
import { TodayPlan } from './TodayPlan.tsx';
import { WeekStrip } from './WeekStrip.tsx';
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

  /**
   * Dia escolhido no calendario em fita. `null` significa "hoje" - guardar a
   * data em si deixaria a tela presa no dia anterior se o app passasse a virada
   * da meia-noite aberto.
   */
  const [chosenDay, setChosenDay] = useState<number | null>(null);

  /** Folha de escrever uma tarefa no plano do dia que esta na tela. */
  const [adding, setAdding] = useState(false);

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

  const shownDay = chosenDay ?? now;
  const isToday = isSameDay(shownDay, now);

  const dayStart = startOfDay(shownDay);
  const dayEnd = shiftDay(dayStart, 1);

  /*
   * As tarefas vem do banco por data: a semana que a fita mostra, mais as
   * atrasadas. A meia-noite de hoje (e nao o instante) e o segundo argumento,
   * senao a consulta se refaria a cada minuto do relogio da tela.
   */
  const planData = usePlanData(startOfWeek(shownDay), startOfDay(now));

  /*
   * Cartoes vencendo hoje. A conta e sempre de hoje, mesmo olhando outro dia
   * do calendario: cartao nao e tarefa marcada numa data: ele vence e espera.
   */
  const cardSettings = useCardSettings();
  const cardQueue = useCardQueue(cardSettings.newPerDay, startOfDay(now));

  const settings = <IconButton label="Ajustes" to="/ajustes" icon={<SettingsIcon />} />;

  if (
    timer === undefined ||
    history === undefined ||
    subjectsWithProgress === undefined ||
    planData === undefined ||
    cardQueue === undefined
  ) {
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

  const dayMs = dayTotal(sessions, shownDay);
  const daySessions = countBetween(sessions, dayStart, dayEnd);
  const byDay = totalsBySubject(sessions, dayStart, dayEnd);

  // Plano do dia: revisoes agendadas (e as atrasadas, em hoje) + aulas novas.
  const plan = buildDayPlan({
    day: shownDay,
    today: now,
    reviews: planData.reviews,
    lessons: planData.lessons,
    subjectIds: planData.subjects.map((subject) => subject.id),
  });

  const subjectsById = new Map(planData.subjects.map((subject) => [subject.id, subject]));

  /** Dias da semana com revisao pendente, para o ponto na fita. */
  const markedDays = new Set(
    planData.reviews
      .filter((review) => review.status === 'pending')
      .map((review) => startOfDay(review.scheduledFor)),
  );

  function handleStart(item: PlanItem) {
    // Comeca a contar na materia da tarefa e leva a pessoa para o cronometro.
    void startTimer(item.subjectId);
    void navigate('/cronometro');
  }

  function handleToggle(item: PlanItem) {
    if (item.kind === 'lesson') {
      void toggleLesson(item.id);
      return;
    }

    void (item.done ? reopenReview(item.id) : completeReview(item.id));
  }

  function handleRemove(item: PlanItem) {
    void removeReview(item.id);
  }

  /** Anda semanas na fita. Cair em hoje volta a ser "hoje", nao uma data fixa. */
  function handleShiftWeek(weeks: number) {
    const next = shiftDay(shownDay, weeks * 7);
    setChosenDay(isSameDay(next, now) ? null : next);
  }

  const week = lastDaysRange(now, 7);
  const weekMs = totalBetween(sessions, week.from, week.to);

  /**
   * Tempo do cronometro em andamento que caiu em hoje. Fica numa linha
   * separada, e nao somado ao total: o total e o que esta no historico, e a
   * sessao atual so entra no total quando for finalizada.
   */
  const liveToday =
    timer && isToday ? totalBetween([{ segments: closeTimer(timer, now) }], dayStart, dayEnd) : 0;

  const inProgress = subjectsWithProgress
    .filter(({ progress }) => progress.total > 0 && progress.done < progress.total)
    .slice(0, SHORTCUT_LIMIT);

  return (
    <Page
      title="Hoje"
      subtitle={`${capitalize(formatWeekdayLong(now))}, ${formatDate(now)}`}
      action={settings}
    >
      <WeekStrip
        selected={shownDay}
        today={now}
        marked={markedDays}
        onSelect={(day) => setChosenDay(isSameDay(day, now) ? null : day)}
        onShiftWeek={handleShiftWeek}
        onToday={() => setChosenDay(null)}
      />

      <Card title={isToday ? 'Seu plano de hoje' : `Seu plano de ${formatDate(shownDay)}`}>
        {plan.total > 0 ? (
          <>
            <p className={styles.planProgress}>
              {plan.done} de {plan.total}{' '}
              {plan.total === 1 ? 'tarefa concluída' : 'tarefas concluídas'}
            </p>
            <TodayPlan
              plan={plan}
              subjectsById={subjectsById}
              onStart={handleStart}
              onToggle={handleToggle}
              onRemove={handleRemove}
              canStart={isToday}
            />
          </>
        ) : (
          <p className={styles.planEmpty}>
            {isToday
              ? 'Nada agendado para hoje. Conclua uma aula ou uma sessão para o app sugerir revisões espaçadas, ou escreva uma tarefa abaixo.'
              : 'Nada marcado para este dia. Você pode escrever uma tarefa aqui.'}
          </p>
        )}

        <Button variant="ghost" block onClick={() => setAdding(true)}>
          Adicionar ao plano
        </Button>
      </Card>

      {cardQueue.counts.total > 0 ? (
        <Link to="/revisar" className={styles.cards}>
          <span className={styles.cardsMark} aria-hidden="true">
            <CardsIcon />
          </span>
          <span className={styles.subjectInfo}>
            <span className={styles.subjectName}>
              {cardQueue.counts.total}{' '}
              {cardQueue.counts.total === 1 ? 'cartão para revisar' : 'cartões para revisar'}
            </span>
            <span className={styles.subjectHint}>
              {cardQueue.counts.due > 0
                ? `${cardQueue.counts.due} ${cardQueue.counts.due === 1 ? 'vencido' : 'vencidos'}`
                : ''}
              {cardQueue.counts.due > 0 && cardQueue.counts.fresh > 0 ? ' · ' : ''}
              {cardQueue.counts.fresh > 0
                ? `${cardQueue.counts.fresh} ${cardQueue.counts.fresh === 1 ? 'novo' : 'novos'}`
                : ''}
            </span>
          </span>
          <ChevronRightIcon />
        </Link>
      ) : null}

      <section className={styles.hero}>
        <span className={styles.heroLabel}>
          {isToday ? 'Estudado hoje' : `Estudado em ${formatDate(shownDay)}`}
        </span>
        <strong className={styles.heroValue}>{formatDuration(dayMs)}</strong>
        <span className={styles.heroHint}>
          {daySessions > 0
            ? plural(daySessions, 'sessão finalizada', 'sessões finalizadas')
            : 'Nenhuma sessão finalizada'}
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

      {byDay.length > 0 ? (
        <Card title={isToday ? 'Hoje por matéria' : 'No dia, por matéria'}>
          <SubjectBars totals={byDay} subjects={subjectsWithProgress.map((item) => item.subject)} />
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

      {adding ? (
        <PlanItemSheet
          day={dayStart}
          today={now}
          subjects={planData.subjects}
          initialSubjectId={null}
          onClose={() => setAdding(false)}
          onCreate={(values) => {
            void createPlanItem({ ...values, day: dayStart });
            setAdding(false);
          }}
        />
      ) : null}

      {welcome}
    </Page>
  );
}
