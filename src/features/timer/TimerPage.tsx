import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { Button } from '../../ui/Button.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { ExpandIcon, PlusIcon, TimerIcon, TrashIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { useActiveTimer, useSessionsWithSubject, useSubjectsWithProgress } from '../../db/hooks.ts';
import type { SessionWithSubject } from '../../db/hooks.ts';
import {
  chooseSubject,
  continueStudying,
  discard,
  finish,
  keepGoing,
  pause,
  resume,
  startTimer,
} from '../../db/timer.ts';
import { createSession, deleteSession, restoreSession } from '../../db/sessions.ts';
import { applyQuestions } from '../../db/questions.ts';
import { scheduleReviews } from '../../db/reviews.ts';
import {
  closeTimer,
  countdownEndsAt,
  countdownRatio,
  isCountdown,
  isCountdownFinished,
  isStaleTimer,
  segmentsDuration,
  timerDisplayMs,
} from '../../domain/timer.ts';
import type { TimerMode } from '../../domain/types.ts';
import { isValidDuration, shouldPlayAlarm } from '../../domain/countdown.ts';
import { sliceByDay } from '../../domain/stats/index.ts';
import type { DaySlice } from '../../domain/stats/index.ts';
import { formatDayLabel, formatDuration, formatTimeOfDay } from '../../domain/time.ts';
import { accuracyRate, formatAccuracy } from '../../domain/stats/questions.ts';
import { SubjectChips } from '../../ui/SubjectChips.tsx';
import { DurationPicker } from './DurationPicker.tsx';
import { TimerDisplay } from './TimerDisplay.tsx';
import type { TimerState } from './TimerDisplay.tsx';
import { TimerFullscreen } from './TimerFullscreen.tsx';
import { playAlarm, primeAlarm } from './beep.ts';
import { useTimerSettings } from './settings.ts';
import { ManualSessionSheet } from './ManualSessionSheet.tsx';
import { StaleTimerSheet } from './StaleTimerSheet.tsx';
import { SessionQuestionsSheet } from './SessionQuestionsSheet.tsx';
import { ScheduleReviewSheet } from '../reviews/ScheduleReviewSheet.tsx';
import type { QuestionsInitial } from './useQuestions.ts';
import styles from './TimerPage.module.css';

/** Sessao cujas questoes estao sendo registradas no painel. */
interface QuestionsTarget {
  sessionId: string;
  subjectId: string | null;
  title: string;
  intro: string;
  closeLabel: string;
  initial: QuestionsInitial;
  /**
   * Materia a oferecer agendamento de revisao quando o painel fechar. Vem
   * preenchida so ao finalizar uma sessao - corrigir questoes de uma sessao
   * antiga nao e hora de oferecer revisao nenhuma.
   */
  offerReview: { subjectId: string; subjectName: string } | null;
}

const MODE_OPTIONS: readonly { value: TimerMode; label: string }[] = [
  { value: 'stopwatch', label: 'Cronômetro' },
  { value: 'countdown', label: 'Temporizador' },
];

interface DayRow {
  entry: SessionWithSubject;
  /** O pedaco da sessao que caiu nesse dia. */
  slice: DaySlice;
}

/**
 * Sessoes agrupadas por dia, da mais recente para a mais antiga.
 *
 * A sessao e dividida na meia-noite (`sliceByDay`), entao uma que atravessou a
 * virada aparece nos dois dias, com o tempo de cada um. E o que faz o total do
 * dia aqui bater com o das estatisticas.
 */
function groupByDay(entries: readonly SessionWithSubject[]): [number, DayRow[]][] {
  const groups = new Map<number, DayRow[]>();

  for (const entry of entries) {
    for (const slice of sliceByDay(entry.session)) {
      const list = groups.get(slice.day);
      if (list) list.push({ entry, slice });
      else groups.set(slice.day, [{ entry, slice }]);
    }
  }

  return [...groups.entries()]
    .map(([day, rows]): [number, DayRow[]] => [
      day,
      [...rows].sort((a, b) => b.slice.start - a.slice.start),
    ])
    .sort(([a], [b]) => b - a);
}

