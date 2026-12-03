/**
 * FSRS (Free Spaced Repetition Scheduler), versao 5: a matematica da repeticao
 * espacada, em funcoes puras e sem biblioteca nenhuma.
 *
 * A ideia em duas linhas: cada assunto carrega dois numeros, a **estabilidade**
 * (quantos dias a memoria aguenta antes de a lembranca cair para 90%) e a
 * **dificuldade** (de 1 a 10, o quanto aquele assunto custa). Com eles sai a
 * **lembranca** (_retrievability_) de hoje, e dela sai o intervalo que coloca a
 * revisao exatamente onde a lembranca chegaria na retencao alvo escolhida.
 *
 * As formulas sao as do FSRS-5 publicado pelo projeto (licenca MIT), com os
 * pesos padrao treinados pelos autores. Nada aqui conhece React, banco ou
 * fuso: datas entram e saem como epoch em milissegundos, e os dias de
 * calendario ficam por conta de `shiftDay` (que respeita horario de verao).
 */
import { shiftDay } from '../time.ts';

/**
 * Pesos padrao do FSRS-5. Sao 19 numeros treinados em milhoes de revisoes
 * reais; cada posicao tem um papel fixo nas formulas abaixo.
 */
export const FSRS_WEIGHTS = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
  1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
] as const;

export type Weights = readonly number[];

/**
 * Expoente da curva de esquecimento. Negativo porque a lembranca cai com o
 * tempo; -0,5 e o valor do FSRS-4.5 em diante.
 */
export const DECAY = -0.5;

/**
 * Constante que amarra a curva a definicao de estabilidade: com ela,
 * `retrievability(S, S)` da exatamente 0,9. Vale 19/81.
 */
export const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;

/** Como foi a revisao: 1 errei, 2 difícil, 3 bom, 4 fácil. */
export type Rating = 1 | 2 | 3 | 4;

export const RATING_AGAIN: Rating = 1;
export const RATING_HARD: Rating = 2;
export const RATING_GOOD: Rating = 3;
export const RATING_EASY: Rating = 4;

/** O que o app guarda de um assunto entre uma revisao e outra. */
export interface MemoryState {
  /** Em dias. Quanto maior, mais tempo a memoria aguenta. */
  stability: number;
  /** De 1 (fácil) a 10 (difícil). */
  difficulty: number;
}

export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 10;

/** Menor e maior intervalo que o app agenda, em dias. */
export const MIN_INTERVAL_DAYS = 1;
export const MAX_INTERVAL_DAYS = 36500;

/** Retencoes alvo oferecidas na tela. */
export const RETENTION_OPTIONS = [0.8, 0.85, 0.9, 0.95] as const;

/** Padrao recomendado: 90% e o equilibrio entre esquecer pouco e revisar pouco. */
export const DEFAULT_RETENTION = 0.9;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function weight(weights: Weights, index: number): number {
  return weights[index] ?? 0;
}

/** Estabilidade da primeira revisao: vem direto do peso daquela nota. */
export function initialStability(rating: Rating, weights: Weights = FSRS_WEIGHTS): number {
  return Math.max(weight(weights, rating - 1), 0.1);
}

/** Dificuldade da primeira revisao, presa entre 1 e 10. */
export function initialDifficulty(rating: Rating, weights: Weights = FSRS_WEIGHTS): number {
  const value = weight(weights, 4) - Math.exp(weight(weights, 5) * (rating - 1)) + 1;

  return clamp(value, MIN_DIFFICULTY, MAX_DIFFICULTY);
}

export function initialMemory(rating: Rating, weights: Weights = FSRS_WEIGHTS): MemoryState {
  return {
    stability: initialStability(rating, weights),
    difficulty: initialDifficulty(rating, weights),
  };
}

/**
 * Lembranca: a chance de acertar o assunto depois de `elapsedDays` dias, de 0 a
 * 1. No dia da revisao vale 1 e vai caindo; quando `elapsedDays` iguala a
 * estabilidade, vale 0,9.
 */
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  const days = Math.max(0, elapsedDays);

  return Math.pow(1 + (FACTOR * days) / stability, DECAY);
}

/**
 * Intervalo cru (em dias, com fracao) que deixa a lembranca na retencao alvo.
 * E o contrario de `retrievability`: pedir 95% aproxima a revisao, pedir 80%
 * afasta.
 */
