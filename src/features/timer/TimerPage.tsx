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
import { isStaleTimer, sessionDuration, sessionRange, timerElapsed } from '../../domain/timer.ts';
import {
  formatClock,
  formatDayLabel,
  formatDuration,
  formatTimeOfDay,
  startOfDay,
} from '../../domain/time.ts';
import { SubjectChips } from './SubjectChips.tsx';
import { ManualSessionSheet } from './ManualSessionSheet.tsx';
import { StaleTimerSheet } from './StaleTimerSheet.tsx';
import styles from './TimerPage.module.css';

/** Sessoes agrupadas por dia, da mais recente para a mais antiga. */
function groupByDay(entries: readonly SessionWithSubject[]) {
  const groups = new Map<number, SessionWithSubject[]>();

  for (const entry of entries) {
    const range = sessionRange(entry.session);
    if (!range) continue;

    const day = startOfDay(range.end);
    const list = groups.get(day);
    if (list) list.push(entry);
    else groups.set(day, [entry]);
  }

  return [...groups.entries()].sort(([a], [b]) => b - a);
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
  const [deletedSessionId, setDeletedSessionId] = useState<string | null>(null);

  if (timer === undefined || subjectsWithProgress === undefined || history === undefined) {
    return <Page title="Cronometro" />;
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);
  const selectedSubjectId = timer ? timer.subjectId : pendingSubjectId;
  const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId) ?? null;

  const elapsed = timer ? timerElapsed(timer, now) : 0;
  const stale = timer !== null && isStaleTimer(timer, now);
  const days = groupByDay(history);

  function handleSelectSubject(subjectId: string | null) {
    if (timer) void chooseSubject(subjectId);
    else setPendingSubjectId(subjectId);
  }

  return (
    <Page title="Cronometro" subtitle="Marque o tempo de estudo.">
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
            : 'Pronto para comecar'}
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
                if (elapsed < 1000) void discard();
                else void finish();
              }}
            >
              Finalizar
            </Button>
          </>
        )}
      </div>

      <div className={styles.historyHead}>
        <h2 className={styles.historyTitle}>Historico</h2>
        <Button variant="ghost" icon={<PlusIcon />} onClick={() => setAddingManual(true)}>
          Registrar
        </Button>
      </div>

      {days.length > 0 ? (
        days.map(([day, entries]) => {
          const total = entries.reduce((sum, entry) => sum + sessionDuration(entry.session), 0);

          return (
            <section key={day} className={styles.dayGroup}>
              <div className={styles.dayLabel}>
                <span>{formatDayLabel(day, now)}</span>
                <span className={styles.dayTotal}>{formatDuration(total)}</span>
              </div>

              <ul className={styles.dayGroup}>
                {entries.map(({ session, subject }) => {
                  const range = sessionRange(session);

                  return (
                    <li key={session.id} className={styles.session}>
                      <span
                        className={styles.dot}
                        style={
                          subject ? ({ '--dot-color': subject.color } as CSSProperties) : undefined
                        }
                        aria-hidden="true"
                      />
                      <div className={styles.sessionInfo}>
                        <div className={styles.sessionSubject}>
                          {subject ? subject.name : 'Sem materia'}
                        </div>
                        <div className={styles.sessionTime}>
                          {range
                            ? `${formatTimeOfDay(range.start)} - ${formatTimeOfDay(range.end)}`
                            : ''}
                          {session.source === 'manual' ? ' - registrada a mao' : ''}
                        </div>
                      </div>
                      <span className={styles.sessionDuration}>
                        {formatDuration(sessionDuration(session))}
                      </span>
                      <button
                        type="button"
                        className={styles.sessionDelete}
                        aria-label="Excluir sessao"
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
          title="Nenhuma sessao ainda"
          description="Toque em Iniciar para marcar seu tempo de estudo. As sessoes finalizadas aparecem aqui."
        />
      )}

      {addingManual ? (
        <ManualSessionSheet
          subjects={subjects}
          initialSubjectId={selectedSubjectId}
          onClose={() => setAddingManual(false)}
          onSubmit={({ subjectId, start, end }) => {
            void createSession({
              subjectId,
              segments: [{ start, end }],
              source: 'manual',
            });
            setAddingManual(false);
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

      {deletedSessionId ? (
        <Snackbar
          message="Sessao excluida."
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
