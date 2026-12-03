/**
 * Estado dos campos de questoes resolvidas, compartilhado pelas duas telas que
 * mostram o bloco (ao finalizar o cronometro e ao registrar uma sessao a mao).
 *
 * A conferencia vem de `domain/stats/questions.ts` e roda a cada letra
 * digitada, entao o aproveitamento e o aviso de erro aparecem na hora.
 */
import { useState } from 'react';
import { checkQuestions } from '../../domain/stats/questions.ts';
import type { QuestionsCheck, QuestionsField } from '../../domain/stats/questions.ts';
import { readFlag, writeFlag } from '../../app/storage.ts';

/**
 * A chave "exigir registro de acertos" e uma preferencia do aparelho: fica no
 * `localStorage`, como o tema, para a pessoa nao ter que religar a cada sessao.
 */
export const REQUIRE_CORRECT_KEY = 'studyflow.requireCorrectQuestions';

export interface QuestionsState {
  total: string;
  correct: string;
  requireCorrect: boolean;
  /** Resultado da conferencia com o que esta digitado agora. */
  check: QuestionsCheck;
  setTotal: (value: string) => void;
  setCorrect: (value: string) => void;
  setRequireCorrect: (value: boolean) => void;
  /** Erro a mostrar num campo, ou null. */
  errorFor: (field: QuestionsField) => string | null;
  /** Chamar quando o salvamento foi barrado: destrava os avisos que faltam. */
  reveal: () => void;
}

export interface QuestionsInitial {
  total?: number;
  correct?: number | null;
  requireCorrect?: boolean;
}

function text(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

export function useQuestions(initial: QuestionsInitial = {}): QuestionsState {
  const [total, setTotal] = useState(() => text(initial.total));
  const [correct, setCorrect] = useState(() => text(initial.correct));
  const [requireCorrect, setRequire] = useState(
    () => initial.requireCorrect ?? readFlag(REQUIRE_CORRECT_KEY),
  );
  /** Vira true quando a pessoa tenta salvar com algo errado. */
  const [revealed, setRevealed] = useState(false);

  const check = checkQuestions({ total, correct, requireCorrect });

  function setRequireCorrect(value: boolean) {
    setRequire(value);
    writeFlag(REQUIRE_CORRECT_KEY, value);
  }

  /*
   * Campo vazio so reclama depois de uma tentativa de salvar - cobrar algo que
   * a pessoa ainda nem comecou a escrever seria grosseiro. Numero errado (como
   * acertos maiores que o total) aparece na hora, porque ja da o que corrigir.
   */
  function errorFor(field: QuestionsField): string | null {
    if (check.status !== 'error' || check.field !== field) return null;

    const value = field === 'total' ? total : correct;
    if (value.trim() === '' && !revealed) return null;

    return check.message;
  }

  return {
    total,
    correct,
    requireCorrect,
    check,
    setTotal,
    setCorrect,
    setRequireCorrect,
    errorFor,
    reveal: () => setRevealed(true),
  };
}
