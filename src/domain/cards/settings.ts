/**
 * Preferencias dos cartoes: quantos botoes de resposta, qual retencao alvo e
 * quantos cartoes novos por dia.
 *
 * Aqui ficam so os limites e as leituras desconfiadas. Onde as preferencias sao
 * guardadas (o `localStorage` do aparelho, como o tema) e assunto de
 * `features/cards/settings.ts` - estas funcoes nao conhecem navegador nenhum.
 */
import type { CardRating } from '../types.ts';

/** Quantos botoes de resposta a sessao mostra. */
export type AnswerMode = 'two' | 'four';

export const DEFAULT_ANSWER_MODE: AnswerMode = 'two';

/**
 * Retencao alvo: a chance de lembrar que o app persegue ao marcar a proxima
 * revisao. Pedir 95% aproxima as revisoes (mais trabalho, menos esquecimento);
 * 75% afasta. Abaixo de 75% o FSRS comeca a marcar intervalos em que esquecer
 * e o resultado mais provavel, e acima de 95% a fila de cada dia explode.
 */
export const MIN_CARD_RETENTION = 0.75;
export const MAX_CARD_RETENTION = 0.95;
export const DEFAULT_CARD_RETENTION = 0.9;

/** Os valores oferecidos na tela, do mais folgado ao mais exigente. */
export const CARD_RETENTION_STEPS = [0.75, 0.8, 0.85, 0.9, 0.95] as const;

/** Cartoes novos por dia. Zero = so revisar o que esta vencido. */
export const DEFAULT_NEW_PER_DAY = 20;
export const MIN_NEW_PER_DAY = 0;
/** 200 e generoso: acima disso e erro de digitacao, nao um dia de estudo. */
export const MAX_NEW_PER_DAY = 200;

export interface CardSettings {
  answerMode: AnswerMode;
  targetRetention: number;
  newPerDay: number;
}

export const DEFAULT_CARD_SETTINGS: CardSettings = {
  answerMode: DEFAULT_ANSWER_MODE,
  targetRetention: DEFAULT_CARD_RETENTION,
  newPerDay: DEFAULT_NEW_PER_DAY,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Modo de botoes, ou o padrao quando o valor guardado nao serve. */
export function asAnswerMode(value: unknown): AnswerMode {
  return value === 'two' || value === 'four' ? value : DEFAULT_ANSWER_MODE;
}

/**
 * Retencao dentro da faixa permitida. Texto tambem serve (e o que sai do
 * `localStorage`); o que nao for numero cai no padrao.
 */
export function clampRetention(value: unknown): number {
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) return DEFAULT_CARD_RETENTION;

  return clamp(number, MIN_CARD_RETENTION, MAX_CARD_RETENTION);
}

/** Cartoes novos por dia, em numero inteiro e dentro da faixa. */
export function clampNewPerDay(value: unknown): number {
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) return DEFAULT_NEW_PER_DAY;

  return clamp(Math.round(number), MIN_NEW_PER_DAY, MAX_NEW_PER_DAY);
}

/** Preferencias prontas a partir do que estava guardado, seja o que for. */
export function readCardSettings(raw: {
  answerMode?: unknown;
  targetRetention?: unknown;
  newPerDay?: unknown;
}): CardSettings {
  return {
    answerMode: asAnswerMode(raw.answerMode),
    targetRetention: clampRetention(raw.targetRetention),
    newPerDay: clampNewPerDay(raw.newPerDay),
  };
}

/** Inteiro de cartoes novos escrito num campo de texto, ou null se nao der. */
export function parseNewPerDay(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return null;

  const value = Number(trimmed);
  if (value < MIN_NEW_PER_DAY || value > MAX_NEW_PER_DAY) return null;

  return value;
}

/** Aviso para a tela, ou null quando o valor serve. */
export function validateNewPerDay(text: string): string | null {
  if (text.trim() === '') return 'Escreva quantos cartões novos por dia.';
  if (parseNewPerDay(text) === null) {
    return `Use um número de ${MIN_NEW_PER_DAY} a ${MAX_NEW_PER_DAY}.`;
  }

  return null;
}

/** As notas que aparecem como botao, na ordem da tela. */
export function answerRatings(mode: AnswerMode): CardRating[] {
  return mode === 'four' ? [1, 2, 3, 4] : [1, 3];
}

/**
 * O que esta escrito no botao de cada nota.
 *
 * No modo de dois botoes a pergunta e "errei ou lembrei?", e nao a nota tecnica
 * do FSRS - mas "Errei" vale `Again` e "Lembrei" vale `Good`, iguais aos dois
 * botoes do meio do modo de quatro.
 */
export function ratingLabel(rating: CardRating, mode: AnswerMode): string {
  if (mode === 'two') return rating === 1 ? 'Errei' : 'Lembrei';

  switch (rating) {
    case 1:
      return 'De novo';
    case 2:
      return 'Difícil';
    case 3:
      return 'Bom';
    case 4:
      return 'Fácil';
  }
}

/** Retencao alvo em texto: 0.9 vira "90%". */
export function formatCardRetention(retention: number): string {
  return `${Math.round(retention * 100)}%`;
}

/**
 * A legenda curta embaixo de cada botao, no modo de quatro.
 *
 * Ela existe porque "Difícil" e "De novo" se confundem: os dois parecem dizer
 * "foi ruim". A diferenca e que **"Difícil" e acerto** - a resposta veio, com
 * esforco - e "De novo" e o cartao que a pessoa nao soube. Errar essa escolha
 * estraga o agendamento nos dois sentidos.
 */
export function ratingHint(rating: CardRating): string {
  switch (rating) {
    case 1:
      return 'Não lembrei';
    case 2:
      return 'Lembrei com esforço';
    case 3:
      return 'Lembrei';
    case 4:
      return 'Lembrei na hora';
  }
}

export interface RatingHelp {
  rating: CardRating;
  label: string;
  hint: string;
  /** A frase que explica quando usar aquele botao. */
  when: string;
}

/** O conteudo da ajuda dos quatro botoes, na ordem em que eles aparecem. */
export function ratingHelp(): RatingHelp[] {
  const when: Record<CardRating, string> = {
    1: 'Não veio, ou veio errado. O cartão volta ainda nesta sessão e o intervalo recomeça curto.',
    2: 'A resposta veio, mas custou. Conta como acerto: o cartão volta, só que mais cedo que o normal.',
    3: 'Lembrou normalmente. É a resposta do dia a dia.',
    4: 'Veio na hora, sem pensar. O próximo intervalo dá um salto maior.',
  };

  return ([1, 2, 3, 4] as CardRating[]).map((rating) => ({
    rating,
    label: ratingLabel(rating, 'four'),
    hint: ratingHint(rating),
    when: when[rating],
  }));
}
