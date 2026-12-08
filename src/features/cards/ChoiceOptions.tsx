import { useMemo } from 'react';
import { presentChoices } from '../../domain/cards/choice.ts';
import type { Card } from '../../domain/types.ts';
import { CardText } from './CardText.tsx';
import styles from './ChoiceOptions.module.css';

interface ChoiceOptionsProps {
  card: Card;
  /** A alternativa que a pessoa tocou, ou null enquanto ela nao escolheu. */
  chosen: string | null;
  onChoose: (id: string) => void;
}

/**
 * As alternativas de um cartao de multipla escolha.
 *
 * A ordem e embaralhada por uma semente feita do id do cartao com o numero de
 * revisoes dele: ela muda de uma revisao para a outra - senao a pessoa
 * decoraria "e a terceira" em vez da resposta - mas **nao muda** enquanto a
 * mesma revisao esta na tela, nem quando a tela e redesenhada por qualquer
 * outro motivo.
 *
 * Depois da escolha, a correta sempre fica verde, mesmo que a pessoa tenha
 * tocado em outra: a sessao e para aprender, e esconder a resposta certa
 * seria guardar justamente o que ela precisa ver.
 */
export function ChoiceOptions({ card, chosen, onChoose }: ChoiceOptionsProps) {
  const choices = useMemo(() => presentChoices(card, `${card.id}:${card.reps}`), [card]);

  const answered = chosen !== null;

  return (
    <ul className={styles.list}>
      {choices.map((choice) => {
        const isCorrect = choice.id === card.correctChoiceId;
        const isChosen = choice.id === chosen;

        const state = !answered
          ? ''
          : isCorrect
            ? styles.correct
            : isChosen
              ? styles.wrong
              : styles.faded;

        return (
          <li key={choice.id}>
            <button
              type="button"
              className={`${styles.option} ${state}`}
              disabled={answered}
              aria-pressed={isChosen}
              onClick={() => onChoose(choice.id)}
            >
              <span className={styles.mark} aria-hidden="true">
                {answered && isCorrect ? '✓' : answered && isChosen ? '✕' : ''}
              </span>
              <CardText text={choice.text} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
