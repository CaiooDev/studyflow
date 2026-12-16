/**
 * Regras do temporizador (contagem regressiva): a duracao escolhida antes de
 * comecar.
 *
 * So de escolher numero: a contagem em si e a mesma do cronometro, em
 * `domain/timer.ts`, e sai dos instantes gravados. Aqui nao ha relogio nenhum.
 */
import { HOUR_MS, MINUTE_MS, SECOND_MS } from './time.ts';

/** Duracoes de um toque so. A de 25 min e a do Pomodoro. */
export const DURATION_PRESETS_MS: readonly number[] = [
  5 * MINUTE_MS,
  10 * MINUTE_MS,
  15 * MINUTE_MS,
  25 * MINUTE_MS,
  30 * MINUTE_MS,
  45 * MINUTE_MS,
  50 * MINUTE_MS,
  HOUR_MS,
];

export const DEFAULT_DURATION_MS = 25 * MINUTE_MS;

/** Menos de um minuto nao e sessao de estudo; mais de 12 h nao e de verdade. */
export const MIN_DURATION_MS = MINUTE_MS;
export const MAX_DURATION_MS = 12 * HOUR_MS;

export type DurationUnit = 'hours' | 'minutes' | 'seconds';

export interface DurationParts {
  hours: number;
  minutes: number;
  seconds: number;
}

/** Quanto cada botao de menos e de mais anda, por campo. */
export const UNIT_STEP: Record<DurationUnit, number> = {
  hours: 1,
  minutes: 5,
  seconds: 10,
};

/** Maior valor de cada campo. As horas param no limite total de 12 h. */
export const UNIT_MAX: Record<DurationUnit, number> = {
  hours: MAX_DURATION_MS / HOUR_MS,
  minutes: 59,
  seconds: 59,
};

function clampPart(unit: DurationUnit, value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(UNIT_MAX[unit], Math.max(0, Math.floor(value)));
}

/** Deixa a duracao dentro dos limites e em segundos inteiros. */
export function clampDuration(ms: number): number {
  if (!Number.isFinite(ms)) return DEFAULT_DURATION_MS;

  const whole = Math.floor(ms / SECOND_MS) * SECOND_MS;

  return Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, whole));
}

/** Duracao valida para comecar: nem curta nem absurda demais. */
export function isValidDuration(ms: number): boolean {
  return Number.isFinite(ms) && ms >= MIN_DURATION_MS && ms <= MAX_DURATION_MS;
}

/** Quebra a duracao nos tres campos da tela. */
export function durationParts(ms: number): DurationParts {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / SECOND_MS)) : 0;

  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/**
 * Junta os tres campos de volta. **Nao** aperta nos limites de proposito: quem
 * esta digitando pode passar por 0 segundos no caminho, e e a tela que decide
 * quando a duracao ja da para comecar (`isValidDuration`).
 */
export function partsToMs(parts: DurationParts): number {
  const hours = clampPart('hours', parts.hours);
  const minutes = clampPart('minutes', parts.minutes);
  const seconds = clampPart('seconds', parts.seconds);

  return (hours * 3600 + minutes * 60 + seconds) * SECOND_MS;
}

/** Escreve um valor num campo, sem deixar sair da faixa dele. */
export function setPart(parts: DurationParts, unit: DurationUnit, value: number): DurationParts {
  return { ...parts, [unit]: clampPart(unit, value) };
}

/**
 * Anda um campo para cima ou para baixo.
 *
 * O passo e um multiplo redondo (5 min, 10 s), entao 23 min com "+" vira 25, e
 * nao 28: o botao encaixa na grade em vez de so somar. Nao ha volta ao outro
 * extremo - chegou ao fim, para.
 */
export function stepPart(
  parts: DurationParts,
  unit: DurationUnit,
  direction: 1 | -1,
): DurationParts {
  const step = UNIT_STEP[unit];
  const current = clampPart(unit, parts[unit]);

  const next =
    direction === 1
      ? (Math.floor(current / step) + 1) * step
      : Math.ceil(current / step) * step - step;

  return setPart(parts, unit, next);
}

/** Nome curto de uma duracao, para os atalhos: "25 min", "1 h", "1 h 30". */
export function formatPresetLabel(ms: number): string {
  const { hours, minutes } = durationParts(ms);

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;

  return `${hours} h ${minutes}`;
}

/** Leitura desconfiada da duracao guardada no aparelho. */
export function readDuration(raw: string | null): number {
  if (raw === null) return DEFAULT_DURATION_MS;

  const value = Number(raw);

  return isValidDuration(value) ? clampDuration(value) : DEFAULT_DURATION_MS;
}

/**
 * Quanto tempo depois do zero o bipe ainda vale a pena.
 *
 * A tela se redesenha duas vezes por segundo, entao o zero e percebido quase na
 * hora; esta folga so cobre um desenho mais lento.
 */
export const ALARM_GRACE_MS = 5 * SECOND_MS;

/**
 * Se o bipe de fim deve tocar agora.
 *
 * Tres condicoes, e cada uma evita um incomodo diferente:
 *
 * - **`visible`**: nada roda em segundo plano no iPhone, e o som sairia tarde.
 * - **`sinceFinishedMs` dentro da folga**: voltar ao app meia hora depois faz o
 *   zero ser *percebido* naquele instante, mas apitar ali so assustaria - o fim
 *   ja passou, e quem chegou esta olhando para a tela.
 * - **`alreadyPlayed`**: impede o bipe de repetir a cada redesenho.
 */
export function shouldPlayAlarm(input: {
  finished: boolean;
  visible: boolean;
  enabled: boolean;
  alreadyPlayed: boolean;
  /** Ha quanto tempo o temporizador zerou. */
  sinceFinishedMs: number;
}): boolean {
  if (!input.finished || !input.visible || !input.enabled || input.alreadyPlayed) return false;

  return input.sinceFinishedMs >= 0 && input.sinceFinishedMs <= ALARM_GRACE_MS;
}
