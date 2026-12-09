import { useState } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TrashIcon } from '../../ui/icons.tsx';
import type { Deck } from '../../domain/types.ts';
import type { DeckCardsFate } from '../../db/decks.ts';
import { DeckChips } from './DeckChips.tsx';
import styles from './DeckDeleteSheet.module.css';

interface DeckDeleteSheetProps {
  deck: Deck;
  /** Quantos cartoes ativos o baralho tem. */
  cards: number;
  /** Todos os baralhos ativos: o de destino sai daqui. */
  decks: readonly Deck[];
  onClose: () => void;
  onConfirm: (fate: DeckCardsFate) => void;
}

/**
 * Excluir um baralho pergunta antes o que fazer com os cartoes dele.
 *
 * Nao existe padrao escolhido: as duas saidas sao muito diferentes (uma guarda
 * meses de revisao, a outra manda tudo para a lixeira), e adivinhar qual a
 * pessoa quis seria justamente o erro caro. Baralho vazio nao pergunta nada.
 */
export function DeckDeleteSheet({ deck, cards, decks, onClose, onConfirm }: DeckDeleteSheetProps) {
  const others = decks.filter((other) => other.id !== deck.id);
  const [toDeckId, setToDeckId] = useState<string | null>(null);

  if (cards === 0) {
    return (
      <Sheet title={`Excluir "${deck.name}"?`} onClose={onClose}>
        <p className={styles.text}>O baralho está vazio. Dá para desfazer depois.</p>
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            icon={<TrashIcon />}
            onClick={() => onConfirm({ kind: 'delete' })}
          >
            Excluir
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={`Excluir "${deck.name}"?`} onClose={onClose}>
      <p className={styles.text}>
        O baralho tem {cards === 1 ? '1 cartão' : `${cards} cartões`}. O que fazer com{' '}
        {cards === 1 ? 'ele' : 'eles'}?
      </p>

      {others.length > 0 ? (
        <section className={styles.option}>
          <h3 className={styles.optionTitle}>Mover para outro baralho</h3>
          <p className={styles.hint}>
            Os cartões continuam com o histórico e o agendamento de cada um.
          </p>
          <DeckChips
            decks={others}
            selectedId={toDeckId}
            onSelect={setToDeckId}
            label="Levar para"
          />
          <Button
            variant="primary"
            block
            disabled={toDeckId === null}
            onClick={() => {
              if (toDeckId !== null) onConfirm({ kind: 'move', toDeckId });
            }}
          >
            Mover e excluir o baralho
          </Button>
        </section>
      ) : (
        <p className={styles.hint}>
          Não há outro baralho para onde mover. Crie um antes, se não quiser perder os cartões.
        </p>
      )}

      <section className={styles.option}>
        <h3 className={styles.optionTitle}>Excluir os cartões junto</h3>
        <p className={styles.hint}>
          Some tudo, inclusive o histórico de revisões. O “Desfazer” traz de volta.
        </p>
        <Button
          variant="danger"
          block
          icon={<TrashIcon />}
          onClick={() => onConfirm({ kind: 'delete' })}
        >
          Excluir o baralho e os cartões
        </Button>
      </section>

      <div className={styles.actions}>
        <Button variant="ghost" block onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </Sheet>
  );
}