export function intervalForRetention(stability: number, targetRetention: number): number {
  const retention = clamp(targetRetention, 0.5, 0.995);

  return (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
}

/** Intervalo em dias inteiros, nunca menor que 1 dia. */
export function nextInterval(stability: number, targetRetention: number): number {
  const raw = intervalForRetention(stability, targetRetention);

  return clamp(Math.round(raw), MIN_INTERVAL_DAYS, MAX_INTERVAL_DAYS);
}

/**
 * Dificuldade depois de uma revisao. Errar sobe, "fácil" desce, e tudo e
 * puxado de volta para a dificuldade de um assunto fácil (a "reversao a
 * media" do FSRS-5), para um tropeco antigo nao marcar o assunto para sempre.
 */
export function nextDifficulty(
  difficulty: number,
  rating: Rating,
  weights: Weights = FSRS_WEIGHTS,
): number {
  const delta = -weight(weights, 6) * (rating - 3);
  // Amortecimento linear: perto de 10 a dificuldade quase nao sobe mais.
  const damped = difficulty + (delta * (10 - difficulty)) / 9;
  const easy = initialDifficulty(RATING_EASY, weights);
  const reverted = weight(weights, 7) * easy + (1 - weight(weights, 7)) * damped;

  return clamp(reverted, MIN_DIFFICULTY, MAX_DIFFICULTY);
}

/** Estabilidade depois de uma revisao em que a pessoa lembrou (notas 2, 3, 4). */
export function nextStabilityOnRecall(
  state: MemoryState,
  recalled: number,
  rating: Rating,
  weights: Weights = FSRS_WEIGHTS,
): number {
  const hardPenalty = rating === RATING_HARD ? weight(weights, 15) : 1;
  const easyBonus = rating === RATING_EASY ? weight(weights, 16) : 1;

  const growth =
    Math.exp(weight(weights, 8)) *
    (11 - state.difficulty) *
    Math.pow(state.stability, -weight(weights, 9)) *
    (Math.exp(weight(weights, 10) * (1 - recalled)) - 1) *
    hardPenalty *
    easyBonus;

  return state.stability * (1 + growth);
}

/**
 * Estabilidade depois de errar. Nunca sobe: o resultado e no maximo a
 * estabilidade que havia antes.
 */
export function nextStabilityOnLapse(
  state: MemoryState,
  recalled: number,
  weights: Weights = FSRS_WEIGHTS,
): number {
  const value =
    weight(weights, 11) *
    Math.pow(state.difficulty, -weight(weights, 12)) *
    (Math.pow(state.stability + 1, weight(weights, 13)) - 1) *
    Math.exp(weight(weights, 14) * (1 - recalled));

  return Math.min(Math.max(value, 0.1), state.stability);
}

export interface ReviewInput {
  rating: Rating;
  /** Dias desde a revisao anterior. */
  elapsedDays: number;
  weights?: Weights;
}

/** Os dois numeros do assunto depois de uma revisao. */
export function review(state: MemoryState, input: ReviewInput): MemoryState {
  const weights = input.weights ?? FSRS_WEIGHTS;
  const recalled = retrievability(input.elapsedDays, state.stability);
  const difficulty = nextDifficulty(state.difficulty, input.rating, weights);

  const stability =
    input.rating === RATING_AGAIN
      ? nextStabilityOnLapse(state, recalled, weights)
      : nextStabilityOnRecall(state, recalled, input.rating, weights);

  return { stability, difficulty };
}

export interface PlannedReview {
  /** 1 para a primeira revisao, 2 para a seguinte... */
  index: number;
  /** Dias desde a revisao anterior (ou desde hoje, na primeira). */
  intervalDays: number;
  /** Dias desde hoje. */
  afterDays: number;
  /** Meia-noite do dia da revisao, epoch em milissegundos. */
  dueAt: number;
  /** Como o assunto fica depois dessa revisao, se ela correr bem. */
  state: MemoryState;
}

export interface PlanInput {
  /** Instante de agora (o estudo que acabou de acontecer). */
  from: number;
  /** Quantas revisoes planejar. */
  count: number;
  targetRetention?: number;
  /** Nota do estudo que acabou de acontecer. "Bom" por padrao. */
  rating?: Rating;
  /** Estado que o assunto ja tinha, quando nao e a primeira vez. */
  state?: MemoryState;
  weights?: Weights;
}

/**
 * Plano das proximas revisoes, supondo que cada uma seja feita no dia marcado
 * e corra bem (nota "bom").
 *
 * E uma previsao, nao uma promessa: quando a revisao de verdade acontecer, o
 * app recalcula com a nota que a pessoa deu. Serve para mostrar as datas no
 * painel de agendamento e para gravar as primeiras revisoes.
 */
export function planReviews(input: PlanInput): PlannedReview[] {
  const weights = input.weights ?? FSRS_WEIGHTS;
  const retention = input.targetRetention ?? DEFAULT_RETENTION;
  const rating = input.rating ?? RATING_GOOD;

  let state = input.state
    ? review(input.state, { rating, elapsedDays: 0, weights })
    : initialMemory(rating, weights);

  const plan: PlannedReview[] = [];
  let afterDays = 0;

  for (let index = 1; index <= Math.max(0, input.count); index += 1) {
    const intervalDays = nextInterval(state.stability, retention);
    afterDays += intervalDays;

    plan.push({
      index,
      intervalDays,
      afterDays,
      dueAt: shiftDay(input.from, afterDays),
      state,
    });

    // A revisao seguinte parte de como a memoria fica depois desta.
    state = review(state, { rating: RATING_GOOD, elapsedDays: intervalDays, weights });
  }

  return plan;
}
