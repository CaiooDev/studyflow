/**
 * O agendamento dos cartoes: a unica parte do app que fala com o `ts-fsrs`.
 *
 * Tudo entra e sai no formato do StudyFlow - datas em epoch de milissegundos e
 * notas de 1 a 4 -, e a biblioteca fica atras desta parede. Se um dia ela for
 * trocada, e este arquivo que muda.
 *
 * Tres escolhas de configuracao que mudam o comportamento, e por que:
 *
 * 1. `enable_short_term: false`. Ligado, o cartao novo volta "em 1 minuto" e o
 *    vencimento passa a ser um horario dentro do dia. O StudyFlow e todo por
 *    dia de calendario ("12 cartoes para hoje"), entao o intervalo minimo aqui
 *    e 1 dia - e revisar de novo no mesmo dia e papel da fila da sessao, que
 *    devolve para o fim o cartao errado.
 *
 * 2. `enable_fuzz: true`. O FSRS embaralha de proposito os intervalos longos,
 *    alguns por cento para cada lado. Sem isso, 90 cartoes importados de uma
 *    vez e respondidos na mesma sessao venceriam todos no mesmo dia, para
 *    sempre. O embaralhamento **nao** e sorteio: ele vem de uma semente, e a
 *    semente aqui e o id do cartao (`StrategyMode.SEED`), entao o mesmo cartao
 *    no mesmo estado sempre cai na mesma data - e dois cartoes respondidos no
 *    mesmo instante caem em datas diferentes, que e o que se quer.
 *
 * 3. `maximum_interval: 36500`. Cem anos; o padrao da biblioteca.
 */
import { createEmptyCard, fsrs, GenSeedStrategyWithCardId, Rating, StrategyMode } from 'ts-fsrs';
import type { Card as FsrsCard, CardInput, Grade, IFSRS } from 'ts-fsrs';
import type { CardRating, CardState, FsrsState } from '../types.ts';
import { CARD_NEW } from '../types.ts';
import { daysBetween, formatRelativeDay } from '../time.ts';
import { clampRetention, DEFAULT_CARD_RETENTION } from './settings.ts';

/** Nome do campo que leva o id do cartao para dentro da biblioteca. */
const SEED_FIELD = 'cid';

/** Teto do intervalo, em dias. */
export const MAX_CARD_INTERVAL_DAYS = 36500;

/**
 * Um agendador por retencao alvo. Guardar os poucos que existem evita montar o
 * objeto a cada toque de botao, e eles nao guardam nada entre chamadas.
 */
const schedulers = new Map<number, IFSRS>();

function scheduler(targetRetention: number): IFSRS {
  const retention = clampRetention(targetRetention);
  const existing = schedulers.get(retention);
  if (existing) return existing;

  const created = fsrs({
    request_retention: retention,
    maximum_interval: MAX_CARD_INTERVAL_DAYS,
    enable_fuzz: true,
    enable_short_term: false,
  }).useStrategy(StrategyMode.SEED, GenSeedStrategyWithCardId(SEED_FIELD));

  schedulers.set(retention, created);
  return created;
}

/** As notas do app traduzidas para as da biblioteca. */
const GRADES: Record<CardRating, Grade> = {
  1: Rating.Again,
  2: Rating.Hard,
  3: Rating.Good,
  4: Rating.Easy,
};

/** Estado de um cartao que acabou de ser criado: vence na hora. */
export function newCardState(now: number): FsrsState {
  return fromFsrsCard(createEmptyCard(new Date(now)));
}

/** Do formato da biblioteca para o do app. */
export function fromFsrsCard(card: FsrsCard): FsrsState {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.getTime() : null,
  };
}

/** Do formato do app para o da biblioteca, levando o id junto (a semente). */
function toFsrsInput(id: string, state: FsrsState): CardInput {
  const input: CardInput & Record<typeof SEED_FIELD, string> = {
    due: state.due,
    stability: state.stability,
    difficulty: state.difficulty,
    elapsed_days: state.elapsed_days,
    scheduled_days: state.scheduled_days,
    learning_steps: state.learning_steps,
    reps: state.reps,
    lapses: state.lapses,
    state: state.state,
    last_review: state.last_review,
    [SEED_FIELD]: id,
  };

  return input;
}

