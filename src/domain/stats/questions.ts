/**
 * Questoes resolvidas numa sessao de estudo: taxa de acerto e conferencia do
 * que o usuario digitou. Funcoes puras, sem React e sem banco.
 *
 * A regra do aproveitamento e uma divisao simples - (acertos / total) * 100 -,
 * mas ela mora aqui por dois motivos: a tela mostra o resultado enquanto a
 * pessoa digita (entao o calculo tem que ser barato e sem efeito nenhum) e o
 * salvamento depende da mesma conferencia, para acertos nunca passarem do
 * total.
 */

/** O que a tela tem em maos: texto cru dos campos e o estado da chave. */
export interface QuestionsDraft {
  /** Conteudo do campo "Total de questoes". */
  total: string;
  /** Conteudo do campo "Acertos". */
  correct: string;
  /** Chave "Exigir registro de acertos" ligada. */
  requireCorrect: boolean;
}

/** Em qual campo o aviso de erro deve aparecer. */
export type QuestionsField = 'total' | 'correct';

export type QuestionsCheck =
  /** Nada preenchido: a sessao e salva sem registro de questoes. */
  | { status: 'empty' }
  | { status: 'error'; field: QuestionsField; message: string }
  | {
      status: 'ok';
      total: number;
      /** null = a pessoa nao informou os acertos (campo opcional). */
      correct: number | null;
      /** Aproveitamento em porcentagem, ou null quando nao da para calcular. */
      rate: number | null;
    };

/**
 * Taxa de acerto em porcentagem: (acertos / total) * 100.
 *
 * Devolve null quando a conta nao existe: sem acertos informados, ou com um
 * total de zero (dividir por zero nao daria um numero util).
 */
export function accuracyRate(correct: number | null, total: number): number | null {
  if (correct === null || total <= 0) return null;
  if (!Number.isFinite(correct) || !Number.isFinite(total)) return null;

  return (correct / total) * 100;
}

/** Porcentagem para a tela, sem casas decimais: "85%". */
export function formatAccuracy(rate: number): string {
  return `${Math.round(rate)}%`;
}

/** Texto do emblema de retorno: "85% de acertos". */
export function accuracyBadge(rate: number): string {
  return `${formatAccuracy(rate)} de acertos`;
}

/** Numero inteiro de 0 para cima, escrito num campo de texto. */
export function parseCount(text: string): number | null {
  const clean = text.trim();
  if (clean === '') return null;
  if (!/^\d+$/.test(clean)) return null;

  const value = Number(clean);
  return Number.isSafeInteger(value) ? value : null;
}

const INVALID_TOTAL = 'Informe o total de questões com um número inteiro.';
const MISSING_TOTAL = 'Informe o total de questões.';
const INVALID_CORRECT = 'Informe os acertos com um número inteiro.';
const MISSING_CORRECT = 'Informe quantas questões você acertou.';
const TOO_MANY_CORRECT = 'Os acertos não podem passar do total de questões.';

/**
 * Confere o que foi digitado e, dando tudo certo, ja devolve os numeros e o
 * aproveitamento. O bloco inteiro e opcional: campos vazios viram `empty`, e a
 * sessao e salva sem registro de questoes.
 */
export function checkQuestions(draft: QuestionsDraft): QuestionsCheck {
  const totalText = draft.total.trim();
  const correctText = draft.correct.trim();

  if (totalText === '' && correctText === '') return { status: 'empty' };

  const total = parseCount(totalText);
  if (total === null) {
    return {
      status: 'error',
      field: 'total',
      message: totalText === '' ? MISSING_TOTAL : INVALID_TOTAL,
    };
  }

  if (correctText === '') {
    if (draft.requireCorrect) {
      return { status: 'error', field: 'correct', message: MISSING_CORRECT };
    }

    return { status: 'ok', total, correct: null, rate: null };
  }

  const correct = parseCount(correctText);
  if (correct === null) {
    return { status: 'error', field: 'correct', message: INVALID_CORRECT };
  }

  if (correct > total) {
    return { status: 'error', field: 'correct', message: TOO_MANY_CORRECT };
  }

  return { status: 'ok', total, correct, rate: accuracyRate(correct, total) };
}
