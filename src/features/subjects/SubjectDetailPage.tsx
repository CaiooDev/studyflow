import { useEffect, useState } from 'react';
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
import { useNow } from '../../app/useNow.ts';
import { useDecks, useLessons, useSubject, useSubjectCards } from '../../db/hooks.ts';
import { deleteSubject, updateSubject } from '../../db/subjects.ts';
import {
  addLessons,
  deleteLesson,
  moveLesson,
  renameLesson,
  restoreLesson,
  toggleLesson,
} from '../../db/lessons.ts';
import { hasPendingReviewForLesson, scheduleReviews } from '../../db/reviews.ts';
import { createCard, deleteCard, restoreCard, resumeCard, updateCard } from '../../db/cards.ts';
import { computeProgress } from '../../domain/subjects.ts';
import { decksOfSubject } from '../../domain/decks.ts';
import { MINUTE_MS } from '../../domain/time.ts';
import { cardPreview } from '../../domain/cards/text.ts';
import type { Card as CardRecord } from '../../domain/types.ts';
import { CardFormSheet } from '../cards/CardFormSheet.tsx';
import { readLastDeck, writeLastDeck } from '../cards/settings.ts';
import { CardList } from '../cards/CardList.tsx';
import { ScheduleReviewSheet } from '../reviews/ScheduleReviewSheet.tsx';
import { SubjectFormSheet } from './SubjectFormSheet.tsx';
import { AddLessonsSheet } from './AddLessonsSheet.tsx';
import { RenameLessonSheet } from './RenameLessonSheet.tsx';
import styles from './SubjectDetailPage.module.css';

