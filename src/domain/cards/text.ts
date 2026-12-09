/**
 * O texto de um cartao: como ele e limpo, como dois cartoes sao reconhecidos
 * como o mesmo e como a frente e o verso viram pedacos para a tela.
 *
 * Nada de HTML. O texto pode chegar de um arquivo exportado do Anki, e deixar
 * HTML passar significaria ter que limpa-lo antes de mostrar. Aqui o unico
 * enfeite e o trecho entre crases, que vira `codigo` na tela, e a quebra de
 * linha, que e respeitada.
 */

/** Limite de tamanho de um lado do cartao. Cartao nao e resumo. */
export const MAX_CARD_LENGTH = 2000;

/**
 * Deixa o texto como ele vai ser gravado: fim de linha do Windows virando o do
 * resto do mundo, espacos das pontas fora e nunca mais de uma linha vazia
 * seguida (arquivo exportado costuma vir cheio delas).
 */
export function normalizeCardText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isBlankCardText(text: string): boolean {
  return normalizeCardText(text) === '';
}

/**
 * Chave usada para dizer que duas frentes sao a mesma: maiusculas ignoradas e
 * espacos colapsados.
 *
 * E so para deduplicar a importacao - o texto gravado continua sendo o que a
 * pessoa escreveu. Dois cartoes com "O que e um ponteiro?" e "o que e um
 * ponteiro?" sao a mesma pergunta; reimportar nao deve criar o segundo.
 */
export function cardFrontKey(front: string): string {
  return normalizeCardText(front).toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
}

/**
 * Chave de um cartao dentro de um baralho.
 *
 * E por baralho, e nao por materia: dois baralhos ligados a mesma materia sao
 * grupos independentes, e a mesma pergunta pode (e costuma) existir nos dois.
 */
export function cardKey(deckId: string, front: string): string {
  // O \u0000 separa os dois pedacos: ele nao aparece em texto digitado, entao
  // nao existe baralho que, juntado com a frente, imite a chave de outro.
  return `${deckId}\u0000${cardFrontKey(front)}`;
}

export type CardSegmentKind = 'text' | 'code';

export interface CardSegment {
  kind: CardSegmentKind;
  value: string;
}

/**
 * Parte o texto nos trechos entre crases.
 *
 * Crase sozinha (sem o par) fica como letra mesmo: quem escreve "custa R$ 5` a
 * unidade" nao quis abrir codigo nenhum. Por isso o par tem que estar na mesma
 * linha e ter algo dentro.
 */
export function parseCardSegments(text: string): CardSegment[] {
  const segments: CardSegment[] = [];
  const pattern = /`([^`\n]+)`/g;
  let cursor = 0;

  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    if (match.index > cursor) {
      segments.push({ kind: 'text', value: text.slice(cursor, match.index) });
    }

    segments.push({ kind: 'code', value: match[1] ?? '' });
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) segments.push({ kind: 'text', value: text.slice(cursor) });

  return segments;
}

/** Qual campo do cartao deu problema. */
export type CardField = 'front' | 'back';

export type CardCheck =
  | { status: 'ok'; front: string; back: string }
  | { status: 'error'; field: CardField; message: string };

/** Confere o que esta escrito nos dois campos, a cada letra digitada. */
export function checkCard(input: { front: string; back: string }): CardCheck {
  const front = normalizeCardText(input.front);
  const back = normalizeCardText(input.back);

  if (front === '') return { status: 'error', field: 'front', message: 'Escreva a frente.' };
  if (front.length > MAX_CARD_LENGTH) {
    return {
      status: 'error',
      field: 'front',
      message: `A frente passou de ${MAX_CARD_LENGTH} caracteres.`,
    };
  }

  if (back === '') return { status: 'error', field: 'back', message: 'Escreva o verso.' };
  if (back.length > MAX_CARD_LENGTH) {
    return {
      status: 'error',
      field: 'back',
      message: `O verso passou de ${MAX_CARD_LENGTH} caracteres.`,
    };
  }

  return { status: 'ok', front, back };
}

/** Uma linha do texto, para a previa de um cartao na lista. */
export function cardPreview(text: string, limit = 80): string {
  const single = normalizeCardText(text).replace(/\s+/g, ' ');

  return single.length > limit ? `${single.slice(0, limit - 1).trimEnd()}…` : single;
}
