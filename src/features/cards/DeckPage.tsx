import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { CSSProperties } from 'react';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { CardsIcon, DownloadIcon, PencilIcon, PlusIcon, TrashIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import {
  useCardQueue,
  useDeck,
  useDeckCards,
  useDecks,
  useSubjectsWithProgress,
} from '../../db/hooks.ts';
import {
  createCard,
  deleteCard,
  exportCardsTsv,
  restoreCard,
  resumeCard,
  updateCard,
} from '../../db/cards.ts';
import { deleteDeck, restoreDeck, updateDeck } from '../../db/decks.ts';
import { cardPreview } from '../../domain/cards/text.ts';
import { cardsFileName } from '../../domain/cards/tsv.ts';
import { downloadText } from '../settings/download.ts';
import { MINUTE_MS, startOfDay } from '../../domain/time.ts';
import { DECK_LANGUAGES } from '../../domain/decks.ts';
import type { Card as CardRecord } from '../../domain/types.ts';
import type { DeckCardsFate } from '../../db/decks.ts';
import { CardFormSheet } from './CardFormSheet.tsx';
import { CardList } from './CardList.tsx';
import { DeckDeleteSheet } from './DeckDeleteSheet.tsx';
import { DeckFormSheet } from './DeckFormSheet.tsx';
import { writeLastDeck } from './settings.ts';
import styles from './DeckPage.module.css';

/** Quantos cartoes a lista mostra antes do "Ver todos". */
const LIST_LIMIT = 30;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** A tela de um baralho: o que revisar hoje, os cartoes e os ajustes dele. */
export function DeckPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();

  const now = useNow(true, MINUTE_MS);
  const deck = useDeck(deckId);
  const content = useDeckCards(deckId);
  const decks = useDecks();
  const subjectsWithProgress = useSubjectsWithProgress();
  const queue = useCardQueue(startOfDay(now), deckId === undefined ? [] : [deckId]);

  const [editingDeck, setEditingDeck] = useState(false);
  const [deletingDeck, setDeletingDeck] = useState(false);
  const [creatingCard, setCreatingCard] = useState(false);
  const [editingCard, setEditingCard] = useState<CardRecord | null>(null);
  const [showingAll, setShowingAll] = useState(false);
  const [deletedCard, setDeletedCard] = useState<{ id: string; front: string } | null>(null);
  const [deletedDeck, setDeletedDeck] = useState<{ id: string; at: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (
    deck === undefined ||
    content === undefined ||
    decks === undefined ||
    subjectsWithProgress === undefined ||
    queue === undefined
  ) {
    return <Page title="Baralho" />;
  }

  if (deck === null) {
    return (
      <Page title="Baralho">
        <EmptyState
          icon={<CardsIcon />}
          title="Baralho não encontrado"
          description="Ele pode ter sido excluído."
          action={
            <Button variant="primary" onClick={() => void navigate('/revisar')}>
              Voltar para Revisar
            </Button>
          }
        />
      </Page>
    );
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);
  const subject = subjects.find((item) => item.id === deck.subjectId) ?? null;
  const language = DECK_LANGUAGES.find((item) => item.code === deck.language) ?? null;
  const { counts } = content;
  const shown = showingAll ? content.cards : content.cards.slice(0, LIST_LIMIT);
  const decksById = new Map(decks.map((item) => [item.id, item]));

  function handleDeleteDeck(fate: DeckCardsFate) {
    if (deck === null || deck === undefined) return;

    void (async () => {
      const at = await deleteDeck(deck.id, fate);
      setDeletingDeck(false);
      setDeletedDeck({ id: deck.id, at });
      void navigate('/revisar');
    })();
  }

  async function handleExport(id: string) {
    const text = await exportCardsTsv('studyflow', id);
    downloadText(cardsFileName(Date.now()), text, 'text/tab-separated-values');
  }

  return (
    <Page
      title={deck.icon === '' ? deck.name : `${deck.icon} ${deck.name}`}
      subtitle={subject ? `Matéria: ${subject.name}` : 'Baralho solto, sem matéria.'}
      action={
        <>
          <IconButton
            label="Editar baralho"
            icon={<PencilIcon />}
            onClick={() => setEditingDeck(true)}
          />
          <IconButton
            label="Novo cartão"
            icon={<PlusIcon />}
            onClick={() => setCreatingCard(true)}
          />
        </>
      }
    >
      <section className={styles.hero} style={{ '--deck-color': deck.color } as CSSProperties}>
        <span className={styles.heroLabel}>Para hoje</span>
        <strong className={styles.heroValue}>
          {counts.total === 0
            ? 'Baralho vazio'
            : queue.counts.total === 0
              ? 'Tudo em dia'
              : plural(queue.counts.total, 'cartão', 'cartões')}
        </strong>

        {queue.counts.total > 0 ? (
          <Button
            variant="primary"
            block
            onClick={() => void navigate(`/revisar/sessao/${deck.id}`)}
          >
            Revisar este baralho
          </Button>
        ) : null}

        {queue.counts.held > 0 ? (
          <span className={styles.heroNote}>
            {plural(queue.counts.held, 'cartão novo', 'cartões novos')} esperando outro dia, pelo
            limite de {deck.newPerDay} por dia.
          </span>
        ) : null}
      </section>

      <ul className={styles.stats}>
        <li className={styles.stat}>
          <strong>{counts.fresh}</strong>
          <span>novos</span>
        </li>
        <li className={styles.stat}>
          <strong>{counts.learning}</strong>
          <span>aprendendo</span>
        </li>
        <li className={styles.stat}>
          <strong>{counts.review}</strong>
          <span>em revisão</span>
        </li>
        {counts.suspended > 0 ? (
          <li className={styles.stat}>
            <strong>{counts.suspended}</strong>
            <span>suspensos</span>
          </li>
        ) : null}
      </ul>

      <Card title="Ajustes deste baralho">
        <dl className={styles.settings}>
          <div className={styles.setting}>
            <dt>Cartões novos por dia</dt>
            <dd>{deck.newPerDay}</dd>
          </div>
          <div className={styles.setting}>
            <dt>Ouvir em voz alta</dt>
            <dd>{language ? language.label : 'Desligado'}</dd>
          </div>
        </dl>
        <Button variant="ghost" block icon={<PencilIcon />} onClick={() => setEditingDeck(true)}>
          Mudar
        </Button>
      </Card>

      <Card title="Levar este baralho">
        <p className={styles.text}>
          Um arquivo de texto (TSV) só com os cartões daqui, para guardar ou abrir em outro
          programa.
        </p>
        <Button
          variant="ghost"
          block
          icon={<DownloadIcon />}
          disabled={content.cards.length === 0}
          onClick={() => void handleExport(deck.id)}
        >
          Exportar {content.cards.length === 1 ? 'o cartão' : `os ${content.cards.length} cartões`}
        </Button>
      </Card>

      <Card title={`Cartões (${content.cards.length})`}>
        {content.cards.length === 0 ? (
          <EmptyState
            icon={<CardsIcon />}
            title="Nenhum cartão aqui"
            description="Crie o primeiro cartão deste baralho, ou importe um arquivo em Ajustes."
            action={
              <Button variant="primary" icon={<PlusIcon />} onClick={() => setCreatingCard(true)}>
                Criar cartão
              </Button>
            }
          />
        ) : (
          <>
            <CardList
              cards={shown}
              decksById={decksById}
              now={now}
              onEdit={setEditingCard}
              onDelete={(card) => {
                void deleteCard(card.id);
                setDeletedCard({ id: card.id, front: card.front });
              }}
              onResume={(card) => void resumeCard(card.id)}
            />

            {content.cards.length > LIST_LIMIT ? (
              <Button variant="ghost" block onClick={() => setShowingAll(!showingAll)}>
                {showingAll ? 'Mostrar menos' : `Ver todos os ${content.cards.length}`}
              </Button>
            ) : null}
          </>
        )}
      </Card>

      <Button variant="ghost" block icon={<TrashIcon />} onClick={() => setDeletingDeck(true)}>
        Excluir este baralho
      </Button>

      {editingDeck ? (
        <DeckFormSheet
          title="Editar baralho"
          submitLabel="Salvar"
          decks={decks}
          subjects={subjects}
          initial={deck}
          editingId={deck.id}
          onClose={() => setEditingDeck(false)}
          onSubmit={async (values) => {
            await updateDeck(deck.id, values);
            setEditingDeck(false);
          }}
        />
      ) : null}

      {deletingDeck ? (
        <DeckDeleteSheet
          deck={deck}
          cards={content.cards.length}
          decks={decks}
          onClose={() => setDeletingDeck(false)}
          onConfirm={handleDeleteDeck}
        />
      ) : null}

      {creatingCard ? (
        <CardFormSheet
          title="Novo cartão"
          submitLabel="Criar"
          decks={decks}
          defaultDeckId={deck.id}
          allowReverse
          onClose={() => setCreatingCard(false)}
          onSubmit={async (values) => {
            await createCard(values);
            writeLastDeck(values.deckId);
            setCreatingCard(false);
            if (values.withReverse) setNotice('Cartão e inverso criados.');
          }}
        />
      ) : null}

      {editingCard ? (
        <CardFormSheet
          title="Editar cartão"
          submitLabel="Salvar"
          decks={decks}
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

      {deletedDeck ? (
        <Snackbar
          message="Baralho excluído."
          actionLabel="Desfazer"
          onDismiss={() => setDeletedDeck(null)}
          onAction={() => {
            void restoreDeck(deletedDeck.id, deletedDeck.at);
            setDeletedDeck(null);
          }}
        />
      ) : null}

      {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}
    </Page>
  );
}