export function SubjectDetailPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();

  const subject = useSubject(subjectId);
  const lessons = useLessons(subjectId);
  const cards = useSubjectCards(subjectId);
  const decks = useDecks();

  // Minuto a minuto: o unico motivo de redesenhar e a virada do dia mudar o
  // "Volta amanhã" de cada cartao.
  const now = useNow(true, MINUTE_MS);

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [deletedLesson, setDeletedLesson] = useState<{ id: string; title: string } | null>(null);
  /** Aula recem-concluida para a qual se esta oferecendo revisao espacada. */
  const [reviewFor, setReviewFor] = useState<{ id: string; title: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Cartoes desta materia: criar, editar e desfazer a exclusao. */
  const [creatingCard, setCreatingCard] = useState(false);
  const [editingCard, setEditingCard] = useState<CardRecord | null>(null);
  const [deletedCard, setDeletedCard] = useState<{ id: string; front: string } | null>(null);

  /**
   * Retorno visual de "marquei uma aula". O iPhone nao vibra em site nenhum,
   * entao a confirmacao e uma animacao: a caixinha da um pulo e, quando foi a
   * ultima aula que faltava, o anel de progresso comemora.
   */
  const [done, setDone] = useState<{ lessonId: string; finishedSubject: boolean } | null>(null);

  useEffect(() => {
    if (!done) return;

    const timer = setTimeout(() => setDone(null), 900);
    return () => clearTimeout(timer);
  }, [done]);

  // Ainda carregando.
  if (
    subject === undefined ||
    lessons === undefined ||
    cards === undefined ||
    decks === undefined
  ) {
    return <Page title="Matéria" />;
  }

  const allDecks = decks;
  const decksById = new Map(allDecks.map((deck) => [deck.id, deck]));
  const subjectDecks = subject === null ? [] : decksOfSubject(allDecks, subject.id);

  // Materia inexistente ou ja excluida.
  if (subject === null) {
    return (
      <Page title="Matéria não encontrada">
        <EmptyState
          title="Essa matéria não existe mais"
          description="Ela pode ter sido excluída."
          action={
            <Button variant="primary" onClick={() => void navigate('/materias')}>
              Voltar para Matérias
            </Button>
          }
        />
      </Page>
    );
  }

  const progress = computeProgress(lessons);

  function handleToggle(lesson: { id: string; completedAt: number | null; title: string }) {
    void toggleLesson(lesson.id);

    // Desmarcar nao comemora nada.
    if (lesson.completedAt !== null) {
      setDone(null);
      return;
    }

    setDone({
      lessonId: lesson.id,
      finishedSubject: progress.done + 1 === progress.total,
    });

    /*
     * Concluir a aula e a hora de agendar as revisoes dela. A oferta nao
     * aparece se a aula ja tiver revisao pendente - marcar e desmarcar nao
     * pode virar uma fila de perguntas.
     */
    void (async () => {
      if (await hasPendingReviewForLesson(lesson.id)) return;
      setReviewFor({ id: lesson.id, title: lesson.title });
    })();
  }

  return (
    <Page
      title={subject.name}
      subtitle={progress.total === 0 ? 'Sem aulas ainda' : `${progress.percent}% concluído`}
      action={
        <div className={styles.sectionActions}>
          <IconButton
            label="Editar matéria"
            icon={<PencilIcon />}
            onClick={() => setEditing(true)}
          />
        </div>
      }
    >
      <Link to="/materias" className={styles.back}>
        <ChevronLeftIcon />
        Matérias
      </Link>

      <section className={styles.summary}>
        <ProgressRing
          ratio={progress.ratio}
          size={72}
          color={subject.color}
          showLabel
          celebrate={done?.finishedSubject === true}
          label={`${progress.percent}% concluído`}
        />
        <div className={styles.summaryText}>
          <div className={styles.summaryCount}>
            {progress.done} de {progress.total} {progress.total === 1 ? 'aula' : 'aulas'}
          </div>
          <div className={styles.summaryHint}>
            {progress.total === 0
              ? 'Adicione as aulas da matéria.'
              : progress.done === progress.total
                ? 'Matéria concluída.'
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
            const completed = lesson.completedAt !== null;
            const popping = done?.lessonId === lesson.id;

            return (
              <li key={lesson.id} className={styles.item}>
                <button
                  type="button"
                  className={styles.toggle}
                  aria-pressed={completed}
                  onClick={() => handleToggle(lesson)}
                >
                  <span
                    className={[
                      styles.box,
                      completed ? styles.boxDone : '',
                      popping ? styles.boxPop : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ '--lesson-color': subject.color } as CSSProperties}
                    aria-hidden="true"
                  >
                    <CheckIcon />
                  </span>
                  <span className={`${styles.title} ${completed ? styles.titleDone : ''}`}>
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
          description='Adicione várias de uma vez: "Aula 01" até o número que você quiser.'
          action={
            <Button variant="primary" icon={<PlusIcon />} onClick={() => setAdding(true)}>
              Adicionar aulas
            </Button>
          }
        />
      )}

      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>
          {cards.length === 0
            ? 'Cartões'
            : `${cards.length} ${cards.length === 1 ? 'cartão' : 'cartões'}`}
        </h2>
        <div className={styles.sectionActions}>
          <IconButton
            label="Novo cartão"
            icon={<PlusIcon />}
            onClick={() => setCreatingCard(true)}
          />
        </div>
      </div>

      {cards.length > 0 ? (
        <CardList
          cards={cards}
          decksById={decksById}
          now={now}
          onEdit={setEditingCard}
          onDelete={(card) => {
            void deleteCard(card.id);
            setDeletedCard({ id: card.id, front: card.front });
          }}
          onResume={(card) => void resumeCard(card.id)}
        />
      ) : (
        <p className={styles.summaryHint}>
          Nenhum cartão nesta matéria ainda. Cartões são perguntas e respostas que voltam no dia em
          que você está prestes a esquecer.
        </p>
      )}

      <div className={styles.footer}>
        <Button
          variant="danger"
          block
          icon={<TrashIcon />}
          onClick={() => setConfirmingDelete(true)}
        >
          Excluir matéria
        </Button>
      </div>

      {editing ? (
        <SubjectFormSheet
          title="Editar matéria"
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
        <Sheet title="Excluir matéria?" onClose={() => setConfirmingDelete(false)}>
          <p className={styles.summaryHint}>
            As {progress.total} {progress.total === 1 ? 'aula' : 'aulas'} de "{subject.name}" também
            saem da lista. Dá para desfazer logo depois.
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

      {reviewFor ? (
        <ScheduleReviewSheet
          title={reviewFor.title}
          subjectName={subject.name}
          onClose={() => setReviewFor(null)}
          onConfirm={({ targetRetention, estimatedMinutes }) => {
            void (async () => {
              const created = await scheduleReviews({
                subjectId: subject.id,
                lessonId: reviewFor.id,
                title: reviewFor.title,
                estimatedMinutes,
                targetRetention,
                from: Date.now(),
              });

              setNotice(
                `${created.length} ${created.length === 1 ? 'revisão agendada' : 'revisões agendadas'} para "${reviewFor.title}".`,
              );
            })();
            setReviewFor(null);
          }}
        />
      ) : null}

      {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}

      {creatingCard ? (
        <CardFormSheet
          title="Novo cartão"
          submitLabel="Criar"
          decks={allDecks}
          /*
            O baralho ja vem escolhido: um desta materia, se houver. A lista
            continua tendo todos - as vezes o cartao que a aula sugeriu pertence
            a outro baralho, e esconder os outros obrigaria a cancelar e comecar
            de novo em outra tela.
          */
          defaultDeckId={subjectDecks[0]?.id ?? readLastDeck(allDecks)}
          allowReverse
          onClose={() => setCreatingCard(false)}
          onSubmit={async (values) => {
            await createCard(values);
            writeLastDeck(values.deckId);
            setCreatingCard(false);
          }}
        />
      ) : null}

      {editingCard ? (
        <CardFormSheet
          title="Editar cartão"
          submitLabel="Salvar"
          decks={allDecks}
          initial={editingCard}
          onClose={() => setEditingCard(null)}
          onSubmit={async (values) => {
            await updateCard(editingCard.id, values);
            setEditingCard(null);
          }}
        />
      ) : null}

      {deletedCard ? (
        <Snackbar
          message={`"${cardPreview(deletedCard.front, 40)}" foi excluído.`}
          actionLabel="Desfazer"
          onDismiss={() => setDeletedCard(null)}
          onAction={() => {
            void restoreCard(deletedCard.id);
            setDeletedCard(null);
          }}
        />
      ) : null}

      {deletedLesson ? (
        <Snackbar
          message={`"${deletedLesson.title}" foi excluída.`}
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
