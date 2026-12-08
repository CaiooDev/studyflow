import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { CardsIcon, PlusIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { useCardQueue, useCardsWithSubject, useSubjectsWithProgress } from '../../db/hooks.ts';
import { createCard, deleteCard, restoreCard, resumeCard, updateCard } from '../../db/cards.ts';
import { cardPreview } from '../../domain/cards/text.ts';
import { MINUTE_MS, startOfDay } from '../../domain/time.ts';
import type { Card as CardRecord } from '../../domain/types.ts';
import { CardFormSheet } from './CardFormSheet.tsx';
import { CardList } from './CardList.tsx';
import { useCardSettings } from './settings.ts';
import styles from './CardsPage.module.css';

/** Quantos cartoes a lista mostra antes do "Ver todos". */
const LIST_LIMIT = 30;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Aba "Revisar": a fila do dia e a gestao dos cartoes. */
export function CardsPage() {
  const navigate = useNavigate();
  const settings = useCardSettings();

  // Minuto a minuto: o unico motivo de redesenhar aqui e a virada do dia.
  const now = useNow(true, MINUTE_MS);
  const queue = useCardQueue(settings.newPerDay, startOfDay(now));

  const cards = useCardsWithSubject();
  const subjectsWithProgress = useSubjectsWithProgress();

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CardRecord | null>(null);
  const [deleted, setDeleted] = useState<{ id: string; front: string } | null>(null);
  const [showingAll, setShowingAll] = useState(false);

  const action = (
    <IconButton label="Novo cartão" icon={<PlusIcon />} onClick={() => setCreating(true)} />
  );

  if (queue === undefined || cards === undefined || subjectsWithProgress === undefined) {
    return <Page title="Revisar" action={action} />;
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);
  const subjectsById = new Map(subjects.map((subject) => [subject.id, subject]));

  const form = creating ? (
    <CardFormSheet
      title="Novo cartão"
      submitLabel="Criar"
      subjects={subjects}
      onClose={() => setCreating(false)}
      onSubmit={async (values) => {
        await createCard(values);
        setCreating(false);
      }}
    />
  ) : editing ? (
    <CardFormSheet
      title="Editar cartão"
      submitLabel="Salvar"
      subjects={subjects}
      initial={editing}
      onClose={() => setEditing(null)}
      onSubmit={async (values) => {
        await updateCard(editing.id, values);
        setEditing(null);
      }}
    />
  ) : null;

  const undo = deleted ? (
    <Snackbar
      message={`"${cardPreview(deleted.front, 40)}" foi excluído.`}
      actionLabel="Desfazer"
      onDismiss={() => setDeleted(null)}
      onAction={() => {
        void restoreCard(deleted.id);
        setDeleted(null);
      }}
    />
  ) : null;

  function handleDelete(card: CardRecord) {
    void deleteCard(card.id);
    setDeleted({ id: card.id, front: card.front });
  }

  if (cards.length === 0) {
    return (
      <Page title="Revisar" subtitle="Cartões de memorização." action={action}>
        <EmptyState
          icon={<CardsIcon />}
          title="Nenhum cartão ainda"
          description="Crie o primeiro cartão com uma pergunta na frente e a resposta no verso. O app marca sozinho quando cada um deve voltar."
          action={
            <Button variant="primary" icon={<PlusIcon />} onClick={() => setCreating(true)}>
              Criar cartão
            </Button>
          }
        />
        <p className={styles.importHint}>
          Já tem cartões no Anki? Em <strong>Ajustes</strong> você importa o arquivo de texto (TSV)
          com todos de uma vez.
        </p>
        {form}
      </Page>
    );
  }

  const { counts } = queue;
  const shown = showingAll ? cards : cards.slice(0, LIST_LIMIT);

  return (
    <Page title="Revisar" subtitle="Cartões de memorização." action={action}>
      <section className={styles.hero}>
        <span className={styles.heroLabel}>Para hoje</span>
        <strong className={styles.heroValue}>
          {counts.total === 0 ? 'Tudo em dia' : plural(counts.total, 'cartão', 'cartões')}
        </strong>
        <span className={styles.heroHint}>
          {counts.total === 0
            ? 'Nenhum cartão vence hoje. Volte amanhã.'
            : [
                counts.due > 0 ? plural(counts.due, 'vencido', 'vencidos') : null,
                counts.fresh > 0 ? plural(counts.fresh, 'novo', 'novos') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        </span>

        {counts.total > 0 ? (
          <Button variant="primary" block onClick={() => void navigate('/revisar/sessao')}>
            Começar revisão
          </Button>
        ) : null}

        {counts.held > 0 ? (
          <span className={styles.heroNote}>
            {plural(counts.held, 'cartão novo', 'cartões novos')} esperando outro dia, pelo limite
            de {settings.newPerDay} por dia.
          </span>
        ) : null}
      </section>

      <Card title={`Seus cartões (${cards.length})`}>
        <CardList
          cards={shown.map((item) => item.card)}
          subjectsById={subjectsById}
          now={now}
          onEdit={setEditing}
          onDelete={handleDelete}
          onResume={(card) => void resumeCard(card.id)}
        />

        {cards.length > LIST_LIMIT ? (
          <Button variant="ghost" block onClick={() => setShowingAll(!showingAll)}>
            {showingAll ? 'Mostrar menos' : `Ver todos os ${cards.length}`}
          </Button>
        ) : null}
      </Card>

      {form}
      {undo}
    </Page>
  );
}
