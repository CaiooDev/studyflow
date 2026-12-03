import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { Button } from '../../ui/Button.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { ProgressRing } from '../../ui/ProgressRing.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronLeftIcon,
  ListIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from '../../ui/icons.tsx';
import { useLessons, useSubject } from '../../db/hooks.ts';
import { deleteSubject, updateSubject } from '../../db/subjects.ts';
import {
  addLessons,
  deleteLesson,
  moveLesson,
  renameLesson,
  restoreLesson,
  toggleLesson,
} from '../../db/lessons.ts';
import { computeProgress } from '../../domain/subjects.ts';
import { SubjectFormSheet } from './SubjectFormSheet.tsx';
import { AddLessonsSheet } from './AddLessonsSheet.tsx';
import { RenameLessonSheet } from './RenameLessonSheet.tsx';
import styles from './SubjectDetailPage.module.css';

export function SubjectDetailPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();

  const subject = useSubject(subjectId);
  const lessons = useLessons(subjectId);

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [deletedLesson, setDeletedLesson] = useState<{ id: string; title: string } | null>(null);

  // Ainda carregando.
  if (subject === undefined || lessons === undefined) {
    return <Page title="Materia" />;
  }

  // Materia inexistente ou ja excluida.
  if (subject === null) {
    return (
      <Page title="Materia nao encontrada">
        <EmptyState
          title="Essa materia nao existe mais"
          description="Ela pode ter sido excluida."
          action={
            <Button variant="primary" onClick={() => void navigate('/materias')}>
              Voltar para Materias
            </Button>
          }
        />
      </Page>
    );
  }

  const progress = computeProgress(lessons);

  return (
    <Page
      title={subject.name}
      subtitle={progress.total === 0 ? 'Sem aulas ainda' : `${progress.percent}% concluido`}
      action={
        <div className={styles.sectionActions}>
          <IconButton
            label="Editar materia"
            icon={<PencilIcon />}
            onClick={() => setEditing(true)}
          />
        </div>
      }
    >
      <Link to="/materias" className={styles.back}>
        <ChevronLeftIcon />
        Materias
      </Link>

      <section className={styles.summary}>
        <ProgressRing
          ratio={progress.ratio}
          size={72}
          color={subject.color}
          showLabel
          label={`${progress.percent}% concluido`}
        />
        <div className={styles.summaryText}>
          <div className={styles.summaryCount}>
            {progress.done} de {progress.total} {progress.total === 1 ? 'aula' : 'aulas'}
          </div>
          <div className={styles.summaryHint}>
            {progress.total === 0
              ? 'Adicione as aulas da materia.'
              : progress.done === progress.total
                ? 'Materia concluida.'
                : `Faltam ${progress.total - progress.done}.`}
          </div>
        </div>
      </section>

      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Aulas</h2>
        <div className={styles.sectionActions}>
          {lessons.length > 1 ? (
            organizing ? (
              <Button variant="ghost" onClick={() => setOrganizing(false)}>
                Concluir
              </Button>
            ) : (
              <IconButton
                label="Organizar aulas"
                icon={<ListIcon />}
                onClick={() => setOrganizing(true)}
              />
            )
          ) : null}
          {organizing ? null : (
            <IconButton
              label="Adicionar aulas"
              icon={<PlusIcon />}
              onClick={() => setAdding(true)}
            />
          )}
        </div>
      </div>

      {lessons.length > 0 ? (
        <ul className={styles.list}>
          {lessons.map((lesson, index) => {
            const done = lesson.completedAt !== null;

            return (
              <li key={lesson.id} className={styles.item}>
                <button
                  type="button"
                  className={styles.toggle}
                  aria-pressed={done}
                  onClick={() => void toggleLesson(lesson.id)}
                >
                  <span
                    className={`${styles.box} ${done ? styles.boxDone : ''}`}
                    style={{ '--lesson-color': subject.color } as CSSProperties}
                    aria-hidden="true"
                  >
                    <CheckIcon />
                  </span>
                  <span className={`${styles.title} ${done ? styles.titleDone : ''}`}>
                    {lesson.title}
                  </span>
                </button>

                <div className={styles.rowActions}>
                  {organizing ? (
                    <>
                      <button
                        type="button"
                        className={styles.rowButton}
                        aria-label={`Mover ${lesson.title} para cima`}
                        disabled={index === 0}
                        onClick={() => void moveLesson(subject.id, lesson.id, -1)}
                      >
                        <ArrowUpIcon />
                      </button>
                      <button
                        type="button"
                        className={styles.rowButton}
                        aria-label={`Mover ${lesson.title} para baixo`}
                        disabled={index === lessons.length - 1}
                        onClick={() => void moveLesson(subject.id, lesson.id, 1)}
                      >
                        <ArrowDownIcon />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={styles.rowButton}
                        aria-label={`Renomear ${lesson.title}`}
                        onClick={() => setRenaming({ id: lesson.id, title: lesson.title })}
                      >
                        <PencilIcon />
                      </button>
                      <button
                        type="button"
                        className={`${styles.rowButton} ${styles.danger}`}
                        aria-label={`Excluir ${lesson.title}`}
                        onClick={() => {
                          void deleteLesson(lesson.id);
                          setDeletedLesson({ id: lesson.id, title: lesson.title });
                        }}
                      >
                        <TrashIcon />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          title="Nenhuma aula ainda"
          description='Adicione varias de uma vez: "Aula 01" ate o numero que voce quiser.'
          action={
            <Button variant="primary" icon={<PlusIcon />} onClick={() => setAdding(true)}>
              Adicionar aulas
            </Button>
          }
        />
      )}

      <div className={styles.footer}>
        <Button
          variant="danger"
          block
          icon={<TrashIcon />}
          onClick={() => setConfirmingDelete(true)}
        >
          Excluir materia
        </Button>
      </div>

      {editing ? (
        <SubjectFormSheet
          title="Editar materia"
          submitLabel="Salvar"
          initialName={subject.name}
          initialColor={subject.color}
          onClose={() => setEditing(false)}
          onSubmit={async ({ name, color }) => {
            await updateSubject(subject.id, { name, color });
            setEditing(false);
          }}
        />
      ) : null}

      {adding ? (
        <AddLessonsSheet
          startAt={lessons.length + 1}
          onClose={() => setAdding(false)}
          onSubmit={async (titles) => {
            await addLessons(subject.id, titles);
            setAdding(false);
          }}
        />
      ) : null}

      {renaming ? (
        <RenameLessonSheet
          initialTitle={renaming.title}
          onClose={() => setRenaming(null)}
          onSubmit={async (title) => {
            await renameLesson(renaming.id, title);
            setRenaming(null);
          }}
        />
      ) : null}

      {confirmingDelete ? (
        <Sheet title="Excluir materia?" onClose={() => setConfirmingDelete(false)}>
          <p className={styles.summaryHint}>
            As {progress.total} {progress.total === 1 ? 'aula' : 'aulas'} de "{subject.name}" tambem
            saem da lista. Da para desfazer logo depois.
          </p>
          <div className={styles.sectionActions}>
            <Button variant="ghost" block onClick={() => setConfirmingDelete(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              block
              onClick={() => {
                void (async () => {
                  const deletedAt = await deleteSubject(subject.id);
                  setConfirmingDelete(false);
                  void navigate('/materias', {
                    replace: true,
                    state: { deletedSubject: { id: subject.id, name: subject.name, deletedAt } },
                  });
                })();
              }}
            >
              Excluir
            </Button>
          </div>
        </Sheet>
      ) : null}

      {deletedLesson ? (
        <Snackbar
          message={`"${deletedLesson.title}" foi excluida.`}
          actionLabel="Desfazer"
          onDismiss={() => setDeletedLesson(null)}
          onAction={() => {
            void restoreLesson(deletedLesson.id);
            setDeletedLesson(null);
          }}
        />
      ) : null}
    </Page>
  );
}