/** O que o registro de revisao guarda: a nota e o estado de antes. */
export interface ReviewEntry {
  rating: CardRating;
  reviewedAt: number;
  state: CardState;
  due: number;
  stability: number;
  difficulty: number;
  /** Dias de verdade entre a revisao anterior e esta. */
  elapsed_days: number;
  /** Intervalo que a revisao anterior havia marcado. */
  scheduled_days: number;
}

export interface GradeResult {
  /** Como o cartao fica depois da resposta. */
  next: FsrsState;
  /** O que gravar no historico, so de acrescentar. */
  entry: ReviewEntry;
}

export interface GradeInput {
  /** Id do cartao: e dele que sai a semente do embaralhamento. */
  id: string;
  state: FsrsState;
  rating: CardRating;
  /** Instante da resposta. */
  now: number;
  targetRetention?: number;
}

/** Responde um cartao: devolve o novo estado e a linha do historico. */
export function gradeCard(input: GradeInput): GradeResult {
  const engine = scheduler(input.targetRetention ?? DEFAULT_CARD_RETENTION);
  const result = engine.next(
    toFsrsInput(input.id, input.state),
    new Date(input.now),
    GRADES[input.rating],
  );

  return {
    next: fromFsrsCard(result.card),
    entry: {
      rating: input.rating,
      reviewedAt: input.now,
      // Os campos de estado do log sao os de **antes** da resposta: e o que
      // permite refazer a conta algum dia sem adivinhar nada.
      state: result.log.state,
      due: result.log.due.getTime(),
      stability: result.log.stability,
      difficulty: result.log.difficulty,
      elapsed_days: result.log.elapsed_days,
      scheduled_days: result.log.scheduled_days,
    },
  };
}

export interface CardForecast {
  rating: CardRating;
  /** Em quantos dias o cartao volta, se a resposta for esta. */
  intervalDays: number;
  /** Quando o cartao volta, epoch em milissegundos. */
  dueAt: number;
}

export interface ForecastInput {
  id: string;
  state: FsrsState;
  now: number;
  targetRetention?: number;
}

/**
 * O que cada botao vai fazer, para a tela mostrar antes de a pessoa escolher.
 *
 * Sai da mesma conta que a resposta de verdade (a biblioteca calcula as quatro
 * notas de uma vez), entao a data prometida no botao e a data gravada.
 */
export function forecastCard(input: ForecastInput): CardForecast[] {
  const engine = scheduler(input.targetRetention ?? DEFAULT_CARD_RETENTION);
  const preview = engine.repeat(toFsrsInput(input.id, input.state), new Date(input.now));

  return ([1, 2, 3, 4] as CardRating[]).map((rating) => {
    const item = preview[GRADES[rating]];

    return {
      rating,
      intervalDays: item.card.scheduled_days,
      dueAt: item.card.due.getTime(),
    };
  });
}

/** O intervalo escrito curto, para caber no botao: "3 dias", "2 meses". */
export function formatIntervalDays(days: number): string {
  const value = Math.max(1, Math.round(days));

  if (value === 1) return '1 dia';
  if (value < 30) return `${value} dias`;

  if (value < 365) {
    const months = Math.round(value / 30);
    return months === 1 ? '1 mês' : `${months} meses`;
  }

  const years = Math.round(value / 365);
  return years === 1 ? '1 ano' : `${years} anos`;
}

/**
 * Quando o cartao volta, em texto curto para a lista: "Novo", "Vencido",
 * "Volta amanhã", "Volta em 12 dias".
 */
export function describeDue(
  card: Pick<FsrsState, 'state' | 'due'> & { suspendedAt?: number | null },
  now: number,
): string {
  // Suspenso vence coisa nenhuma: ele esta fora da fila ate ser reativado.
  if (card.suspendedAt != null) return 'Suspenso';
  if (card.state === CARD_NEW) return 'Novo';

  const days = daysBetween(now, card.due);
  // Vencido hoje tambem e "vencido": ele esta na fila de agora.
  if (days <= 0) return 'Vencido';

  return `Volta ${formatRelativeDay(days)}`;
}
