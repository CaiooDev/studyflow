/**
 * Regras dos campos de horario escritos a mao: `[ HH ] : [ MM ]`.
 *
 * Existem porque o `<input type="time">` abre um mostrador de relogio no
 * celular, e girar um disco para dizer "09:05" e mais trabalhoso do que
 * digitar quatro numeros. Aqui fica so a regra; a tela fica em `ui/TimeField`.
 *
 * Funcoes puras, sem React.
 */

export const MAX_HOUR = 23;
export const MAX_MINUTE = 59;

/** De quanto em quanto os botoes mexem nos minutos. */
export const MINUTE_STEP = 5;

/** Numero com zero a esquerda: 9 vira "09". */
export function padClockPart(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * Inteiro escrito num dos dois campos, ou `null` quando nao serve: vazio,
 * texto, negativo ou acima do maximo da casa (23 para a hora, 59 para o
 * minuto). "09" e "9" valem o mesmo.
 */
export function parseClockPart(text: string, max: number): number | null {
  const clean = text.trim();
  if (!/^\d{1,2}$/.test(clean)) return null;

  const value = Number(clean);

  return value <= max ? value : null;
}

/**
 * Proximo valor de um campo, para os botoes de mais e de menos.
 *
 * Da a volta nas pontas (23 + 1 = 00; 00 - 1 = 59), porque numa fita de
 * horario travar no fim obrigaria a pessoa a apagar e digitar. Com `step`
 * maior que 1, encaixa no multiplo mais proximo no sentido do movimento: 07
 * com passo de 5 vira 10 para cima e 05 para baixo.
 */
export function stepClockPart(value: number, delta: number, max: number, step = 1): number {
  const span = max + 1;
  const aligned =
    step > 1 ? (delta > 0 ? Math.floor(value / step) : Math.ceil(value / step)) * step : value;

  const next = aligned + delta * step;

  return ((next % span) + span) % span;
}

/** Hora e minuto viram "09:05". */
export function composeTime(hour: number, minute: number): string {
  return `${padClockPart(hour)}:${padClockPart(minute)}`;
}

/** "09:05" vira hora e minuto, ou `null` quando o texto nao e um horario. */
export function splitTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const [, hourText = '', minuteText = ''] = match;
  const hour = parseClockPart(hourText, MAX_HOUR);
  const minute = parseClockPart(minuteText, MAX_MINUTE);
  if (hour === null || minute === null) return null;

  return { hour, minute };
}

/** Diz se o texto e um horario guardavel ("HH:mm"). */
export function isClockTime(value: unknown): boolean {
  return typeof value === 'string' && splitTime(value) !== null;
}

/**
 * O que os dois campos juntos dizem, no mesmo formato das questoes.
 *
 * O erro vem com `kind` porque os dois casos pedem tratamento diferente na
 * tela: `range` e um valor impossivel (hora 25) e vale avisar na hora, enquanto
 * `blank` e so um campo ainda vazio - quem apagou a hora para digitar outra nao
 * precisa ver vermelho no meio do caminho.
 */
export type ClockCheck =
  | { status: 'empty' }
  | { status: 'error'; kind: 'blank' | 'range'; field: 'hour' | 'minute'; message: string }
  | { status: 'ok'; value: string; hour: number; minute: number };

/**
 * Confere os dois campos juntos. Os dois vazios e "sem horario", nao erro: o
 * plano do dia aceita tarefa sem hora marcada.
 */
export function checkClock(hourText: string, minuteText: string): ClockCheck {
  const hourBlank = hourText.trim() === '';
  const minuteBlank = minuteText.trim() === '';

  if (hourBlank && minuteBlank) return { status: 'empty' };

  if (hourBlank) {
    return { status: 'error', kind: 'blank', field: 'hour', message: 'Escreva a hora.' };
  }

  const hour = parseClockPart(hourText, MAX_HOUR);
  if (hour === null) {
    return {
      status: 'error',
      kind: 'range',
      field: 'hour',
      message: `A hora vai de 00 a ${MAX_HOUR}.`,
    };
  }

  if (minuteBlank) {
    return { status: 'error', kind: 'blank', field: 'minute', message: 'Escreva os minutos.' };
  }

  const minute = parseClockPart(minuteText, MAX_MINUTE);
  if (minute === null) {
    return {
      status: 'error',
      kind: 'range',
      field: 'minute',
      message: `Os minutos vão de 00 a ${MAX_MINUTE}.`,
    };
  }

  return { status: 'ok', value: composeTime(hour, minute), hour, minute };
}
