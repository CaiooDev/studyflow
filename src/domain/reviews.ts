/**
 * Regras das revisoes espacadas que nao sao a matematica do FSRS (essa fica em
 * `domain/fsrs`): o tempo estimado por revisao e a montagem do plano do dia.
 * Funcoes puras, sem React e sem banco.
 */

/** Minutos sugeridos por revisao, quando a pessoa nao mexe no campo. */
export const DEFAULT_ESTIMATED_MINUTES = 20;

export const MIN_ESTIMATED_MINUTES = 1;
/** 10 h e um limite generoso: acima disso e erro de digitacao. */
export const MAX_ESTIMATED_MINUTES = 600;

/** Inteiro de minutos escrito num campo de texto, ou null se nao der. */
export function parseEstimatedMinutes(text: string): number | null {
  const clean = text.trim();
  if (!/^\d+$/.test(clean)) return null;

  const value = Number(clean);
  if (!Number.isSafeInteger(value)) return null;
  if (value < MIN_ESTIMATED_MINUTES || value > MAX_ESTIMATED_MINUTES) return null;

  return value;
}

/** Aviso para a tela, ou null quando o valor serve. */
export function validateEstimatedMinutes(text: string): string | null {
  if (text.trim() === '') return 'Informe quantos minutos cada revisão deve levar.';
  if (parseEstimatedMinutes(text) === null) {
    return `Use um número inteiro de ${MIN_ESTIMATED_MINUTES} a ${MAX_ESTIMATED_MINUTES} minutos.`;
  }

  return null;
}

/** Retencao alvo em texto: 0.9 vira "90%". */
export function formatRetention(retention: number): string {
  return `${Math.round(retention * 100)}%`;
}
