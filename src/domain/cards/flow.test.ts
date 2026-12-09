/**
 * O caminho completo dos cartoes, de ponta a ponta, so com as funcoes puras:
 * importar um arquivo do Anki, montar a fila do dia, responder a sessao com
 * dois e com quatro botoes, exportar de volta e reimportar, e passar tudo pelo
 * backup em JSON.
 *
 * Os testes dos outros arquivos olham uma peca cada; este olha a costura. E
 * ele que responde "o Caio consegue trazer o glossario dele e revisar sem
 * perder nada?", que e a pergunta que importa.
 *
 * O que fica de fora e so o IndexedDB: a gravacao de verdade (`db/cards.ts`) e
 * uma camada fina em cima destas funcoes, e so o aparelho pode testar.
 */
import { describe, expect, it } from 'vitest';
import { buildBackup, parseBackup } from '../backup.ts';
import type { BackupData } from '../backup.ts';
import { mergeRecords } from '../records.ts';
import { DAY_MS, startOfDay } from '../time.ts';
import type { Card, CardRating, Deck, ReviewLog } from '../types.ts';
import { basicCardFields, isChoiceCorrect, presentChoices } from './choice.ts';
import {
  buildReviewQueue,
  countIntroducedByDeck,
  countIntroducedToday,
  queueCounts,
} from './queue.ts';
import type { QueueInput } from './queue.ts';
import { gradeCard, newCardState } from './scheduler.ts';
import { answerCard, currentCardId, isSessionDone, revealAnswer, startSession } from './session.ts';
import { missingDeckNames, parseTsv, planTsvImport, toTsv } from './tsv.ts';

const NOW = new Date(2026, 11, 8, 9, 0).getTime();

/** Um arquivo como o Anki exporta: cabecalho, acentos, `<br>` e TAB. */
const ANKI_FILE = [
  '#separator:tab',
  '#html:true',
  '#deck column:3',
  '',
  'O que é um ponteiro?\tUma variável que guarda um endereço de memória\tProgramação',
  'malloc\tAloca memória no heap<br>Devolve NULL se faltar memória\tProgramação',
  'Função &amp; procedimento\tFunção devolve valor; procedimento não\tProgramação',
  'O que é integral definida?\tA área sob a curva entre dois pontos\tCálculo I',
  'Derivada de sen(x)\tcos(x)\tCálculo I',
].join('\n');

/** O baralho que recebe a linha sem terceira coluna. */
const PADRAO = 'baralho-padrao';

/** Baralhos criados pela terceira coluna, como `db/cards.ts` faria. */
function createDecks(names: readonly string[]): Deck[] {
  return names.map((name, index) => ({
    id: `d${index + 1}`,
    name,
    color: '#7c8cff',
    icon: '',
    subjectId: null,
    newPerDay: 20,
    order: index,
    language: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  }));
}

/**
 * A entrada da fila, como `db/cards.ts` monta: um limite por baralho e a conta
 * de quantos novos ja entraram hoje em cada um.
 */
function queueInput(
  cards: readonly Card[],
  options: { newPerDay?: number; logs?: readonly ReviewLog[]; now?: number } = {},
): QueueInput<Card> {
  const now = options.now ?? NOW;
  const ids = [...new Set(cards.map((card) => card.deckId))];

  return {
    cards,
    now,
    decks: ids.map((id) => ({ id, newPerDay: options.newPerDay ?? 20 })),
    introducedByDeck: countIntroducedByDeck(options.logs ?? [], cards, now),
  };
}

/** Cria os cartoes do plano, como `db/cards.ts` faria. */
function createCards(plan: ReturnType<typeof planTsvImport>, at: number, startAt = 1): Card[] {
  return plan.created.map((item, index) => ({
    id: `c${startAt + index}`,
    deckId: item.deckId,
    front: item.front,
    back: item.back,
    kind: item.kind,
    choices: item.choices,
    correctChoiceId: item.correctChoiceId,
    shuffleChoices: item.shuffleChoices,
    explanation: item.explanation,
    ...newCardState(at),
    suspendedAt: null,
    pairId: null,
    createdAt: at + index,
    updatedAt: at + index,
    deletedAt: null,
  }));
}

