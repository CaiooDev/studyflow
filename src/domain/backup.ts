/**
 * Backup em arquivo JSON: exportar, ler e juntar com o que ja existe.
 *
 * Duas coisas moram aqui de proposito. A primeira e que o texto de um arquivo
 * escolhido pelo usuario vem de fora do app: nada e confiado, todo registro e
 * conferido campo por campo antes de chegar perto do banco. A segunda e a
 * regra de juntar: ganha o registro alterado por ultimo (`updatedAt` maior).
 * E a mesma regra que a sincronizacao da v2 vai usar, entao ela ja nasce aqui,
 * pura e testada.
 */
import type {
  Card,
  Deck,
  Lesson,
  QuestionLog,
  ReviewLog,
  ScheduledReview,
  StudySession,
  Subject,
} from './types.ts';
import {
  asCard,
  asDeck,
  asLesson,
  asQuestionLog,
  asReviewLog,
  asScheduledReview,
  asSession,
  asSubject,
  asNumber,
  asText,
  isObject,
  readList,
} from './records.ts';

import { ORPHAN_DECK_ID } from './decks.ts';

export const BACKUP_APP = 'studyflow';

/** Versao do formato do arquivo. Sobe se o formato mudar de um jeito quebrado. */
export const BACKUP_FORMAT = 1;

export interface BackupData {
  subjects: Subject[];
  lessons: Lesson[];
  sessions: StudySession[];
  /**
   * Questoes resolvidas. Chegou depois do formato 1, entao um arquivo antigo
   * simplesmente nao tem essa lista - e ler isso como "nenhuma questao" esta
   * certo, por isso o numero do formato nao precisou subir.
   */
  questionLogs: QuestionLog[];
  /** Revisoes espacadas. Tambem chegou depois do formato 1. */
  scheduledReviews: ScheduledReview[];
  /**
   * Baralhos. Chegaram depois dos cartoes: um arquivo anterior a eles nao tem
   * essa lista, e os cartoes dele vem sem baralho - e por isso que a leitura
   * precisa saber para onde mandar os cartoes orfaos (ver `parseBackup`).
   */
  decks: Deck[];
  /** Cartoes de memorizacao. Chegaram na Etapa 4.5, pelo mesmo caminho. */
  cards: Card[];
  /**
   * Historico de respostas dos cartoes. Como ele so cresce e nunca muda,
   * juntar por `id` e exatamente nao duplicar: reimportar o mesmo arquivo nao
   * cria uma segunda copia de resposta nenhuma.
   */
  reviewLogs: ReviewLog[];
}

export interface BackupFile {
  app: string;
  format: number;
  /** Quando o arquivo foi gerado (epoch em milissegundos). */
  exportedAt: number;
  /** Versao do app que gerou o arquivo, so para quem for ler. */
  appVersion: string;
  data: BackupData;
}

export function buildBackup(
  data: BackupData,
  meta: { exportedAt: number; appVersion: string },
): BackupFile {
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: meta.exportedAt,
    appVersion: meta.appVersion,
    data,
  };
}

/** Nome do arquivo baixado: "studyflow-2026-12-03.json". */
export function backupFileName(exportedAt: number): string {
  const date = new Date(exportedAt);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `studyflow-${date.getFullYear()}-${month}-${day}.json`;
}

export interface BackupParsed {
  file: BackupFile;
  /** Registros jogados fora por estarem fora do formato. */
  skipped: number;
}

export type BackupParseResult = { ok: true; parsed: BackupParsed } | { ok: false; error: string };

const NOT_A_BACKUP = 'Esse arquivo não parece um backup do StudyFlow.';

/**
 * Le o texto de um arquivo escolhido pelo usuario.
 *
 * Os cartoes de um arquivo feito antes de os baralhos existirem chegam sem
 * baralho, e saem daqui carimbados com `ORPHAN_DECK_ID`: esta funcao e pura e
 * roda antes de a pessoa confirmar, entao ela nao pode criar baralho nenhum.
 * Quem grava (`db/backup.ts`) troca o carimbo pelo "Geral".
 */
export function parseBackup(
  text: string,
  fallbackDeckId: string = ORPHAN_DECK_ID,
): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Esse arquivo não é um JSON válido.' };
  }

  if (!isObject(raw) || raw.app !== BACKUP_APP) return { ok: false, error: NOT_A_BACKUP };

  const format = asNumber(raw.format);
  if (format === null) return { ok: false, error: NOT_A_BACKUP };
  if (format > BACKUP_FORMAT) {
    return { ok: false, error: 'Esse backup foi feito por uma versão mais nova do app.' };
  }

  if (!isObject(raw.data)) return { ok: false, error: NOT_A_BACKUP };

  const subjects = readList(raw.data.subjects, asSubject);
  const lessons = readList(raw.data.lessons, asLesson);
  const sessions = readList(raw.data.sessions, asSession);
  const questionLogs = readList(raw.data.questionLogs, asQuestionLog);
  const scheduledReviews = readList(raw.data.scheduledReviews, asScheduledReview);
  const decks = readList(raw.data.decks, asDeck);
  const cards = readList(raw.data.cards, (item) => asCard(item, fallbackDeckId));
  const reviewLogs = readList(raw.data.reviewLogs, asReviewLog);

  return {
    ok: true,
    parsed: {
      file: {
        app: BACKUP_APP,
        format,
        exportedAt: asNumber(raw.exportedAt) ?? 0,
        appVersion: asText(raw.appVersion) ?? '',
        data: {
          subjects: subjects.items,
          lessons: lessons.items,
          sessions: sessions.items,
          questionLogs: questionLogs.items,
          scheduledReviews: scheduledReviews.items,
          decks: decks.items,
          cards: cards.items,
          reviewLogs: reviewLogs.items,
        },
      },
      skipped:
        subjects.skipped +
        lessons.skipped +
        sessions.skipped +
        questionLogs.skipped +
        scheduledReviews.skipped +
        decks.skipped +
        cards.skipped +
        reviewLogs.skipped,
    },
  };
}
