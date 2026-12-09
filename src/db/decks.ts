/**
 * Repositorio dos baralhos.
 *
 * O baralho e o grupo que se revisa junto, e e ele que liga os cartoes a uma
 * materia - o cartao nao guarda materia nenhuma. As regras puras (nome, cor,
 * contagem por fase) ficam em `domain/decks.ts`.
 */
import { db } from './db.ts';
import { createId, now } from './ids.ts';
import type { Deck } from '../domain/types.ts';
import {
  DEFAULT_DECK_NAME,
  findDeckByName,
  normalizeDeckName,
  suggestDeckColor,
} from '../domain/decks.ts';
import { clampNewPerDay, DEFAULT_NEW_PER_DAY } from '../domain/cards/settings.ts';
import { activeInOrder, moveInList, nextOrder } from '../domain/subjects.ts';

/** Baralhos ativos, na ordem da lista. */
export async function listDecks(): Promise<Deck[]> {
  return activeInOrder(await db.decks.toArray());
}

export async function getDeck(id: string): Promise<Deck | undefined> {
  const deck = await db.decks.get(id);
  return deck && deck.deletedAt === null ? deck : undefined;
}

export interface DeckInput {
  name: string;
  color?: string;
  icon?: string;
  subjectId?: string | null;
  newPerDay?: number;
  language?: string | null;
}

export async function createDeck(input: DeckInput): Promise<string> {
  const timestamp = now();
  const id = createId();

  await db.transaction('rw', db.decks, async () => {
    const all = await db.decks.toArray();

    await db.decks.add({
      id,
      name: normalizeDeckName(input.name),
      color: input.color ?? suggestDeckColor(all),
      icon: input.icon ?? '',
      subjectId: input.subjectId ?? null,
      newPerDay: clampNewPerDay(input.newPerDay ?? DEFAULT_NEW_PER_DAY),
      order: nextOrder(all.filter((deck) => deck.deletedAt === null)),
      language: input.language ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    });
  });

  return id;
}

export async function updateDeck(id: string, changes: Partial<DeckInput>): Promise<void> {
  const patch: Partial<Deck> = { updatedAt: now() };

  if (changes.name !== undefined) patch.name = normalizeDeckName(changes.name);
  if (changes.color !== undefined) patch.color = changes.color;
  if (changes.icon !== undefined) patch.icon = changes.icon;
  if (changes.subjectId !== undefined) patch.subjectId = changes.subjectId;
  if (changes.newPerDay !== undefined) patch.newPerDay = clampNewPerDay(changes.newPerDay);
  if (changes.language !== undefined) patch.language = changes.language;

  await db.decks.update(id, patch);
}

/** Move o baralho uma posicao para cima (-1) ou para baixo (+1). */
export async function moveDeck(id: string, direction: -1 | 1): Promise<void> {
  const timestamp = now();

  await db.transaction('rw', db.decks, async () => {
    const current = activeInOrder(await db.decks.toArray());
    const moved = moveInList(current, id, direction);

    const changes = moved
      .map((deck, index) => ({ deck, index }))
      .filter(({ deck, index }) => deck.order !== index)
      .map(({ deck, index }) => ({
        key: deck.id,
        changes: { order: index, updatedAt: timestamp },
      }));

    await db.decks.bulkUpdate(changes);
  });
}

/** O que fazer com os cartoes de um baralho que esta sendo excluido. */
export type DeckCardsFate =
  /** Os cartoes vao para outro baralho e continuam na fila de revisao. */
  | { kind: 'move'; toDeckId: string }
  /** Os cartoes sao excluidos junto - e voltam junto no "Desfazer". */
  | { kind: 'delete' };

/**
 * Exclusao "mole" do baralho.
 *
 * Com `delete`, os cartoes recebem **o mesmo carimbo de tempo** do baralho: e
 * esse carimbo que permite ao "Desfazer" restaurar exatamente o que sumiu
 * agora, e nao um cartao que a pessoa tinha excluido na semana passada. E o
 * mesmo mecanismo da exclusao de materia com as aulas dela.
 *
 * Com `move`, os cartoes trocam de baralho antes e nao sao tocados depois: o
 * historico e o estado do FSRS de cada um ficam inteiros.
 */
export async function deleteDeck(id: string, fate: DeckCardsFate): Promise<number> {
  const timestamp = now();

  await db.transaction('rw', db.decks, db.cards, async () => {
    await db.decks.update(id, { deletedAt: timestamp, updatedAt: timestamp });

    const cards = await db.cards.where('deckId').equals(id).toArray();
    const active = cards.filter((card) => card.deletedAt === null);

    const changes =
      fate.kind === 'move'
        ? { deckId: fate.toDeckId, updatedAt: timestamp }
        : { deletedAt: timestamp, updatedAt: timestamp };

    await db.cards.bulkUpdate(active.map((card) => ({ key: card.id, changes })));
  });

  return timestamp;
}

/**
 * Desfaz a exclusao: volta o baralho e exatamente os cartoes que sumiram com
 * ele. Quando a exclusao moveu os cartoes para outro baralho, eles ficam onde
 * estao - desfazer o baralho nao pode arrastar de volta cartoes que a pessoa
 * ja comecou a revisar em outro lugar.
 */
export async function restoreDeck(id: string, deletedAt: number): Promise<void> {
  const timestamp = now();

  await db.transaction('rw', db.decks, db.cards, async () => {
    await db.decks.update(id, { deletedAt: null, updatedAt: timestamp });

    const cards = await db.cards.where('deckId').equals(id).toArray();
    const removedTogether = cards.filter((card) => card.deletedAt === deletedAt);

    await db.cards.bulkUpdate(
      removedTogether.map((card) => ({
        key: card.id,
        changes: { deletedAt: null, updatedAt: timestamp },
      })),
    );
  });
}

/**
 * O id de um baralho onde dar para guardar um cartao: o "Geral", criado agora
 * se ainda nao existir.
 *
 * Instalacao nova nao nasce com baralho nenhum de proposito - uma lista com um
 * baralho vazio nao ajuda ninguem. O "Geral" aparece no primeiro cartao criado,
 * na primeira importacao e ao abrir um backup antigo, em que os cartoes vinham
 * sem baralho.
 */
export async function ensureDefaultDeck(): Promise<string> {
  const existing = findDeckByName(await db.decks.toArray(), DEFAULT_DECK_NAME);
  if (existing !== undefined) return existing.id;

  return createDeck({ name: DEFAULT_DECK_NAME });
}

/** Quantos cartoes ativos tem cada baralho. */
export async function countCardsByDeck(): Promise<Map<string, number>> {
  const cards = await db.cards.toArray();
  const counts = new Map<string, number>();

  for (const card of cards) {
    if (card.deletedAt !== null) continue;
    counts.set(card.deckId, (counts.get(card.deckId) ?? 0) + 1);
  }

  return counts;
}