/** Responde um cartao e devolve o cartao e a linha do historico. */
function answer(card: Card, rating: CardRating, at: number): { card: Card; log: ReviewLog } {
  const { next, entry } = gradeCard({ id: card.id, state: card, rating, now: at });

  return {
    card: { ...card, ...next, updatedAt: at },
    log: {
      id: `log-${card.id}-${card.reps + 1}`,
      cardId: card.id,
      ...entry,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
    },
  };
}

/**
 * Roda uma sessao inteira: vira cada cartao, responde com a nota que a funcao
 * escolher e grava o resultado, exatamente na ordem que a fila manda.
 */
function runSession(
  queue: readonly Card[],
  pick: (card: Card) => CardRating,
  at: number,
): { cards: Map<string, Card>; logs: ReviewLog[]; reviewed: number; recalled: number } {
  const cards = new Map(queue.map((card) => [card.id, card]));
  const logs: ReviewLog[] = [];
  let session = startSession(queue.map((card) => card.id));
  let clock = at;

  // Trava de seguranca: "errei" devolve o cartao para a fila, e um teste
  // errado poderia girar para sempre.
  for (let step = 0; step < 200 && !isSessionDone(session); step += 1) {
    session = revealAnswer(session);
    const id = session.queue[0] as string;
    const card = cards.get(id) as Card;

    const rating = pick(card);
    const result = answer(card, rating, clock);

    cards.set(id, result.card);
    logs.push(result.log);
    session = answerCard(session, rating);
    // Cada resposta leva alguns segundos.
    clock += 5000;
  }

  expect(isSessionDone(session)).toBe(true);

  return { cards, logs, reviewed: session.reviewed, recalled: session.recalled };
}