export function TimerPage() {
  const timer = useActiveTimer();
  const subjectsWithProgress = useSubjectsWithProgress();
  const history = useSessionsWithSubject();
  const settings = useTimerSettings();

  const running = timer?.status === 'running';
  // O relogio da tela so corre enquanto houver sessao em andamento.
  const now = useNow(running);

  // Materia escolhida antes de a sessao comecar.
  const [pendingSubjectId, setPendingSubjectId] = useState<string | null>(null);
  /**
   * Modo escolhido antes de comecar. Com uma sessao em andamento, quem manda e
   * o modo gravado nela - trocar no meio do caminho deixaria sem resposta o que
   * fazer com o tempo que ja passou, entao o seletor some.
   */
  const [mode, setMode] = useState<TimerMode>('stopwatch');
  /**
   * Duracao sendo escolhida. Fica aqui, e nao direto na preferencia do
   * aparelho, porque no meio da digitacao ela passa por valores que nao servem
   * ("00:00:07"); o que vale para a proxima vez e gravado ao iniciar.
   */
  const [durationMs, setDurationMs] = useState(() => settings.durationMs);
  /**
   * Tela cheia aberta. Todo caminho que termina a sessao fecha a tela cheia
   * junto (e o `activeTimer` **nunca** sincroniza, entao nenhum outro aparelho
   * pode apagar a sessao pelas nossas costas) - por isso nao ha efeito algum
   * vigiando isso: quem abriu e quem fecha.
   */
  const [fullscreen, setFullscreen] = useState(false);
  const [addingManual, setAddingManual] = useState(false);
  const [questionsFor, setQuestionsFor] = useState<QuestionsTarget | null>(null);
  const [reviewFor, setReviewFor] = useState<{ subjectId: string; subjectName: string } | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [deletedSessionId, setDeletedSessionId] = useState<string | null>(null);

  /** O bipe deste temporizador ja tocou. */
  const alarmPlayed = useRef(false);

  // `timer` ainda e `undefined` enquanto o banco nao respondeu: e por isso que
  // a conferencia e por valor presente, e nao so por `!== null`.
  const countdownDone = !!timer && isCountdownFinished(timer, now);
  const endsAt = timer ? countdownEndsAt(timer) : null;

  /*
   * O bipe do fim. Mora num efeito, e nao no desenho da tela, porque tocar um
   * som e um efeito colateral: num desenho repetido ele apitaria de novo.
   */
  useEffect(() => {
    if (!countdownDone) {
      alarmPlayed.current = false;
      return;
    }

    const play = shouldPlayAlarm({
      finished: true,
      visible: document.visibilityState === 'visible',
      enabled: settings.alarm,
      alreadyPlayed: alarmPlayed.current,
      sinceFinishedMs: endsAt === null ? Number.POSITIVE_INFINITY : now - endsAt,
    });

    if (play) {
      alarmPlayed.current = true;
      playAlarm();
    }
    // `now` fica de fora das dependencias de proposito: ele muda duas vezes por
    // segundo, e o que interessa aqui e o instante em que o fim foi percebido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownDone, endsAt, settings.alarm]);

  if (timer === undefined || subjectsWithProgress === undefined || history === undefined) {
    return <Page title="Cronômetro" />;
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);
  const selectedSubjectId = timer ? timer.subjectId : pendingSubjectId;
  const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId) ?? null;

  const countdown = timer ? isCountdown(timer) : mode === 'countdown';
  const days = groupByDay(history);
  const stale = timer !== null && !countdownDone && isStaleTimer(timer, now);

  /*
   * Quanto tempo esta sessao vale. `closeTimer` e exatamente o corte que vai
   * para o banco - inclusive o teto do temporizador -, entao o que a tela
   * promete e o que fica gravado.
   */
  const recordable = timer ? segmentsDuration(closeTimer(timer, now)) : 0;

  // O visor: tempo decorrido no cronometro, o que falta no temporizador. Sem
  // sessao, o temporizador ja mostra a duracao escolhida.
  const displayMs = timer ? timerDisplayMs(timer, now) : countdown ? durationMs : 0;
  const ratio = timer
    ? isCountdown(timer)
      ? countdownRatio(timer, now)
      : null
    : countdown
      ? 0
      : null;

  const state: TimerState = !timer
    ? 'idle'
    : countdownDone
      ? 'done'
      : running
        ? 'running'
        : 'paused';

  const subjectSuffix = selectedSubject ? ` · ${selectedSubject.name}` : '';
  const status = !timer
    ? countdown
      ? `Temporizador pronto${subjectSuffix}`
      : `Pronto para começar${subjectSuffix}`
    : countdownDone
      ? `Tempo esgotado${subjectSuffix}`
      : `${running ? 'Em andamento' : 'Pausado'}${subjectSuffix}`;

  const durationError =
    countdown && !timer && !isValidDuration(durationMs) ? 'Escolha pelo menos 1 minuto.' : null;

  /**
   * Fecha o painel de questoes e, se for o caso, emenda a oferta de agendar as
   * revisoes daquela materia.
   */
  function closeQuestions(target: QuestionsTarget) {
    setQuestionsFor(null);
    if (target.offerReview) setReviewFor(target.offerReview);
  }

  function handleSelectSubject(subjectId: string | null) {
    if (timer) void chooseSubject(subjectId);
    else setPendingSubjectId(subjectId);
  }

  function handleStart() {
    if (durationError) return;

    // O audio do iPhone so nasce dentro de um toque da pessoa: e aqui que o
    // bipe de daqui a 25 minutos fica liberado.
    if (mode === 'countdown') {
      primeAlarm();
      settings.setDurationMs(durationMs);
    }

    void startTimer(
      pendingSubjectId,
      mode === 'countdown' ? { mode, targetMs: durationMs } : { mode },
    );
  }

  /** Finaliza e guarda no historico. `endAt` corrige um cronometro esquecido. */
  function handleFinish(endAt?: number) {
    if (!timer) return;

    // Lidos agora: depois do finish() o cronometro nao existe mais.
    const studied = segmentsDuration(closeTimer(timer, endAt ?? now));
    const subjectId = selectedSubjectId;
    const subjectName = selectedSubject?.name ?? null;

    setFullscreen(false);

    // Sessao sem tempo nenhum some sem virar historico.
    if (studied < 1000) {
      void discard();
      return;
    }

    void (async () => {
      const sessionId = await finish(endAt);
      if (!sessionId) return;

      setQuestionsFor({
        sessionId,
        subjectId,
        title: 'Sessão salva',
        intro: `${formatDuration(studied)}${subjectName ? ` de ${subjectName}` : ''}. Resolveu questões?`,
        closeLabel: 'Agora não',
        initial: {},
        offerReview: subjectId && subjectName ? { subjectId, subjectName } : null,
      });
    })();
  }

  function handleDiscard() {
    setFullscreen(false);
    void discard();
  }

  return (
    <Page
      title="Cronômetro"
      subtitle="Marque o tempo de estudo."
      action={
        timer ? (
          <IconButton
            label="Tela cheia"
            icon={<ExpandIcon />}
            onClick={() => setFullscreen(true)}
          />
        ) : null
      }
    >
      {timer === null ? (
        <Segmented label="Modo" block options={MODE_OPTIONS} value={mode} onChange={setMode} />
      ) : null}

      <section className={styles.clock}>
        <TimerDisplay
          ms={displayMs}
          state={state}
          status={status}
          color={selectedSubject?.color ?? null}
          ratio={ratio}
        />
      </section>

      {timer === null && countdown ? (
        <DurationPicker valueMs={durationMs} onChange={setDurationMs} error={durationError} />
      ) : null}

      {subjects.length > 0 ? (
        <SubjectChips
          subjects={subjects}
          selectedId={selectedSubjectId}
          onSelect={handleSelectSubject}
        />
      ) : null}

      {timer === null ? (
        <div className={styles.controls}>
          <Button variant="primary" block disabled={durationError !== null} onClick={handleStart}>
            Iniciar
          </Button>
        </div>
      ) : countdownDone ? (
        /*
         * Tempo esgotado. Sao tres saidas porque so a pessoa sabe o que
         * aconteceu: guardar o que foi estudado, seguir estudando a partir dali
         * ou jogar a sessao fora.
         */
        <div className={styles.doneControls}>
          <Button variant="primary" block onClick={() => handleFinish()}>
            {`Finalizar · ${formatDuration(recordable)}`}
          </Button>
          <div className={styles.controls}>
            <Button variant="secondary" onClick={() => void continueStudying()}>
              Continuar estudando
            </Button>
            <Button variant="ghost" onClick={handleDiscard}>
              Descartar
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.controls}>
          <Button variant="secondary" onClick={() => void (running ? pause() : resume())}>
            {running ? 'Pausar' : 'Retomar'}
          </Button>
          <Button variant="primary" onClick={() => handleFinish()}>
            Finalizar
          </Button>
        </div>
      )}

      <div className={styles.historyHead}>
        <h2 className={styles.historyTitle}>Histórico</h2>
        <Button variant="ghost" icon={<PlusIcon />} onClick={() => setAddingManual(true)}>
          Registrar
        </Button>
      </div>

      {days.length > 0 ? (
        days.map(([day, entries]) => {
          const total = entries.reduce((sum, row) => sum + row.slice.ms, 0);

          return (
            <section key={day} className={styles.dayGroup}>
              <div className={styles.dayLabel}>
                <span>{formatDayLabel(day, now)}</span>
                <span className={styles.dayTotal}>{formatDuration(total)}</span>
              </div>

              <ul className={styles.dayGroup}>
                {entries.map(({ entry: { session, subject, questions }, slice }) => {
                  const rate = questions
                    ? accuracyRate(questions.correctQuestions, questions.totalQuestions)
                    : null;
                  const name = subject ? subject.name : 'Sem matéria';

                  return (
                    <li key={`${session.id}-${slice.day}`} className={styles.session}>
                      <span
                        className={styles.dot}
                        style={
                          subject ? ({ '--dot-color': subject.color } as CSSProperties) : undefined
                        }
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        className={styles.sessionInfo}
                        aria-label={`Questões de ${name}, ${formatTimeOfDay(slice.start)}`}
                        onClick={() =>
                          setQuestionsFor({
                            sessionId: session.id,
                            subjectId: session.subjectId,
                            title: 'Questões resolvidas',
                            intro: `${name}, ${formatTimeOfDay(slice.start)} - ${formatTimeOfDay(slice.end)}.`,
                            closeLabel: 'Cancelar',
                            offerReview: null,
                            initial: questions
                              ? {
                                  total: questions.totalQuestions,
                                  correct: questions.correctQuestions,
                                  requireCorrect: questions.isCorrectRequired,
                                }
                              : {},
                          })
                        }
                      >
                        <span className={styles.sessionSubject}>{name}</span>
                        <span className={styles.sessionTime}>
                          {`${formatTimeOfDay(slice.start)} - ${formatTimeOfDay(slice.end)}`}
                          {session.source === 'manual' ? ' - registrada à mão' : ''}
                        </span>
                        {questions ? (
                          <span className={styles.sessionQuestions}>
                            {questions.totalQuestions}{' '}
                            {questions.totalQuestions === 1 ? 'questão' : 'questões'}
                            {questions.correctQuestions === null
                              ? ''
                              : ` - ${questions.correctQuestions} ${
                                  questions.correctQuestions === 1 ? 'acerto' : 'acertos'
                                }`}
                            {rate === null ? '' : ` - ${formatAccuracy(rate)}`}
                          </span>
                        ) : null}
                      </button>
                      <span className={styles.sessionDuration}>{formatDuration(slice.ms)}</span>
                      <button
                        type="button"
                        className={styles.sessionDelete}
                        aria-label="Excluir sessão"
                        onClick={() => {
                          void deleteSession(session.id);
                          setDeletedSessionId(session.id);
                        }}
                      >
                        <TrashIcon />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      ) : (
        <EmptyState
          icon={<TimerIcon />}
          title="Nenhuma sessão ainda"
          description="Toque em Iniciar para marcar seu tempo de estudo. As sessões finalizadas aparecem aqui."
        />
      )}

      {addingManual ? (
        <ManualSessionSheet
          subjects={subjects}
          initialSubjectId={selectedSubjectId}
          onClose={() => setAddingManual(false)}
          onSubmit={({ subjectId, start, end, questions }) => {
            void (async () => {
              const sessionId = await createSession({
                subjectId,
                segments: [{ start, end }],
                source: 'manual',
              });

              if (sessionId) {
                await applyQuestions({
                  sessionId,
                  subjectId,
                  check: questions.check,
                  isCorrectRequired: questions.requireCorrect,
                });
              }
            })();
            setAddingManual(false);
          }}
        />
      ) : null}

      {questionsFor ? (
        <SessionQuestionsSheet
          title={questionsFor.title}
          intro={questionsFor.intro}
          initial={questionsFor.initial}
          closeLabel={questionsFor.closeLabel}
          onClose={() => closeQuestions(questionsFor)}
          onSubmit={({ check, requireCorrect }) => {
            void applyQuestions({
              sessionId: questionsFor.sessionId,
              subjectId: questionsFor.subjectId,
              check,
              isCorrectRequired: requireCorrect,
            });
            closeQuestions(questionsFor);
          }}
        />
      ) : null}

      {reviewFor ? (
        <ScheduleReviewSheet
          title={reviewFor.subjectName}
          subjectName={reviewFor.subjectName}
          onClose={() => setReviewFor(null)}
          onConfirm={({ targetRetention, estimatedMinutes }) => {
            void (async () => {
              const created = await scheduleReviews({
                subjectId: reviewFor.subjectId,
                lessonId: null,
                title: reviewFor.subjectName,
                estimatedMinutes,
                targetRetention,
                from: Date.now(),
              });

              setNotice(
                `${created.length} ${created.length === 1 ? 'revisão agendada' : 'revisões agendadas'}.`,
              );
            })();
            setReviewFor(null);
          }}
        />
      ) : null}

      {timer && stale ? (
        <StaleTimerSheet
          timer={timer}
          now={now}
          onKeepGoing={() => void keepGoing()}
          onFinishAt={(end) => {
            setFullscreen(false);
            void finish(end);
          }}
        />
      ) : null}

      {fullscreen && timer ? (
        <TimerFullscreen
          ms={displayMs}
          state={state}
          status={status}
          color={selectedSubject?.color ?? null}
          ratio={ratio}
          running={running}
          done={countdownDone}
          onToggleRun={() => void (running ? pause() : resume())}
          onFinish={() => handleFinish()}
          onDiscard={handleDiscard}
          onContinue={() => void continueStudying()}
          onExit={() => setFullscreen(false)}
        />
      ) : null}

      {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}

      {deletedSessionId ? (
        <Snackbar
          message="Sessão excluída."
          actionLabel="Desfazer"
          onDismiss={() => setDeletedSessionId(null)}
          onAction={() => {
            void restoreSession(deletedSessionId);
            setDeletedSessionId(null);
          }}
        />
      ) : null}
    </Page>
  );
}
