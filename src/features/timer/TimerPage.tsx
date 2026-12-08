import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { Button } from '../../ui/Button.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { PlusIcon, TimerIcon, TrashIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { useActiveTimer, useSessionsWithSubject, useSubjectsWithProgress } from '../../db/hooks.ts';
import type { SessionWithSubject } from '../../db/hooks.ts';
import {
  chooseSubject,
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
import { isStaleTimer, timerElapsed } from '../../domain/timer.ts';
import { sliceByDay } from '../../domain/stats/index.ts';
import type { DaySlice } from '../../domain/stats/index.ts';
import { formatClock, formatDayLabel, formatDuration, formatTimeOfDay } from '../../domain/time.ts';
import { accuracyRate, formatAccuracy } from '../../domain/stats/questions.ts';
import { SubjectChips } from '../../ui/SubjectChips.tsx';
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

  const running = timer?.status === 'running';
  // O relogio da tela so corre enquanto houver sessao em andamento.
  const now = useNow(running);

  // Materia escolhida antes de a sessao comecar.
  const [pendingSubjectId, setPendingSubjectId] = useState<string | null>(null);
  const [addingManual, setAddingManual] = useState(false);
  const [questionsFor, setQuestionsFor] = useState<QuestionsTarget | null>(null);
  const [reviewFor, setReviewFor] = useState<{ subjectId: string; subjectName: string } | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [deletedSessionId, setDeletedSessionId] = useState<string | null>(null);

  if (timer === undefined || subjectsWithProgress === undefined || history === undefined) {
    return <Page title="Cronômetro" />;
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);
  const selectedSubjectId = timer ? timer.subjectId : pendingSubjectId;
  const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId) ?? null;

  const elapsed = timer ? timerElapsed(timer, now) : 0;
  const stale = timer !== null && isStaleTimer(timer, now);
  const days = groupByDay(history);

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

  return (
    <Page title="Cronômetro" subtitle="Marque o tempo de estudo.">
      <section className={styles.clock}>
        <div className={`${styles.time} ${timer ? '' : styles.timeIdle}`}>
          {formatClock(elapsed)}
        </div>
        <div className={styles.status}>
          <span
            className={`${styles.dot} ${running ? styles.pulse : ''}`}
            style={
              selectedSubject ? ({ '--dot-color': selectedSubject.color } as CSSProperties) : {}
            }
            aria-hidden="true"
          />
          {timer
            ? `${running ? 'Em andamento' : 'Pausado'}${selectedSubject ? ` - ${selectedSubject.name}` : ''}`
            : 'Pronto para começar'}
        </div>
      </section>

      {subjects.length > 0 ? (
        <SubjectChips
          subjects={subjects}
          selectedId={selectedSubjectId}
          onSelect={handleSelectSubject}
        />
      ) : null}

      <div className={styles.controls}>
        {timer === null ? (
          <Button variant="primary" block onClick={() => void startTimer(pendingSubjectId)}>
            Iniciar
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={() => void (running ? pause() : resume())}>
              {running ? 'Pausar' : 'Retomar'}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                // Sessao sem tempo nenhum some sem virar historico.
                if (elapsed < 1000) {
                  void discard();
                  return;
                }

                // O tempo e a materia sao lidos agora: depois do finish() o
                // cronometro nao existe mais.
                const studied = elapsed;
                const subjectId = selectedSubjectId;
                const subjectName = selectedSubject?.name ?? null;

                void (async () => {
                  const sessionId = await finish();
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
              }}
            >
              Finalizar
            </Button>
          </>
        )}
      </div>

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
          onFinishAt={(end) => void finish(end)}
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