describe('do arquivo do Anki ate a primeira revisao', () => {
  const parsed = parseTsv(ANKI_FILE);
  const decks = createDecks(missingDeckNames(parsed.rows, []));
  const plan = planTsvImport({ rows: parsed.rows, cards: [], decks, defaultDeckId: PADRAO });
  const cards = createCards(plan, NOW);

  it('le as 5 linhas, cria os 2 baralhos e os 5 cartoes', () => {
    expect(parsed.rows).toHaveLength(5);
    expect(parsed.skipped).toBe(0);
    expect(decks.map((deck) => deck.name)).toEqual(['Programação', 'Cálculo I']);
    expect(plan.created).toHaveLength(5);
    expect(plan.unresolved).toBe(0);
  });

  it('traz os acentos e as quebras de linha de volta', () => {
    const malloc = cards.find((card) => card.front === 'malloc');

    expect(malloc?.back).toBe('Aloca memória no heap\nDevolve NULL se faltar memória');
    expect(cards.map((card) => card.front)).toContain('Função & procedimento');
    expect(cards.map((card) => card.front)).toContain('O que é um ponteiro?');
  });

  it('poe os 5 cartoes novos na fila de hoje', () => {
    const cheio = queueInput(cards);

    expect(buildReviewQueue(cheio)).toHaveLength(5);
    expect(queueCounts(cheio)).toEqual({ due: 0, fresh: 0 + 5, total: 5, held: 0 });
  });

  it('o limite de novos e por baralho, e em "revisar tudo" eles somam', () => {
    /*
     * As 5 linhas do arquivo cairam em dois baralhos: 3 em "Programação" e 2
     * em "Cálculo I". Com limite de 1 por baralho entram 2 cartoes - um de
     * cada -, e nao 1: cada baralho gasta a vaga dele. E por isso que 3 por
     * baralho ja da conta dos 5.
     */
    const umPorBaralho = queueInput(cards, { newPerDay: 1 });
    expect(buildReviewQueue(umPorBaralho)).toHaveLength(2);
    expect(queueCounts(umPorBaralho)).toEqual({ due: 0, fresh: 2, total: 2, held: 3 });

    expect(buildReviewQueue(queueInput(cards, { newPerDay: 3 }))).toHaveLength(5);
  });

  it('um baralho so nao traz cartao do outro', () => {
    const programacao = decks[0] as Deck;
    const fila = buildReviewQueue({
      ...queueInput(cards),
      decks: [{ id: programacao.id, newPerDay: 20 }],
    });

    expect(fila).toHaveLength(3);
    expect(fila.every((card) => card.deckId === programacao.id)).toBe(true);
  });

  it('com 2 botoes, "Lembrei" marca os 5 para o futuro', () => {
    const queue = buildReviewQueue(queueInput(cards));
    const run = runSession(queue, () => 3, NOW);

    expect(run.reviewed).toBe(5);
    expect(run.recalled).toBe(5);
    expect(run.logs).toHaveLength(5);

    for (const card of run.cards.values()) {
      expect(card.due).toBeGreaterThan(NOW);
      expect(card.state).not.toBe(0);
      expect(card.reps).toBe(1);
      expect(card.scheduled_days).toBeGreaterThanOrEqual(1);
    }

    // No dia seguinte, nenhum deles volta - e nao ha mais cartao novo.
    const amanha = NOW + DAY_MS;
    const depois = [...run.cards.values()];
    expect(queueCounts(queueInput(depois, { now: amanha })).total).toBe(0);

    // E os 5 contam como os novos de hoje, uma vez cada.
    expect(countIntroducedToday(run.logs, NOW)).toBe(5);
  });

  it('com 2 botoes, "Errei" devolve o cartao e a sessao so fecha quando acerta', () => {
    const queue = buildReviewQueue(queueInput(cards));
    const errados = new Set<string>();

    // Cada cartao erra uma vez; na segunda passada, acerta.
    const run = runSession(
      queue,
      (card) => {
        if (errados.has(card.id)) return 3;
        errados.add(card.id);
        return 1;
      },
      NOW,
    );

    expect(run.reviewed).toBe(5);
    // Nenhum e "lembrado": todos erraram no caminho.
    expect(run.recalled).toBe(0);
    // Duas respostas por cartao, todas no historico.
    expect(run.logs).toHaveLength(10);

    for (const card of run.cards.values()) {
      expect(card.reps).toBe(2);
      /*
       * `lapses` continua zero, e esta certo: no FSRS "esquecimento" e errar
       * algo que a pessoa ja sabia. Errar um cartao na primeira vez que ele
       * aparece e so nao ter aprendido ainda.
       */
      expect(card.lapses).toBe(0);
      expect(card.due).toBeGreaterThan(NOW);
    }
  });

  it('com 4 botoes, cada nota marca uma data diferente', () => {
    const card = cards[0] as Card;

    const dues = ([1, 2, 3, 4] as CardRating[]).map((rating) => answer(card, rating, NOW).card.due);

    // "De novo" < "Difícil" < "Bom" < "Fácil".
    expect(dues[0]).toBeLessThan(dues[1] as number);
    expect(dues[1]).toBeLessThan(dues[2] as number);
    expect(dues[2]).toBeLessThan(dues[3] as number);
    expect(dues[0]).toBeGreaterThan(NOW);
  });

  it('com 4 botoes, a sessao inteira respeita a nota de cada cartao', () => {
    const queue = buildReviewQueue(queueInput(cards));
    const notas: CardRating[] = [4, 3, 2, 3, 4];
    let index = 0;

    const run = runSession(queue, () => notas[index++] ?? 3, NOW);

    expect(run.reviewed).toBe(5);
    expect(run.recalled).toBe(5);

    const facil = run.cards.get(queue[0]?.id ?? '') as Card;
    const dificil = run.cards.get(queue[2]?.id ?? '') as Card;
    expect(facil.scheduled_days).toBeGreaterThan(dificil.scheduled_days);
  });

  it('as revisoes seguintes de um mesmo cartao se afastam', () => {
    let card = cards[0] as Card;
    const intervals: number[] = [];

    for (let round = 0; round < 4; round += 1) {
      const result = answer(card, 3, card.due);
      intervals.push(result.card.scheduled_days);
      card = result.card;
    }

    for (let i = 1; i < intervals.length; i += 1) {
      expect(intervals[i]).toBeGreaterThan(intervals[i - 1] as number);
    }
  });
});

