/**
 * Importar e exportar cartoes no formato de "Notas em texto simples" do Anki:
 * `frente<TAB>verso`, com uma terceira coluna opcional para o nome da materia.
 *
 * O arquivo vem de fora do app, entao nada aqui confia no conteudo: linha torta
 * e descartada e contada, nunca remendada - a mesma postura dos leitores do
 * backup (`domain/records.ts`).
 *
 * Sobre o `<br>`: o Anki guarda o texto como HTML, e a quebra de linha de lá
 * chega como `<br>`. Na importacao ela volta a ser quebra de linha de verdade,
 * e na exportacao o caminho inverso - inclusive os `&amp;` e companhia, senao
 * um cartao sobre "A & B" voltaria do Anki escrito "A &amp; B".
 */
import { cardKey, normalizeCardText } from './text.ts';

/** Cabecalho que o Anki entende, escrito na exportacao. */
export const TSV_HEADER_LINES = ['#separator:tab', '#html:true'] as const;

export interface TsvRow {
  front: string;
  back: string;
  /** Nome da materia da terceira coluna, ou null quando ela esta vazia. */
  subjectName: string | null;
}

export interface TsvParseResult {
  rows: TsvRow[];
  /** Linhas jogadas fora por nao ter frente e verso. */
  skipped: number;
}

/** Do HTML do Anki para texto simples. */
export function htmlToText(value: string): string {
  return (
    value
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      // O `&amp;` vem por ultimo: antes dele, "&amp;lt;" viraria "<".
      .replace(/&amp;/g, '&')
  );
}

/**
 * De texto simples para o HTML do Anki. O TAB vira espaco: ele e o que separa
 * as colunas, entao um TAB dentro do texto partiria a propria linha em duas.
 */
export function textToHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\t/g, ' ')
    .replace(/\n/g, '<br>');
}

/** Le o arquivo escolhido pela pessoa. */
export function parseTsv(text: string): TsvParseResult {
  const rows: TsvRow[] = [];
  let skipped = 0;

  for (const line of text.split(/\r\n?|\n/)) {
    // Linha vazia e cabecalho (`#separator:tab`, `#html:true`) nao sao erro:
    // eles simplesmente nao sao cartoes.
    if (line.trim() === '' || line.startsWith('#')) continue;

    const columns = line.split('\t');
    const front = normalizeCardText(htmlToText(columns[0] ?? ''));
    const back = normalizeCardText(htmlToText(columns[1] ?? ''));

    if (front === '' || back === '') {
      skipped += 1;
      continue;
    }

    const name = (columns[2] ?? '').trim();
    rows.push({ front, back, subjectName: name === '' ? null : name });
  }

  return { rows, skipped };
}

/** Nome do arquivo baixado: "studyflow-cartoes-2026-12-08.tsv". */
export function cardsFileName(exportedAt: number): string {
  const date = new Date(exportedAt);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `studyflow-cartoes-${date.getFullYear()}-${month}-${day}.tsv`;
}

/** O que a exportacao precisa saber de um cartao. */
export interface TsvExportCard {
  subjectId: string | null;
  front: string;
  back: string;
  createdAt: number;
  deletedAt: number | null;
}

/**
 * Monta o arquivo. Sai agrupado por materia e, dentro dela, na ordem em que os
 * cartoes foram criados - ler o arquivo depois fica possivel.
 */
