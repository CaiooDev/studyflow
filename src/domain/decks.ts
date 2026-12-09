/**
 * Baralhos: as regras puras de nome, cor, contagem e da migracao que criou os
 * primeiros baralhos a partir das materias.
 *
 * O baralho e o grupo que se revisa junto, e e **ele** que liga os cartoes a
 * uma materia. Ver `Deck` em `domain/types.ts`.
 */
import { CARD_LEARNING, CARD_NEW, CARD_RELEARNING, CARD_REVIEW, SUBJECT_COLORS } from './types.ts';
import type { CardState, Deck } from './types.ts';
import { normalizeName, validateName } from './subjects.ts';

/**
 * Nome do baralho que recebe o que nao tem materia.
 *
 * Ele nasce na migracao (se havia cartao sem materia) e no primeiro cartao de
 * uma instalacao nova. Nao e um baralho especial: da para renomear, mover e
 * excluir como qualquer outro.
 */
export const DEFAULT_DECK_NAME = 'Geral';

/**
 * Baralho de mentira que marca o cartao que chegou **sem** baralho.
 *
 * E o caso de todo cartao de um backup feito antes dos baralhos existirem. A
 * leitura do arquivo nao pode criar nada no banco (ela e pura, e acontece antes
 * de a pessoa confirmar a importacao), entao ela carimba este id; quem grava
 * troca o carimbo pelo baralho "Geral" de verdade - e **so cria o "Geral" se
 * algum cartao estiver carimbado**, para importar um backup atual nao deixar um
 * baralho vazio para tras.
 */
export const ORPHAN_DECK_ID = 'studyflow:sem-baralho';

/** Emojis oferecidos na escolha, na ordem em que aparecem. */
export const DECK_EMOJIS = [
  '📘',
  '🧠',
  '🗣️',
  '🧮',
  '💻',
  '⚗️',
  '🧬',
  '📜',
  '🌍',
  '⚖️',
  '🩺',
  '🎵',
] as const;

/**
 * Nome comparado sem maiusculas e sem espacos sobrando - e assim que "ingles"
 * no arquivo encontra o baralho "Inglês"... desde que o acento seja o mesmo.
 * Acento e letra diferente, e adivinhar isso criaria um baralho parecido sem
 * avisar ninguem.
 */
export function deckNameKey(name: string): string {
  return name.trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
}

/** O baralho ativo com aquele nome, se existir. */
export function findDeckByName<T extends { name: string; deletedAt: number | null }>(
  decks: readonly T[],
  name: string,
): T | undefined {
  const key = deckNameKey(name);

  return decks.find((deck) => deck.deletedAt === null && deckNameKey(deck.name) === key);
}

/**
 * Mensagem de erro do nome, ou null se estiver bom.
 *
 * Dois baralhos com o mesmo nome sao recusados: o nome e a chave que a terceira
 * coluna do TSV usa para achar o baralho, entao um nome repetido faria a
 * importacao escolher um dos dois no escuro. `exceptId` e o baralho que esta
 * sendo renomeado - ele nao briga consigo mesmo.
 */
export function validateDeckName(
  name: string,
  decks: readonly { id: string; name: string; deletedAt: number | null }[],
  exceptId?: string,
): string | null {
  const basic = validateName(name);
  if (basic !== null) return basic;

  const found = findDeckByName(decks, name);
  if (found !== undefined && found.id !== exceptId) return 'Já existe um baralho com esse nome.';

  return null;
}

/** Cor sugerida para um baralho novo: a proxima da paleta ainda nao usada. */
export function suggestDeckColor(
  decks: readonly { color: string; deletedAt: number | null }[],
): string {
  const used = new Set(decks.filter((deck) => deck.deletedAt === null).map((deck) => deck.color));
  const free = SUBJECT_COLORS.find((color) => !used.has(color));
  if (free !== undefined) return free;

  // Paleta inteira em uso: da a volta nela.
  return SUBJECT_COLORS[used.size % SUBJECT_COLORS.length] ?? SUBJECT_COLORS[0];
}

/** Os idiomas oferecidos para o botao de ouvir. */
export const DECK_LANGUAGES = [
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'en-US', label: 'Inglês (EUA)' },
  { code: 'en-GB', label: 'Inglês (Reino Unido)' },
  { code: 'es-ES', label: 'Espanhol' },
  { code: 'fr-FR', label: 'Francês' },
  { code: 'de-DE', label: 'Alemão' },
  { code: 'it-IT', label: 'Italiano' },
  { code: 'ja-JP', label: 'Japonês' },
] as const;

