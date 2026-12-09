import type { CSSProperties } from 'react';
import type { Deck } from '../../domain/types.ts';
import styles from './DeckChips.module.css';

interface DeckChipsProps {
  decks: readonly Deck[];
  selectedId: string | null;
  onSelect: (deckId: string) => void;
  label?: string;
  /** Baralho que nao pode ser escolhido (o que esta sendo excluido). */
  excludeId?: string;
}

/**
 * Escolha do baralho.
 *
 * Nao existe opcao "sem baralho": todo cartao pertence a exatamente um. Quando
 * nenhum esta escolhido ainda, nenhum chip aparece marcado - e melhor do que
 * marcar o primeiro e deixar a pessoa criar um cartao no baralho errado por
 * nao ter olhado.
 */
export function DeckChips({
  decks,
  selectedId,
  onSelect,
  label = 'Baralho',
  excludeId,
}: DeckChipsProps) {
  const shown = decks.filter((deck) => deck.id !== excludeId);

  return (
    <div className={styles.picker}>
      <span className={styles.label}>{label}</span>
      <div className={styles.chips} role="group" aria-label={label}>
        {shown.map((deck) => {
          const active = deck.id === selectedId;

          return (
            <button
              key={deck.id}
              type="button"
              className={`${styles.chip} ${active ? styles.chipActive : ''}`}
              style={{ '--chip-color': deck.color } as CSSProperties}
              aria-pressed={active}
              onClick={() => onSelect(deck.id)}
            >
              {deck.icon === '' ? (
                <span
                  className={styles.swatch}
                  style={{ '--swatch-color': deck.color } as CSSProperties}
                  aria-hidden="true"
                />
              ) : (
                <span aria-hidden="true">{deck.icon}</span>
              )}
              {deck.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