describe('exportar e reimportar o TSV', () => {
  const parsed = parseTsv(ANKI_FILE);
  const decks = createDecks(missingDeckNames(parsed.rows, []));
  const cards = createCards(
    planTsvImport({ rows: parsed.rows, cards: [], decks, defaultDeckId: PADRAO }),
    NOW,
  );
  const names = new Map(decks.map((deck) => [deck.id, deck.name]));

  it('o arquivo que sai tem os mesmos cartoes', () => {
    const again = parseTsv(toTsv(cards, names));

    expect(again.rows).toHaveLength(5);
    expect(again.skipped).toBe(0);
    expect(new Set(again.rows.map((row) => row.deckName))).toEqual(
      new Set(['Programação', 'Cálculo I']),
    );
  });

  it('reimportar o proprio arquivo nao cria nem muda nada', () => {
    const rows = parseTsv(toTsv(cards, names)).rows;

    expect(missingDeckNames(rows, decks)).toEqual([]);

    const plan = planTsvImport({ rows, cards, decks, defaultDeckId: PADRAO });

    expect(plan.created).toEqual([]);
    expect(plan.updated).toEqual([]);
    expect(plan.unchanged).toBe(5);
    expect(plan.unresolved).toBe(0);
  });

  it('reimportar o arquivo original (ja revisado) preserva o estado do FSRS', () => {
    // Um cartao ja respondido: estabilidade e vencimento no futuro.
    const revisado = answer(cards[0] as Card, 3, NOW).card;
    const atual = [revisado, ...cards.slice(1)];

    const plan = planTsvImport({
      rows: parseTsv(ANKI_FILE).rows,
      cards: atual,
      decks,
      defaultDeckId: PADRAO,
    });

    // O arquivo nao tem nada de novo, entao nada e tocado.
    expect(plan.created).toEqual([]);
    expect(plan.updated).toEqual([]);
    expect(plan.unchanged).toBe(5);

    // E o cartao revisado segue com o que tinha.
    expect(revisado.stability).toBeGreaterThan(0);
    expect(revisado.due).toBeGreaterThan(NOW);
  });

  it('o verso corrigido no arquivo atualiza o cartao sem mexer na memoria', () => {
    const revisado = answer(cards[0] as Card, 3, NOW).card;
    const corrigido = ANKI_FILE.replace(
      'Uma variável que guarda um endereço de memória',
      'Uma variável que guarda o endereço de outra',
    );

    const plan = planTsvImport({
      rows: parseTsv(corrigido).rows,
      cards: [revisado, ...cards.slice(1)],
      decks,
      defaultDeckId: PADRAO,
    });

    expect(plan.updated).toEqual([
      {
        id: revisado.id,
        back: 'Uma variável que guarda o endereço de outra',
        ...basicCardFields(),
      },
    ]);
    expect(plan.created).toEqual([]);
    expect(plan.unchanged).toBe(4);
  });

  it('o mesmo arquivo em outro baralho novo cria outros cartoes', () => {
    const outro = ANKI_FILE.replace(/Programação/g, 'Linguagem C');
    const rows = parseTsv(outro).rows;
    const faltando = missingDeckNames(rows, decks);

    expect(faltando).toEqual(['Linguagem C']);

    const comNovos = [...decks, ...createDecks(faltando).map((deck) => ({ ...deck, id: 'd9' }))];
    const plan = planTsvImport({ rows, cards, decks: comNovos, defaultDeckId: PADRAO });

    // As 3 de "Linguagem C" sao novas; as 2 de Cálculo I ja existiam.
    expect(plan.created).toHaveLength(3);
    expect(plan.unchanged).toBe(2);
  });
});

