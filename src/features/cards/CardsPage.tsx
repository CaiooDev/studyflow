import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CSSProperties } from 'react';
import { Page } from '../../ui/Page.tsx';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { CardsIcon, ChevronRightIcon, PlusIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { useDecksOverview, useSubjectsWithProgress } from '../../db/hooks.ts';
import { createCard } from '../../db/cards.ts';
import { createDeck, moveDeck } from '../../db/decks.ts';
import { MINUTE_MS, startOfDay } from '../../domain/time.ts';
import { CardFormSheet } from './CardFormSheet.tsx';
import { DeckFormSheet } from './DeckFormSheet.tsx';
import { readLastDeck, writeLastDeck } from './settings.ts';
import styles from './CardsPage.module.css';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** O resumo de um baralho em uma linha: "4 vencidos · 2 novos". */
function describeCounts(counts: { due: number; fresh: number }): string {
  const parts = [
    counts.due > 0 ? plural(counts.due, 'vencido', 'vencidos') : null,
    counts.fresh > 0 ? plural(counts.fresh, 'novo', 'novos') : null,
  ].filter(Boolean);

  return parts.length === 0 ? 'Em dia' : parts.join(' · ');
}

/** Aba "Revisar": os baralhos, cada um com o que vence hoje. */
export function CardsPage() {
  const navigate = useNavigate();

  // Minuto a minuto: o unico motivo de redesenhar aqui e a virada do dia.
  const now = useNow(true, MINUTE_MS);
  const overview = useDecksOverview(startOfDay(now));
  const subjectsWithProgress = useSubjectsWithProgress();

  const [creatingDeck, setCreatingDeck] = useState(false);
  const [creatingCard, setCreatingCard] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const action = (
    <IconButton label="Novo cartão" icon={<PlusIcon />} onClick={() => setCreatingCard(true)} />
  );

  if (overview === undefined || subjectsWithProgress === undefined) {
    return <Page title="Revisar" action={action} />;
  }

  const subjects = subjectsWithProgress.map((item) => item.subject);
  const decks = overview.decks.map((item) => item.deck);

  const deckForm = creatingDeck ? (
    <DeckFormSheet
      title="Novo baralho"
      submitLabel="Criar"
      decks={decks}
      subjects={subjects}
      onClose={() => setCreatingDeck(false)}
      onSubmit={async (values) => {
        await createDeck(values);
        setCreatingDeck(false);
      }}
    />
  ) : null;

  const cardForm = creatingCard ? (
    <CardFormSheet
      title="Novo cartão"
      submitLabel="Criar"
      decks={decks}
      defaultDeckId={readLastDeck(decks)}
      allowReverse
      onClose={() => setCreatingCard(false)}
      onSubmit={async (values) => {
        await createCard(values);
        writeLastDeck(values.deckId);
        setCreatingCard(false);
        setNotice(values.withReverse ? 'Cartão e inverso criados.' : null);
      }}
    />
  ) : null;

  if (decks.length === 0) {
    return (
      <Page title="Revisar" subtitle="Cartões de memorização." action={action}>
        <EmptyState
          icon={<CardsIcon />}
          title="Nenhum baralho ainda"
          description="Um baralho é um grupo de cartões que você revisa junto: “Inglês”, “CS50”, “Anatomia”. Crie o primeiro e comece a colocar cartões nele."
          action={
            <Button variant="primary" icon={<PlusIcon />} onClick={() => setCreatingDeck(true)}>
              Criar baralho
            </Button>
          }
        />
        <p className={styles.importHint}>
          Já tem cartões no Anki? Em <strong>Ajustes</strong> você importa o arquivo de texto (TSV)
          — a terceira coluna vira o baralho.
        </p>
        {deckForm}
      </Page>
    );
  }

  const { total } = overview;

  return (
    <Page title="Revisar" subtitle="Cartões de memorização." action={action}>
      <section className={styles.hero}>
        <span className={styles.heroLabel}>Para hoje</span>
        <strong className={styles.heroValue}>
          {total.total === 0 ? 'Tudo em dia' : plural(total.total, 'cartão', 'cartões')}
        </strong>
        <span className={styles.heroHint}>
          {total.total === 0 ? 'Nenhum cartão vence hoje. Volte amanhã.' : describeCounts(total)}
        </span>

        {total.total > 0 ? (
          <Button variant="primary" block onClick={() => void navigate('/revisar/sessao')}>
            Revisar tudo
          </Button>
        ) : null}

        {total.held > 0 ? (
          <span className={styles.heroNote}>
            {plural(total.held, 'cartão novo', 'cartões novos')} esperando outro dia, pelo limite de
            cada baralho.
          </span>
        ) : null}
      </section>

      <ul className={styles.decks}>
        {overview.decks.map((item, index) => (
          <li key={item.deck.id} className={styles.deck}>
            <button
              type="button"
              className={styles.deckMain}
              onClick={() =>
                void navigate(
                  item.counts.total > 0
                    ? `/revisar/sessao/${item.deck.id}`
                    : `/revisar/baralhos/${item.deck.id}`,
                )
              }
            >
              <span
                className={styles.deckMark}
                style={{ '--deck-color': item.deck.color } as CSSProperties}
                aria-hidden="true"
              >
                {item.deck.icon}
              </span>
              <span className={styles.deckText}>
                <strong className={styles.deckName}>{item.deck.name}</strong>
                <span className={styles.deckHint}>
                  {item.counts.total > 0
                    ? `${plural(item.counts.total, 'cartão', 'cartões')} para hoje · ${describeCounts(item.counts)}`
                    : `Em dia · ${plural(item.cards, 'cartão', 'cartões')}`}
                </span>
              </span>
              {item.counts.total > 0 ? (
                <span className={styles.deckBadge}>{item.counts.total}</span>
              ) : null}
            </button>

            <div className={styles.deckActions}>
              <button
                type="button"
                className={styles.deckArrow}
                disabled={index === 0}
                aria-label={`Mover ${item.deck.name} para cima`}
                onClick={() => void moveDeck(item.deck.id, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className={styles.deckArrow}
                disabled={index === overview.decks.length - 1}
                aria-label={`Mover ${item.deck.name} para baixo`}
                onClick={() => void moveDeck(item.deck.id, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className={styles.deckOpen}
                aria-label={`Abrir o baralho ${item.deck.name}`}
                onClick={() => void navigate(`/revisar/baralhos/${item.deck.id}`)}
              >
                <ChevronRightIcon />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Button variant="ghost" block icon={<PlusIcon />} onClick={() => setCreatingDeck(true)}>
        Novo baralho
      </Button>

      {deckForm}
      {cardForm}
      {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}
    </Page>
  );
}