/** Idioma guardado, ou null quando o valor nao e um dos oferecidos. */
export function asDeckLanguage(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  return DECK_LANGUAGES.some((language) => language.code === value) ? value : null;
}

export interface DeckStateCounts {
  /** Nunca respondidos. */
  fresh: number;
  /** Em aprendizado ou reaprendizado. */
  learning: number;
  /** Ja na fase de revisao espacada. */
  review: number;
  /** Fora das revisoes ate serem reativados. Nao entram nos tres de cima. */
  suspended: number;
  total: number;
}

/** O numero de cartoes de cada fase, que e o que a tela do baralho mostra. */
export function deckStateCounts(
  cards: readonly { state: CardState; deletedAt: number | null; suspendedAt: number | null }[],
): DeckStateCounts {
  const counts: DeckStateCounts = { fresh: 0, learning: 0, review: 0, suspended: 0, total: 0 };

  for (const card of cards) {
    if (card.deletedAt !== null) continue;

    counts.total += 1;

    if (card.suspendedAt !== null) {
      counts.suspended += 1;
      continue;
    }

    if (card.state === CARD_NEW) counts.fresh += 1;
    else if (card.state === CARD_LEARNING || card.state === CARD_RELEARNING) counts.learning += 1;
    else if (card.state === CARD_REVIEW) counts.review += 1;
  }

  return counts;
}

/** O que a migracao precisa saber de uma materia. */
export interface SeedSubject {
  id: string;
  name: string;
  color: string;
  order: number;
}

/** Um baralho que a migracao vai criar. */
export interface DeckPlan {
  /** Materia do baralho. null = o baralho "Geral". */
  subjectId: string | null;
  name: string;
  color: string;
  order: number;
  /**
   * Os valores de `subjectId` dos cartoes que vao para este baralho.
   *
   * Num baralho de materia e so o id dela. No "Geral" sao o `null` dos cartoes
   * sem materia **e** os ids de materia que nao existem mais no aparelho - um
   * cartao apontando para o nada tem que ter para onde ir.
   */
  takes: (string | null)[];
}

/**
 * Os baralhos que a atualizacao cria a partir do que ja estava no aparelho: um
 * por materia que tem cartoes, mais o "Geral" para os cartoes sem materia.
 *
 * Materia sem nenhum cartao **nao** ganha baralho: comecar com uma lista de
 * baralhos vazios seria pior do que comecar com a lista curta de verdade.
 * Materia excluida que ainda tem cartoes ganha o baralho dela, com o nome que
 * tinha - esses cartoes existem e precisam estar em algum lugar que se possa
 * encontrar na tela.
 */
export function planDeckSeeding(
  subjects: readonly SeedSubject[],
  cards: readonly { subjectId: string | null }[],
): DeckPlan[] {
  const known = new Map(subjects.map((subject) => [subject.id, subject]));

  // Que materias aparecem nos cartoes, e quais delas nao existem mais.
  const used = new Set<string>();
  const orphans = new Set<string>();
  let loose = false;

  for (const card of cards) {
    if (card.subjectId === null) {
      loose = true;
      continue;
    }

    if (known.has(card.subjectId)) used.add(card.subjectId);
    else orphans.add(card.subjectId);
  }

  const plans: DeckPlan[] = [];
  const ordered = [...subjects].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  for (const subject of ordered) {
    if (!used.has(subject.id)) continue;

    plans.push({
      subjectId: subject.id,
      name: subject.name,
      color: subject.color,
      order: plans.length,
      takes: [subject.id],
    });
  }

  if (loose || orphans.size > 0) {
    plans.push({
      subjectId: null,
      name: DEFAULT_DECK_NAME,
      color: suggestDeckColor(plans.map((plan) => ({ color: plan.color, deletedAt: null }))),
      order: plans.length,
      takes: [...(loose ? [null] : []), ...orphans],
    });
  }

  return plans;
}

/** O nome do baralho como ele vai ser gravado. */
export function normalizeDeckName(name: string): string {
  return normalizeName(name);
}

/** Os baralhos ligados a uma materia, na ordem da lista. */
export function decksOfSubject<T extends Deck>(decks: readonly T[], subjectId: string): T[] {
  return decks
    .filter((deck) => deck.deletedAt === null && deck.subjectId === subjectId)
    .sort((a, b) => a.order - b.order);
}
