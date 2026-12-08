/**
 * Cartao de multipla escolha: a pergunta, as alternativas, qual esta certa e
 * a explicacao que aparece depois da resposta.
 *
 * Duas decisoes moram aqui e explicam o resto do arquivo:
 *
 * - **o verso continua existindo**, guardando o texto da alternativa correta.
 *   Com isso a lista de cartoes, a previa, a exportacao e a deduplicacao da
 *   importacao nao precisam saber que este tipo existe;
 * - **o embaralhamento e determinstico**, feito por uma semente de texto e um
 *   gerador proprio. `Math.random` deixaria as alternativas pulando de lugar a
 *   cada redesenho da tela, que e o tipo de coisa que faz a pessoa errar o
 *   toque.
 */
import { MAX_CARD_LENGTH, normalizeCardText } from './text.ts';
import type { CardChoice, CardKind, CardRating } from '../types.ts';
import type { AnswerMode } from './settings.ts';

/** Menos de duas alternativas nao e escolha; mais de seis nao cabe na tela. */
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;

/** Alternativa e uma linha, nao um paragrafo. */
export const MAX_CHOICE_LENGTH = 300;

/**
 * As letras que identificam as alternativas, na ordem em que foram escritas.
 *
 * A letra e dada na hora de salvar e nao muda sozinha: na revisao as
 * alternativas sao embaralhadas, entao dizer "a correta e a terceira" nao
 * serviria de nada.
 */
export const CHOICE_IDS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

export function choiceId(index: number): string {
  return CHOICE_IDS[index] ?? `x${index}`;
}

/** Os campos que um cartao de frente e verso tem para alem do texto. */
export interface BasicCardFields {
  kind: CardKind;
  choices: CardChoice[];
  correctChoiceId: string | null;
  shuffleChoices: boolean;
  explanation: string;
}

/** O cartao comum, para quem precisa preencher os campos novos. */
export function basicCardFields(): BasicCardFields {
  return {
    kind: 'basic',
    choices: [],
    correctChoiceId: null,
    shuffleChoices: true,
    explanation: '',
  };
}

/** Transforma os textos escritos na tela em alternativas com letra. */
export function buildChoices(texts: readonly string[]): CardChoice[] {
  return texts
    .map((text) => normalizeCardText(text).replace(/\s+/g, ' '))
    .filter((text) => text !== '')
    .map((text, index) => ({ id: choiceId(index), text }));
}

/** A alternativa correta de um cartao, ou null quando ele nao tem uma. */
export function correctChoice(card: {
  choices: readonly CardChoice[];
  correctChoiceId: string | null;
}): CardChoice | null {
  if (card.correctChoiceId === null) return null;

  return card.choices.find((choice) => choice.id === card.correctChoiceId) ?? null;
}

/** O texto que vai para o verso: a alternativa correta. */
export function choiceBack(choices: readonly CardChoice[], correctChoiceId: string | null): string {
  return correctChoice({ choices, correctChoiceId })?.text ?? '';
}

export function isChoiceCorrect(
  card: { correctChoiceId: string | null },
  id: string | null,
): boolean {
  return id !== null && id === card.correctChoiceId;
}

/**
 * Alternativas cuja ordem nao pode mudar.
 *
 * "Todas as anteriores" embaralhada vira "todas as anteriores" no meio da
 * lista, falando de alternativas que agora vem depois dela. Quem escreve o
 * cartao na tela tem uma chave para isso; na importacao de um arquivo ninguem
 * tem onde marcar, entao o texto denuncia a si mesmo.
 */
export function keepsChoiceOrder(texts: readonly string[]): boolean {
  return texts.some((text) =>
    /\b(anteriores|acima|das\s+alternativas|alternativas\s+(acima|anteriores))\b/i.test(text),
  );
}

// ------------------------------------------------------- embaralhar

/** Numero de 32 bits a partir de um texto (algoritmo xmur3). */
export function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;

  for (let i = 0; i < seed.length; i += 1) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }

  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);

  return (h ^ (h >>> 16)) >>> 0;
}

/** Gerador de numeros pseudoaleatorios (mulberry32), para a semente acima. */
function makeRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Embaralha sempre do mesmo jeito para a mesma semente.
 *
 * A lista original nao e tocada - quem chama recebe uma nova.
 */
