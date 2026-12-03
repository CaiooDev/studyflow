/**
 * Repositorio das questoes resolvidas.
 *
 * Um registro por sessao: gravar de novo para a mesma sessao atualiza o que ja
 * existe em vez de criar um segundo registro, e salvar com o total vazio apaga
 * (exclusao mole) o registro que havia.
 */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { QuestionLog } from '../domain/types.ts';
import type { QuestionsCheck } from '../domain/stats/questions.ts';

/** Registros ativos de questoes. */
export async function listQuestionLogs(): Promise<QuestionLog[]> {
  const all = await db.questionLogs.toArray();
  return all.filter((log) => log.deletedAt === null);
}

/** O registro de questoes de uma sessao, se houver. */
export async function getQuestionLogBySession(sessionId: string): Promise<QuestionLog | null> {
  const found = await db.questionLogs.where('sessionId').equals(sessionId).toArray();
  return found.find((log) => log.deletedAt === null) ?? null;
}

export interface QuestionLogInput {
  sessionId: string | null;
  subjectId: string | null;
  totalQuestions: number;
  correctQuestions: number | null;
  isCorrectRequired: boolean;
}

/**
 * Grava as questoes de uma sessao. Devolve o id do registro, ou null quando
 * nao ha registro nenhum (nada preenchido, ou registro apagado).
 */
export async function saveQuestionLog(input: QuestionLogInput): Promise<string | null> {
  const timestamp = now();

  return db.transaction('rw', db.questionLogs, async () => {
    const existing = input.sessionId ? await getQuestionLogBySession(input.sessionId) : null;

    if (existing) {
      await db.questionLogs.update(existing.id, {
        subjectId: input.subjectId,
        totalQuestions: input.totalQuestions,
        correctQuestions: input.correctQuestions,
        isCorrectRequired: input.isCorrectRequired,
        updatedAt: timestamp,
      });

      return existing.id;
    }

    const id = createId();
    await db.questionLogs.add({
      id,
      sessionId: input.sessionId,
      subjectId: input.subjectId,
      totalQuestions: input.totalQuestions,
      correctQuestions: input.correctQuestions,
      isCorrectRequired: input.isCorrectRequired,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    });

    return id;
  });
}

export async function deleteQuestionLog(id: string): Promise<void> {
  const timestamp = now();
  await db.questionLogs.update(id, { deletedAt: timestamp, updatedAt: timestamp });
}

/** Apaga o registro de questoes de uma sessao, se existir. */
export async function deleteQuestionLogBySession(sessionId: string): Promise<void> {
  const existing = await getQuestionLogBySession(sessionId);
  if (existing) await deleteQuestionLog(existing.id);
}

/**
 * Grava o que a tela conferiu. Campos vazios (`empty`) apagam o registro que
 * houvesse: e assim que se desfaz um registro de questoes sem um botao so para
 * isso.
 */
export async function applyQuestions(input: {
  sessionId: string;
  subjectId: string | null;
  check: QuestionsCheck;
  isCorrectRequired: boolean;
}): Promise<void> {
  if (input.check.status === 'ok') {
    await saveQuestionLog({
      sessionId: input.sessionId,
      subjectId: input.subjectId,
      totalQuestions: input.check.total,
      correctQuestions: input.check.correct,
      isCorrectRequired: input.isCorrectRequired,
    });
    return;
  }

  if (input.check.status === 'empty') await deleteQuestionLogBySession(input.sessionId);
}