describe('backup em JSON com cartoes', () => {
  const parsed = parseTsv(ANKI_FILE);
  const decks = createDecks(missingDeckNames(parsed.rows, []));
  const cards = createCards(
    planTsvImport({ rows: parsed.rows, cards: [], decks, defaultDeckId: PADRAO }),
    NOW,
  );

  /** Um estudo de verdade: os 5 respondidos, um deles duas vezes. */
  const run = runSession(
    buildReviewQueue(queueInput(cards)),
    (card) => (card.id === 'c1' && card.reps === 0 ? 1 : 3),
    NOW,
  );

  const data: BackupData = {
    subjects: [],
    lessons: [],
    sessions: [],
    questionLogs: [],
    scheduledReviews: [],
    decks,
    cards: [...run.cards.values()],
    reviewLogs: run.logs,
  };

  const text = JSON.stringify(buildBackup(data, { exportedAt: NOW, appVersion: '1.0.0' }));

  it('o arquivo volta com os cartoes e o historico iguaizinhos', () => {
    const result = parseBackup(text);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.parsed.skipped).toBe(0);
    expect(result.parsed.file.data.cards).toEqual(data.cards);
    expect(result.parsed.file.data.reviewLogs).toEqual(data.reviewLogs);
    // O cartao errado tem duas linhas de historico; os outros, uma.
    expect(result.parsed.file.data.reviewLogs).toHaveLength(6);
  });

  it('importar de volta no mesmo aparelho nao muda nada', () => {
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const cartoes = mergeRecords(data.cards, result.parsed.file.data.cards);
    const historico = mergeRecords(data.reviewLogs, result.parsed.file.data.reviewLogs);

    expect(cartoes).toEqual({ changed: [], added: 0, updated: 0 });
    expect(historico).toEqual({ changed: [], added: 0, updated: 0 });
  });

  it('importar num aparelho vazio traz tudo, e duas vezes nao duplica', () => {
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const primeira = mergeRecords([] as Card[], result.parsed.file.data.cards);
    expect(primeira.added).toBe(5);

    const logs = mergeRecords([] as ReviewLog[], result.parsed.file.data.reviewLogs);
    expect(logs.added).toBe(6);

    // O que acabou de entrar, entrando de novo: nada a gravar.
    const segunda = mergeRecords(primeira.changed, result.parsed.file.data.cards);
    const logsDeNovo = mergeRecords(logs.changed, result.parsed.file.data.reviewLogs);

    expect(segunda.changed).toEqual([]);
    expect(logsDeNovo.changed).toEqual([]);
  });

  it('o aparelho que revisou depois ganha do arquivo', () => {
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // No outro celular, o mesmo cartao foi revisado mais tarde.
    const maisNovo = [...data.cards].map((card) =>
      card.id === 'c2'
        ? { ...card, back: 'verso mais novo', updatedAt: card.updatedAt + 1000 }
        : card,
    );

    const juntado = mergeRecords(maisNovo, result.parsed.file.data.cards);
    expect(juntado.changed).toEqual([]);

    const aoContrario = mergeRecords(data.cards, maisNovo);
    expect(aoContrario.updated).toBe(1);
    expect(aoContrario.changed[0]?.back).toBe('verso mais novo');
  });

  it('a fila do dia seguinte sai certa depois de restaurar o backup', () => {
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const restaurados = result.parsed.file.data.cards;
    const amanha = startOfDay(NOW) + DAY_MS + 9 * 60 * 60 * 1000;

    const contas = queueCounts(
      queueInput(restaurados, { now: amanha, logs: result.parsed.file.data.reviewLogs }),
    );

    // Amanha nao ha cartao novo (todos foram vistos) e nada vence ainda.
    expect(contas.fresh).toBe(0);
    expect(contas.total).toBe(contas.due);
  });
});

/**
 * O caminho de um cartao de multipla escolha, do arquivo ate a resposta.
 *
 * Aqui o que importa nao e o FSRS (ja testado acima), e sim a costura nova:
 * o arquivo descreve alternativas, o cartao guarda a correta tambem no verso,
 * a ordem na tela e sempre a mesma enquanto a revisao nao muda, e errar vale
 * "de novo" sem a pessoa escolher nota nenhuma.
 */