export function shuffleWithSeed<T>(items: readonly T[], seed: string): T[] {
  const result = [...items];
  const random = makeRandom(hashSeed(seed));

  // Fisher-Yates, de tras para a frente.
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i] as T;
    const b = result[j] as T;
    result[i] = b;
    result[j] = a;
  }

  return result;
}

/** As alternativas na ordem em que a pessoa vai ve-las. */
export function presentChoices(
  card: { choices: readonly CardChoice[]; shuffleChoices: boolean },
  seed: string,
): CardChoice[] {
  if (!card.shuffleChoices) return [...card.choices];

  return shuffleWithSeed(card.choices, seed);
}

// ----------------------------------------------------------- conferir

export type ChoiceField = 'front' | 'choices' | 'correct' | 'explanation';

export type ChoiceCheck =
  | {
      status: 'ok';
      front: string;
      back: string;
      choices: CardChoice[];
      correctChoiceId: string;
      explanation: string;
    }
  | { status: 'error'; field: ChoiceField; message: string };

export interface ChoiceInput {
  front: string;
  /** O texto de cada alternativa, na ordem da tela. Vazios sao ignorados. */
  texts: readonly string[];
  /** Qual posicao da lista acima esta correta. */
  correctIndex: number | null;
  explanation: string;
}

/** Confere o cartao de multipla escolha, a cada letra digitada. */
export function checkChoiceCard(input: ChoiceInput): ChoiceCheck {
  const front = normalizeCardText(input.front);

  if (front === '') return { status: 'error', field: 'front', message: 'Escreva a pergunta.' };
  if (front.length > MAX_CARD_LENGTH) {
    return {
      status: 'error',
      field: 'front',
      message: `A pergunta passou de ${MAX_CARD_LENGTH} caracteres.`,
    };
  }

  const kept: { text: string; index: number }[] = [];
  input.texts.forEach((text, index) => {
    const clean = normalizeCardText(text).replace(/\s+/g, ' ');
    if (clean !== '') kept.push({ text: clean, index });
  });

  if (kept.length < MIN_CHOICES) {
    return {
      status: 'error',
      field: 'choices',
      message: `Escreva pelo menos ${MIN_CHOICES} alternativas.`,
    };
  }

  if (kept.length > MAX_CHOICES) {
    return {
      status: 'error',
      field: 'choices',
      message: `No máximo ${MAX_CHOICES} alternativas.`,
    };
  }

  const tooLong = kept.find((item) => item.text.length > MAX_CHOICE_LENGTH);
  if (tooLong) {
    return {
      status: 'error',
      field: 'choices',
      message: `Cada alternativa cabe em ${MAX_CHOICE_LENGTH} caracteres.`,
    };
  }

  // Duas alternativas iguais fazem a pessoa escolher a "errada" que esta certa.
  const seen = new Set<string>();
  for (const item of kept) {
    const key = item.text.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) {
      return { status: 'error', field: 'choices', message: 'Há duas alternativas iguais.' };
    }
    seen.add(key);
  }

  const correctAt = kept.findIndex((item) => item.index === input.correctIndex);
  if (input.correctIndex === null || correctAt === -1) {
    return { status: 'error', field: 'correct', message: 'Marque a alternativa correta.' };
  }

  const explanation = normalizeCardText(input.explanation);
  if (explanation.length > MAX_CARD_LENGTH) {
    return {
      status: 'error',
      field: 'explanation',
      message: `A explicação passou de ${MAX_CARD_LENGTH} caracteres.`,
    };
  }

  const choices = kept.map((item, index) => ({ id: choiceId(index), text: item.text }));
  const correctChoiceId = choiceId(correctAt);

  return {
    status: 'ok',
    front,
    back: choiceBack(choices, correctChoiceId),
    choices,
    correctChoiceId,
    explanation,
  };
}

/**
 * As notas oferecidas depois de **acertar** uma alternativa.
 *
 * Errar ja vale "de novo" sozinho - a pessoa clicou na alternativa errada,
 * nao ha o que graduar. Acertando, o modo de dois botoes nao tem escolha
 * nenhuma a fazer ("Lembrei" e a unica nota de acerto), e o de quatro deixa
 * dizer o quanto custou.
 */
export function choiceRatings(mode: AnswerMode): CardRating[] {
  return mode === 'four' ? [2, 3, 4] : [3];
}
