import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { Button } from '../../ui/Button.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { ProgressRing } from '../../ui/ProgressRing.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BooksIcon,
  ChevronRightIcon,
  ListIcon,
  PlusIcon,
} from '../../ui/icons.tsx';
import { useSubjectsWithProgress } from '../../db/hooks.ts';
import { createSubject, moveSubject, restoreSubject } from '../../db/subjects.ts';
import { suggestColor } from '../../domain/subjects.ts';
import { SubjectFormSheet } from './SubjectFormSheet.tsx';
import styles from './SubjectsPage.module.css';

/** Aviso de "materia excluida" que a tela de detalhe manda junto ao voltar. */
interface DeletedSubjectNotice {
  id: string;
  name: string;
  deletedAt: number;
}

export function SubjectsPage() {
  const subjects = useSubjectsWithProgress();
  const navigate = useNavigate();
  const location = useLocation();

  const [creating, setCreating] = useState(false);
  const [organizing, setOrganizing] = useState(false);

  /*
   * A tela de detalhe avisa, pela propria navegacao, que uma materia foi
   * excluida. Guardar isso no historico (e nao num estado) faz o aviso sumir
   * sozinho quando a pessoa sai da tela ou atualiza a pagina.
   */
  const deleted = (location.state as { deletedSubject?: DeletedSubjectNotice } | null)
    ?.deletedSubject;

  function clearNotice() {
    void navigate('.', { replace: true, state: null });
  }

  // Ainda carregando: nao pisca o estado vazio por um instante.
  if (!subjects) {
    return <Page title="Materias" subtitle="Suas materias e aulas." />;
  }

  const hasSubjects = subjects.length > 0;

  return (
    <Page
      title="Materias"
      subtitle={
        hasSubjects
          ? `${subjects.length} ${subjects.length === 1 ? 'materia' : 'materias'}`
          : 'Suas materias e aulas.'
      }
      action={
        <div className={styles.headerActions}>
          {hasSubjects ? (
            organizing ? (
              <Button variant="ghost" onClick={() => setOrganizing(false)}>
                Concluir
              </Button>
            ) : (
              <IconButton
                label="Organizar materias"
                icon={<ListIcon />}
                onClick={() => setOrganizing(true)}
              />
            )
          ) : null}
          {organizing ? null : (
            <IconButton
              label="Nova materia"
              icon={<PlusIcon />}
              onClick={() => setCreating(true)}
            />
          )}
        </div>
      }
    >
      {hasSubjects ? (
        <ul className={styles.list}>
          {subjects.map(({ subject, progress }, index) => {
            const summary =
              progress.total === 0
                ? 'Sem aulas ainda'
                : `${progress.done} de ${progress.total} ${progress.total === 1 ? 'aula' : 'aulas'}`;

            const body = (
              <>
                <ProgressRing
                  ratio={progress.ratio}
                  color={subject.color}
                  label={`${progress.percent}% concluido`}
                />
                <div className={styles.info}>
                  <div className={styles.name}>{subject.name}</div>
                  <div className={styles.meta}>{summary}</div>
                </div>
              </>
            );

            return (
              <li key={subject.id} className={styles.item}>
                {organizing ? (
                  <>
                    <div className={styles.static}>{body}</div>
                    <div className={styles.moveButtons}>
                      <button
                        type="button"
                        className={styles.moveButton}
                        aria-label={`Mover ${subject.name} para cima`}
                        disabled={index === 0}
                        onClick={() => void moveSubject(subject.id, -1)}
                      >
                        <ArrowUpIcon />
                      </button>
                      <button
                        type="button"
                        className={styles.moveButton}
                        aria-label={`Mover ${subject.name} para baixo`}
                        disabled={index === subjects.length - 1}
                        onClick={() => void moveSubject(subject.id, 1)}
                      >
                        <ArrowDownIcon />
                      </button>
                    </div>
                  </>
                ) : (
                  <Link to={`/materias/${subject.id}`} className={styles.link}>
                    {body}
                    <span className={styles.chevron} aria-hidden="true">
                      <ChevronRightIcon />
                    </span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={<BooksIcon />}
          title="Nenhuma materia ainda"
          description="Crie sua primeira materia para organizar as aulas e acompanhar o progresso."
          action={
            <Button variant="primary" icon={<PlusIcon />} onClick={() => setCreating(true)}>
              Criar materia
            </Button>
          }
        />
      )}

      {creating ? (
        <SubjectFormSheet
          title="Nova materia"
          submitLabel="Criar"
          initialColor={suggestColor(subjects.map((item) => item.subject))}
          onClose={() => setCreating(false)}
          onSubmit={async ({ name, color }) => {
            const id = await createSubject({ name, color });
            setCreating(false);
            void navigate(`/materias/${id}`);
          }}
        />
      ) : null}

      {deleted ? (
        <Snackbar
          message={`"${deleted.name}" foi excluida.`}
          actionLabel="Desfazer"
          onDismiss={clearNotice}
          onAction={() => {
            void restoreSubject(deleted.id, deleted.deletedAt);
            clearNotice();
          }}
        />
      ) : null}
    </Page>
  );
}