export function toTsv(
  cards: readonly TsvExportCard[],
  subjectNames: ReadonlyMap<string, string>,
): string {
  const active = cards.filter((card) => card.deletedAt === null);

  const named = active.map((card) => ({
    card,
    name: card.subjectId === null ? '' : (subjectNames.get(card.subjectId) ?? ''),
  }));

  named.sort(
    (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.card.createdAt - b.card.createdAt,
  );

  const lines = named.map(({ card, name }) =>
    [textToHtml(card.front), textToHtml(card.back), textToHtml(name)].join('\t'),
  );

  return [...TSV_HEADER_LINES, ...lines].join('\n') + '\n';
}

/** Nome de materia comparado sem acentuacao de maiusculas e sem espacos extra. */
export function subjectNameKey(name: string): string {
  return name.trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
}

export interface PlanSubject {
  id: string;
  name: string;
  deletedAt: number | null;
}

/**
 * Materias citadas no arquivo que ainda nao existem, na grafia em que
 * aparecem. A comparacao ignora maiusculas e minusculas: "calculo I" no arquivo
 * encontra a materia "Cálculo I"... desde que o acento seja o mesmo - acento e
 * letra diferente, e adivinhar isso criaria uma materia parecida sem avisar.
 */
export function missingSubjectNames(
  rows: readonly TsvRow[],
  subjects: readonly PlanSubject[],
): string[] {
  const known = new Set(
    subjects.filter((s) => s.deletedAt === null).map((s) => subjectNameKey(s.name)),
  );

  const missing: string[] = [];

  for (const row of rows) {
    if (row.subjectName === null) continue;

    const key = subjectNameKey(row.subjectName);
    if (known.has(key)) continue;

    known.add(key);
    missing.push(row.subjectName.trim());
  }

  return missing;
}

/** O que o plano precisa saber de um cartao que ja esta no aparelho. */
export interface PlanCard {
  id: string;
  subjectId: string | null;
  front: string;
  back: string;
  deletedAt: number | null;
}

export interface TsvCreate {
  subjectId: string | null;
  front: string;
  back: string;
}

export interface TsvUpdate {
  id: string;
  back: string;
}

export interface TsvImportPlan {
  created: TsvCreate[];
  updated: TsvUpdate[];
  /** Linhas que repetiam outra linha do mesmo arquivo. */
  duplicates: number;
  /** Cartoes que ja existiam exatamente assim: nada a fazer. */
  unchanged: number;
  /** Linhas cuja materia nao existe no aparelho. */
  unresolved: number;
}

type Decision =
  | { kind: 'create'; subjectId: string | null; front: string; back: string }
  | { kind: 'existing'; id: string; back: string; originalBack: string };

export interface TsvPlanInput {
  rows: readonly TsvRow[];
  /** Cartoes que ja estao no aparelho. */
  cards: readonly PlanCard[];
  /** Materias do aparelho, com as que acabaram de ser criadas. */
  subjects: readonly PlanSubject[];
}

/**
 * Decide, linha por linha, o que a importacao vai fazer - sem tocar no banco.
 *
 * A deduplicacao e por frente, dentro da mesma materia: achando um cartao ativo
 * com a mesma frente, so o verso e a data de alteracao mudam, e **o estado do
 * FSRS fica intacto**. E o que permite reimportar o glossario inteiro depois de
 * corrigir uma resposta sem perder meses de revisao.
 *
 * Linha repetida dentro do proprio arquivo nao cria dois cartoes: vale a
 * ultima, que e o que o Anki faz.
 */
export function planTsvImport(input: TsvPlanInput): TsvImportPlan {
  const subjectIdByKey = new Map<string, string>();
  for (const subject of input.subjects) {
    if (subject.deletedAt !== null) continue;
    const key = subjectNameKey(subject.name);
    if (!subjectIdByKey.has(key)) subjectIdByKey.set(key, subject.id);
  }

  const existing = new Map<string, PlanCard>();
  for (const card of input.cards) {
    if (card.deletedAt !== null) continue;
    const key = cardKey(card.subjectId, card.front);
    if (!existing.has(key)) existing.set(key, card);
  }

  const decisions = new Map<string, Decision>();
  let duplicates = 0;
  let unresolved = 0;

  for (const row of input.rows) {
    let subjectId: string | null = null;

    if (row.subjectName !== null) {
      const found = subjectIdByKey.get(subjectNameKey(row.subjectName));
      if (found === undefined) {
        unresolved += 1;
        continue;
      }
      subjectId = found;
    }

    const key = cardKey(subjectId, row.front);
    const decided = decisions.get(key);

    if (decided) {
      // Mesma frente de novo no arquivo: vale o ultimo verso.
      decided.back = row.back;
      duplicates += 1;
      continue;
    }

    const match = existing.get(key);

    decisions.set(
      key,
      match
        ? { kind: 'existing', id: match.id, back: row.back, originalBack: match.back }
        : { kind: 'create', subjectId, front: row.front, back: row.back },
    );
  }

  const created: TsvCreate[] = [];
  const updated: TsvUpdate[] = [];
  let unchanged = 0;

  for (const decision of decisions.values()) {
    if (decision.kind === 'create') {
      created.push({
        subjectId: decision.subjectId,
        front: decision.front,
        back: decision.back,
      });
      continue;
    }

    if (decision.back === decision.originalBack) unchanged += 1;
    else updated.push({ id: decision.id, back: decision.back });
  }

  return { created, updated, duplicates, unchanged, unresolved };
}
