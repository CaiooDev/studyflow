/**
 * Importar e exportar cartoes no formato de "Notas em texto simples" do Anki:
 * `frente<TAB>verso`, com uma terceira coluna opcional para o nome da materia.
 *
 * **Multipla escolha.** O Anki nao tem esse tipo de nota, entao o formato e
 * nosso, e foi escolhido para caber na mesma tabela e para ser facil de pedir a
 * um gerador de texto: as alternativas vao na coluna do verso, separadas por
 * `|`, com um `*` na correta. Uma quarta coluna, opcional, leva a explicacao.
 *
 *     Pergunta<TAB>*Certa|Errada|Errada<TAB>Materia<TAB>Explicacao
 *
 * Uma linha so e lida como multipla escolha quando tem pelo menos duas partes
 * separadas por `|` **e** uma delas comeca com `*`. Sem a marca, o `|` e so um
 * caractere no meio do verso, como sempre foi. Alternativa que comeca com um
 * asterisco de verdade e escrita `\*`.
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
import {
  buildChoices,
  choiceBack,
  choiceId,
  keepsChoiceOrder,
  MAX_CHOICES,
  MIN_CHOICES,
} from './choice.ts';
import { cardKey, normalizeCardText } from './text.ts';
import type { CardChoice, CardKind } from '../types.ts';

/** Cabecalho que o Anki entende, escrito na exportacao. */
export const TSV_HEADER_LINES = ['#separator:tab', '#html:true'] as const;

/** O que separa as alternativas na coluna do verso. */
export const CHOICE_SEPARATOR = '|';

/** A marca da alternativa correta. */
export const CORRECT_MARK = '*';

/** A marca escapada: um asterisco de verdade no comeco da alternativa. */
const ESCAPED_MARK = '\\*';

export interface TsvRow {
  front: string;
  /** No cartao de multipla escolha, o texto da alternativa correta. */
  back: string;
  /** Nome da materia da terceira coluna, ou null quando ela esta vazia. */
  subjectName: string | null;
  kind: CardKind;
  choices: CardChoice[];
  correctChoiceId: string | null;
  shuffleChoices: boolean;
  explanation: string;
}

/**
 * O que a coluna do verso continha.
 *
 * `none` e o verso comum - inclusive o que tem `|` no meio, porque sem a marca
 * de correta nao ha escolha nenhuma ali. `invalid` e a linha que **quis** ser
 * multipla escolha e nao deu: ela e descartada e contada, nunca remendada.
 */
export type ChoiceColumn =
  | { kind: 'none' }
  | { kind: 'invalid' }
  | { kind: 'choice'; texts: string[]; correctIndex: number };

/** Le a coluna do verso procurando alternativas. */
export function parseChoiceField(value: string): ChoiceColumn {
  const parts = value.split(CHOICE_SEPARATOR);
  if (parts.length < 2) return { kind: 'none' };

  const texts: string[] = [];
  let correctIndex = -1;

  parts.forEach((part, index) => {
    const text = part.trim();

    if (text.startsWith(ESCAPED_MARK)) {
      texts.push(text.slice(1));
      return;
    }

    if (text.startsWith(CORRECT_MARK)) {
      if (correctIndex === -1) correctIndex = index;
      texts.push(text.slice(CORRECT_MARK.length).trim());
      return;
    }

    texts.push(text);
  });

  // Nenhuma marca: o `|` e so um caractere do verso.
  if (correctIndex === -1) return { kind: 'none' };
  if (texts.length < MIN_CHOICES || texts.length > MAX_CHOICES) return { kind: 'invalid' };
  if (texts.some((text) => text === '')) return { kind: 'invalid' };

  const seen = new Set(texts.map((text) => text.toLocaleLowerCase('pt-BR')));
  if (seen.size !== texts.length) return { kind: 'invalid' };

  return { kind: 'choice', texts, correctIndex };
}

