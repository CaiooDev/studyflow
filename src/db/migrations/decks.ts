/**
 * A migracao que criou os primeiros baralhos (versao 9 do banco).
 *
 * Antes dela o cartao apontava para uma materia e a revisao misturava tudo.
 * Depois dela todo cartao pertence a um baralho, e e o baralho que aponta para
 * a materia. Esta funcao e o unico lugar do app que ja viu as duas formas.
 *
 * Ela nao toca no estado do FSRS nem no historico: cada cartao so **ganha** o
 * campo `deckId` e perde o `subjectId`, que agora e assunto do baralho.
 *
 * Mora em arquivo separado de `db.ts` para nao criar ciclo de importacao: o
 * `upgrade` do Dexie entrega a transacao pronta, entao nada aqui precisa do
 * objeto `db`.
 */
import type { Transaction } from 'dexie';
import { readString } from '../../app/storage.ts';
import { clampNewPerDay } from '../../domain/cards/settings.ts';
import { planDeckSeeding } from '../../domain/decks.ts';
import type { SeedSubject } from '../../domain/decks.ts';
import { createId, now } from '../ids.ts';

/** A mesma chave que `features/cards/settings.ts` usa. */
const NEW_PER_DAY_KEY = 'studyflow.cards.newPerDay';

/**
 * O limite de novos por dia com que os baralhos da migracao nascem.
 *
 * E o limite global que a pessoa ja usava, e nao o padrao de 20: ela escolheu
 * aquele numero, e herda-lo e o que faz o primeiro dia depois da atualizacao
 * parecer com o dia anterior. A leitura e desconfiada (o valor vem de texto) e
 * esta dentro de `try` por dentro do `readString` - no Safari privado o
 * `localStorage` existe mas lanca erro.
 */
export function seededNewPerDay(): number {
  return clampNewPerDay(readString(NEW_PER_DAY_KEY));
}

interface SubjectRow {
  id: string;
  name?: unknown;
  color?: unknown;
  order?: unknown;
}

interface CardRow {
  id: string;
  subjectId?: unknown;
  deckId?: unknown;
}

/** So o que o plano precisa, com cada campo conferido. */
function toSeedSubject(row: SubjectRow): SeedSubject {
  return {
    id: row.id,
    name: typeof row.name === 'string' && row.name.trim() !== '' ? row.name : 'Matéria',
    color: typeof row.color === 'string' ? row.color : '',
    order: typeof row.order === 'number' ? row.order : 0,
  };
}

function toSubjectId(row: CardRow): string | null {
  return typeof row.subjectId === 'string' && row.subjectId !== '' ? row.subjectId : null;
}

/**
 * Cria os baralhos e manda cada cartao para o seu.
 *
 * A ordem importa: os baralhos sao gravados **antes** dos cartoes serem
 * alterados, para nao existir nem por um instante um cartao apontando para um
 * baralho que nao esta no banco.
 */
export async function seedDecks(tx: Transaction): Promise<void> {
  const decks = tx.table<Record<string, unknown>>('decks');
  const cards = tx.table<CardRow & Record<string, unknown>>('cards');
  const subjects = tx.table<SubjectRow>('subjects');

  const [allCards, allSubjects] = await Promise.all([cards.toArray(), subjects.toArray()]);
  if (allCards.length === 0) return;

  const timestamp = now();
  const newPerDay = seededNewPerDay();

  const plans = planDeckSeeding(
    allSubjects.map(toSeedSubject),
    allCards.map((card) => ({ subjectId: toSubjectId(card) })),
  );

  // De que materia (ou da ausencia dela) para que baralho.
  const deckIdFor = new Map<string | null, string>();

  for (const plan of plans) {
    const id = createId();

    await decks.add({
      id,
      name: plan.name,
      color: plan.color,
      icon: '',
      subjectId: plan.subjectId,
      newPerDay,
      order: plan.order,
      language: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    });

    for (const takes of plan.takes) deckIdFor.set(takes, id);
  }

  await cards.toCollection().modify((card) => {
    // Um cartao que ja tenha baralho fica como esta: a migracao nunca
    // sobrescreve uma escolha que alguem ja fez.
    if (typeof card.deckId === 'string' && card.deckId !== '') return;

    const deckId = deckIdFor.get(toSubjectId(card));
    if (deckId !== undefined) card.deckId = deckId;

    // A materia agora e do baralho. Deixar o campo para tras faria o leitor
    // desconfiado do backup topar com um cartao que diz duas coisas.
    delete card.subjectId;
    card.pairId ??= null;
    card.updatedAt = timestamp;
  });
}
