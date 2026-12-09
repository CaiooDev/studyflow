import type { CSSProperties } from 'react';
import { PencilIcon, PlayIcon, TrashIcon } from '../../ui/icons.tsx';
import { cardPreview } from '../../domain/cards/text.ts';
import { describeDue } from '../../domain/cards/scheduler.ts';
import type { Card, Deck } from '../../domain/types.ts';
import { CardText } from './CardText.tsx';
import styles from './CardList.module.css';

interface CardListProps {
  cards: readonly Card[];
  /** Baralhos por id, para o ponto colorido e o nome. Vazio esconde a etiqueta. */
  decksById?: ReadonlyMap<string, Deck>;
  now: number;
  onEdit: (card: Card) => void;
  onDelete: (card: Card) => void;
  /** Tira o cartao da suspensao. Sem isso, o botao nao aparece. */
  onResume?: (card: Card) => void;
}

/** Lista de cartoes para gerenciar: ver, editar, reativar e excluir. */
export function CardList({ cards, decksById, now, onEdit, onDelete, onResume }: CardListProps) {
  return (
    <ul className={styles.list}>
      {cards.map((card) => {
        const deck = decksById?.get(card.deckId);
        const suspended = card.suspendedAt !== null;

        return (
          <li key={card.id} className={`${styles.item} ${suspended ? styles.suspended : ''}`}>
            <div className={styles.body}>
              <div className={styles.front}>
                <CardText text={card.front} />
              </div>
              <p className={styles.back}>
                {card.kind === 'choice' ? (
                  <span className={styles.tag}>{card.choices.length} alternativas · </span>
                ) : null}
                {card.pairId !== null ? <span className={styles.tag}>↔ invertido · </span> : null}
                {cardPreview(card.back, 90)}
              </p>
              <p className={styles.meta}>
                {deck ? (
                  <span className={styles.subject}>
                    <span
                      className={styles.dot}
                      style={{ '--dot-color': deck.color } as CSSProperties}
                      aria-hidden="true"
                    />
                    {deck.icon === '' ? deck.name : `${deck.icon} ${deck.name}`}
                  </span>
                ) : null}
                <span>{describeDue(card, now)}</span>
              </p>
            </div>

            <div className={styles.actions}>
              {suspended && onResume ? (
                <button
                  type="button"
                  className={styles.action}
                  aria-label={`Reativar cartão ${cardPreview(card.front, 40)}`}
                  onClick={() => onResume(card)}
                >
                  <PlayIcon />
                </button>
              ) : null}
              <button
                type="button"
                className={styles.action}
                aria-label={`Editar cartão ${cardPreview(card.front, 40)}`}
                onClick={() => onEdit(card)}
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                className={`${styles.action} ${styles.danger}`}
                aria-label={`Excluir cartão ${cardPreview(card.front, 40)}`}
                onClick={() => onDelete(card)}
              >
                <TrashIcon />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