/** Escreve as alternativas na coluna do verso, com a marca na correta. */
export function formatChoiceField(
  choices: readonly CardChoice[],
  correctChoiceId: string | null,
): string {
  return choices
    .map((choice) => {
      // O separador dentro do texto partiria a alternativa em duas.
      const text = choice.text.split(CHOICE_SEPARATOR).join('/');

      if (choice.id === correctChoiceId) return CORRECT_MARK + text;

      // Asterisco no comeco de uma errada viraria uma segunda marca.
      return text.startsWith(CORRECT_MARK) ? ESCAPED_MARK + text.slice(1) : text;
    })
    .join(CHOICE_SEPARATOR);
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
    const subjectName = name === '' ? null : name;
    const explanation = normalizeCardText(htmlToText(columns[3] ?? ''));
    const field = parseChoiceField(back);

    if (field.kind === 'invalid') {
      skipped += 1;
      continue;
    }

    if (field.kind === 'none') {
      rows.push({
        front,
        back,
        subjectName,
        kind: 'basic',
        choices: [],
        correctChoiceId: null,
        shuffleChoices: true,
        explanation,
      });
      continue;
    }

    const choices = buildChoices(field.texts);
    const correctChoiceId = choiceId(field.correctIndex);

    rows.push({
      front,
      // O verso de um cartao de multipla escolha e a alternativa correta.
      back: choiceBack(choices, correctChoiceId),
      subjectName,
      kind: 'choice',
      choices,
      correctChoiceId,
      // Ninguem tem onde marcar "nao embaralhe" num arquivo de texto, entao a
      // alternativa que fala das outras ("todas as anteriores") denuncia a si
      // mesma e prende a ordem.
      shuffleChoices: !keepsChoiceOrder(field.texts),
      explanation,
    });
  }

  return { rows, skipped };
}

/**
 * Nome do arquivo baixado: "studyflow-cartoes-2026-12-08.tsv".
 *
 * A exportacao achatada para o Anki ganha "-anki" no nome, senao os dois
 * arquivos ficam indistinguiveis na pasta de downloads - e eles nao sao a
 * mesma coisa: so um deles volta inteiro para o app.
 */
export function cardsFileName(exportedAt: number, flavor: TsvFlavor = 'studyflow'): string {
  const date = new Date(exportedAt);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const suffix = flavor === 'anki' ? '-anki' : '';

  return `studyflow-cartoes${suffix}-${date.getFullYear()}-${month}-${day}.tsv`;
}

/** O que a exportacao precisa saber de um cartao. */
export interface TsvExportCard {
  subjectId: string | null;
  front: string;
  back: string;
  kind: CardKind;
  choices: CardChoice[];
  correctChoiceId: string | null;
  explanation: string;
  createdAt: number;
  deletedAt: number | null;
}

/**
 * Para quem e o arquivo.
 *
 * `studyflow` guarda a multipla escolha do jeito que ela e, e por isso volta
 * inteira numa reimportacao. `anki` achata cada cartao de multipla escolha em
 * frente e verso, porque o Anki nao tem esse tipo de nota: a pergunta e as
 * alternativas vao para a frente, a resposta e a explicacao para o verso.
 * Achatado, o cartao nao volta a ser de multipla escolha - e a troca que esse
 * formato pede.
 */
export type TsvFlavor = 'studyflow' | 'anki';

/** As duas colunas de um cartao, do jeito que o arquivo pedir. */
export function exportColumns(
  card: TsvExportCard,
  flavor: TsvFlavor,
): { front: string; back: string; explanation: string } {
  if (card.kind !== 'choice' || card.choices.length === 0) {
    return { front: card.front, back: card.back, explanation: card.explanation };
  }

  if (flavor === 'studyflow') {
    return {
      front: card.front,
      back: formatChoiceField(card.choices, card.correctChoiceId),
      explanation: card.explanation,
    };
  }

  const letters = card.choices.map((choice, index) => `${LETTERS[index] ?? '-'}) ${choice.text}`);
  const answer = card.choices.find((choice) => choice.id === card.correctChoiceId);
  const answerLine = answer ? `Resposta: ${answer.text}` : card.back;

  return {
    front: [card.front, ...letters].join('\n'),
    back: card.explanation === '' ? answerLine : `${answerLine}\n\n${card.explanation}`,
    explanation: '',
  };
}

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