describe('multipla escolha, do arquivo ate a resposta', () => {
  const ARQUIVO = [
    '#separator:tab',
    '#html:true',
    'Onde vive a variável local?\t*Na pilha|No heap|No segmento de dados\tProgramação\tEla morre quando a função retorna.',
    'O que `free` devolve?\t*Nada|O ponteiro|O tamanho\tProgramação',
    'Qual delas aloca memória?\t`malloc`|`sizeof`|*Todas as anteriores\tProgramação',
  ].join('\n');

  const decks = createDecks(['Programação']);
  const rows = parseTsv(ARQUIVO).rows;
  const plan = planTsvImport({ rows, cards: [], decks, defaultDeckId: PADRAO });
  const cards = createCards(plan, NOW);

  it('o arquivo vira tres cartoes de multipla escolha', () => {
    expect(cards).toHaveLength(3);
    expect(cards.every((card) => card.kind === 'choice')).toBe(true);
    expect(cards[0]?.choices.map((choice) => choice.text)).toEqual([
      'Na pilha',
      'No heap',
      'No segmento de dados',
    ]);
  });

  it('a correta tambem fica no verso, que e o que o resto do app le', () => {
    expect(cards[0]?.back).toBe('Na pilha');
    expect(cards[0]?.correctChoiceId).toBe('a');
  });

  it('a explicacao da quarta coluna chega no cartao', () => {
    expect(cards[0]?.explanation).toBe('Ela morre quando a função retorna.');
    expect(cards[1]?.explanation).toBe('');
  });

  it('"todas as anteriores" nao e embaralhada', () => {
    expect(cards[2]?.shuffleChoices).toBe(false);
    expect(presentChoices(cards[2] as Card, 'qualquer').map((c) => c.text)).toEqual([
      '`malloc`',
      '`sizeof`',
      'Todas as anteriores',
    ]);
  });

  it('a ordem na tela nao muda enquanto a revisao e a mesma', () => {
    const card = cards[0] as Card;
    const seed = `${card.id}:${card.reps}`;

    expect(presentChoices(card, seed)).toEqual(presentChoices(card, seed));
  });

  it('errar a alternativa devolve o cartao para o fim da fila', () => {
    const card = cards[0] as Card;
    const errada = card.choices.find((choice) => choice.id !== card.correctChoiceId);

    expect(isChoiceCorrect(card, errada?.id ?? null)).toBe(false);

    // Errou: a sessao registra "de novo" sem perguntar nota nenhuma.
    let session = startSession(cards.map((item) => item.id));
    session = revealAnswer(session);
    session = answerCard(session, 1);

    expect(currentCardId(session)).toBe(cards[1]?.id);
    expect(session.queue.at(-1)).toBe(card.id);
    expect(session.reviewed).toBe(0);
  });

  it('acertar fecha o cartao com a nota de acerto', () => {
    const card = cards[0] as Card;

    expect(isChoiceCorrect(card, card.correctChoiceId)).toBe(true);

    const depois = answer(card, 3, NOW).card;

    expect(depois.state).toBe(2);
    expect(depois.due).toBeGreaterThan(NOW);
    // Corrigir a memoria do cartao nao mexe nas alternativas.
    expect(depois.choices).toEqual(card.choices);
  });

  it('exportar e reimportar nao duplica nem perde alternativa', () => {
    const nomes = new Map(decks.map((deck) => [deck.id, deck.name]));
    const texto = toTsv(cards, nomes);
    const devolta = planTsvImport({
      rows: parseTsv(texto).rows,
      cards,
      decks,
      defaultDeckId: PADRAO,
    });

    expect(devolta.created).toEqual([]);
    expect(devolta.updated).toEqual([]);
    expect(devolta.unchanged).toBe(3);
  });

  it('o arquivo para o Anki achata a escolha, e isso e esperado', () => {
    const nomes = new Map(decks.map((deck) => [deck.id, deck.name]));
    const texto = toTsv(cards, nomes, 'anki');
    const lido = parseTsv(texto).rows;

    expect(lido.every((row) => row.kind === 'basic')).toBe(true);
    expect(lido[0]?.front).toContain('a) Na pilha');
    expect(lido[0]?.back).toContain('Resposta: Na pilha');
  });
});
