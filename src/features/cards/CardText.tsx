import { Fragment } from 'react';
import { parseCardSegments } from '../../domain/cards/text.ts';
import styles from './CardText.module.css';

interface CardTextProps {
  text: string;
  /** Tamanho na tela: `big` e o cartao da sessao; `small`, a lista. */
  size?: 'big' | 'small';
}

/**
 * O texto de um cartao na tela.
 *
 * Quebra de linha e respeitada (pelo CSS, com `white-space: pre-wrap`) e o
 * trecho entre crases vira codigo. Nada de HTML vindo do texto: o que o
 * arquivo do Anki traz como `<br>` ja virou quebra de linha de verdade na
 * importacao, e qualquer outra etiqueta aparece como letra, igual ao que
 * estiver escrito.
 */
export function CardText({ text, size = 'small' }: CardTextProps) {
  const segments = parseCardSegments(text);

  return (
    <span className={`${styles.text} ${size === 'big' ? styles.big : styles.small}`}>
      {segments.map((segment, index) =>
        segment.kind === 'code' ? (
          <code key={index} className={styles.code}>
            {segment.value}
          </code>
        ) : (
          <Fragment key={index}>{segment.value}</Fragment>
        ),
      )}
    </span>
  );
}