/**
 * Monta o arquivo. Sai agrupado por materia e, dentro dela, na ordem em que os
 * cartoes foram criados - ler o arquivo depois fica possivel.
 */
export function toTsv(
  cards: readonly TsvExportCard[],
  subjectNames: ReadonlyMap<string, string>,
  flavor: TsvFlavor = 'studyflow',
): string {
  const active = cards.filter((card) => card.deletedAt === null);

  const named = active.map((card) => ({
    card,
    name: card.subjectId === null ? '' : (subjectNames.get(card.subjectId) ?? ''),
  }));

  named.sort(
    (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.card.createdAt - b.card.createdAt,
  );

  const lines = named.map(({ card, name }) => {
    const columns = exportColumns(card, flavor);
    const cells = [textToHtml(columns.front), textToHtml(columns.back), textToHtml(name)];

    // A quarta coluna so aparece quando ha explicacao: um arquivo so de
    // cartoes comuns continua com as tres colunas de sempre.
    if (columns.explanation !== '') cells.push(textToHtml(columns.explanation));

    return cells.join('\t');
  });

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
  kind: CardKind;
  choices: CardChoice[];
  correctChoiceId: string | null;
  shuffleChoices: boolean;
  explanation: string;
  deletedAt: number | null;
}

/** O conteudo de um cartao, sem o estado do FSRS e sem as datas. */
export interface CardContent {
  back: string;
  kind: CardKind;
  choices: CardChoice[];
  correctChoiceId: string | null;
  shuffleChoices: boolean;
  explanation: string;
}

export interface TsvCreate extends CardContent {
  subjectId: string | null;
  front: string;
}

export interface TsvUpdate extends CardContent {
  id: string;
}

/** Se duas versoes do mesmo cartao dizem exatamente a mesma coisa. */
export function sameCardContent(a: CardContent, b: CardContent): boolean {
  if (a.back !== b.back || a.kind !== b.kind || a.explanation !== b.explanation) return false;
  if (a.correctChoiceId !== b.correctChoiceId) return false;
  if (a.shuffleChoices !== b.shuffleChoices) return false;
  if (a.choices.length !== b.choices.length) return false;

  return a.choices.every((choice, index) => {
    const other = b.choices[index];
    return other !== undefined && other.id === choice.id && other.text === choice.text;
  });
}

/** O conteudo que uma linha do arquivo descreve. */
function rowContent(row: TsvRow): CardContent {
  return {
    back: row.back,
    kind: row.kind,
    choices: row.choices,
    correctChoiceId: row.correctChoiceId,
    shuffleChoices: row.shuffleChoices,
    explanation: row.explanation,
  };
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
  | { kind: 'create'; subjectId: string | null; front: string; content: CardContent }
  | { kind: 'existing'; id: string; content: CardContent; original: CardContent };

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
 * com a mesma frente, so o conteudo e a data de alteracao mudam, e **o estado
 * do FSRS fica intacto**. E o que permite reimportar o glossario inteiro depois
 * de corrigir uma resposta sem perder meses de revisao.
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
      // Mesma frente de novo no arquivo: vale a ultima linha.
      decided.content = rowContent(row);
      duplicates += 1;
      continue;
    }

    const match = existing.get(key);

    decisions.set(
      key,
      match
        ? { kind: 'existing', id: match.id, content: rowContent(row), original: match }
        : { kind: 'create', subjectId, front: row.front, content: rowContent(row) },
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
        ...decision.content,
      });
      continue;
    }

    if (sameCardContent(decision.content, decision.original)) unchanged += 1;
    else updated.push({ id: decision.id, ...decision.content });
  }

  return { created, updated, duplicates, unchanged, unresolved };
}
