import { describe, expect, it } from 'vitest';
import {
  cardsFileName,
  htmlToText,
  missingDeckNames,
  parseTsv,
  parseTsvHeaders,
  planTsvImport,
  textToHtml,
  toTsv,
  TSV_HEADER_LINES,
} from './tsv.ts';
import type { PlanCard, PlanDeck, TsvExportCard } from './tsv.ts';
import { formatChoiceField, parseChoiceField } from './tsv.ts';
import { basicCardFields } from './choice.ts';

const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);

const DEFAULT_DECK = 'baralho-padrao';

function deck(id: string, name: string, deletedAt: number | null = null): PlanDeck {
  return { id, name, deletedAt };
}

function existing(id: string, patch: Partial<PlanCard> = {}): PlanCard {
  return {
    id,
    deckId: DEFAULT_DECK,
    front: 'frente',
    back: 'verso',
    ...basicCardFields(),
    deletedAt: null,
    ...patch,
  };
}

describe('htmlToText', () => {
  it('traz o <br> de volta como quebra de linha', () => {
    expect(htmlToText('a<br>b')).toBe('a\nb');
    expect(htmlToText('a<br/>b')).toBe('a\nb');
    expect(htmlToText('a<br />b')).toBe('a\nb');
    expect(htmlToText('a<BR>b')).toBe('a\nb');
  });

  it('desfaz os codigos de HTML, na ordem certa', () => {
    expect(htmlToText('A &amp; B')).toBe('A & B');
    expect(htmlToText('&lt;div&gt;')).toBe('<div>');
    expect(htmlToText('&quot;sim&quot;')).toBe('"sim"');
    // "&amp;lt;" veio de um "&lt;" escrito como texto: tem que voltar assim.
    expect(htmlToText('&amp;lt;')).toBe('&lt;');
  });
});

describe('textToHtml', () => {
  it('escreve a quebra de linha como <br> e protege os sinais', () => {
    expect(textToHtml('a\nb')).toBe('a<br>b');
    expect(textToHtml('A & B')).toBe('A &amp; B');
    expect(textToHtml('<div>')).toBe('&lt;div&gt;');
  });

  it('troca o TAB por espaco, para nao partir a linha em colunas', () => {
    expect(textToHtml('a\tb')).toBe('a b');
  });

  it('e o caminho de volta do htmlToText', () => {
    const text = 'A & B\n<div> "x"';

    expect(htmlToText(textToHtml(text))).toBe(text);
  });
});

describe('parseTsv', () => {
  it('le frente, verso e materia', () => {
    const result = parseTsv('malloc\taloca memória\tProgramação\n');

    expect(result.rows).toEqual([
      {
        front: 'malloc',
        back: 'aloca memória',
        deckName: 'Programação',
        ...basicCardFields(),
      },
    ]);
    expect(result.skipped).toBe(0);
  });

  it('ignora cabecalhos e linhas em branco sem contar como erro', () => {
    const result = parseTsv(
      ['#separator:tab', '#html:true', '', 'a\tb', '   ', 'c\td', ''].join('\n'),
    );

    expect(result.rows).toHaveLength(2);
    expect(result.skipped).toBe(0);
  });

  it('conta como descartada a linha sem verso', () => {
    const result = parseTsv(['a\tb', 'so a frente', 'x\t  ', '\tso o verso'].join('\n'));

    expect(result.rows).toHaveLength(1);
    expect(result.skipped).toBe(3);
  });

  it('deixa a materia como null quando a coluna esta vazia', () => {
    const result = parseTsv('a\tb\t\nc\td\tMatéria');

    expect(result.rows[0]?.deckName).toBeNull();
    expect(result.rows[1]).toEqual({
      front: 'c',
      back: 'd',
      deckName: 'Matéria',
      ...basicCardFields(),
    });
  });

  it('a quarta coluna e a explicacao; da quinta em diante nada e lido', () => {
    const result = parseTsv('a\tb\tMatéria\tPorque sim\tsobra');

    expect(result.rows[0]).toMatchObject({ back: 'b', explanation: 'Porque sim' });
  });

  it('aceita acentos, <br> e fim de linha do Windows', () => {
    const result = parseTsv('Pergunta é?\tLinha 1<br>Linha 2\tMatéria\r\n');

    expect(result.rows[0]).toEqual({
      front: 'Pergunta é?',
      back: 'Linha 1\nLinha 2',
      deckName: 'Matéria',
      ...basicCardFields(),
    });
  });
});

describe('toTsv', () => {
  function card(patch: Partial<TsvExportCard> = {}): TsvExportCard {
    return {
      deckId: DEFAULT_DECK,
      front: 'a',
      back: 'b',
      ...basicCardFields(),
      createdAt: NOW,
      deletedAt: null,
      ...patch,
    };
  }

  it('escreve o cabecalho e uma linha por cartao', () => {
    const text = toTsv(
      [card({ deckId: 's1', front: 'malloc', back: 'aloca\nmemória' })],
      new Map([['s1', 'Programação']]),
    );

    expect(text.split('\n')).toEqual([
      ...TSV_HEADER_LINES,
      'malloc\taloca<br>memória\tProgramação',
      '',
    ]);
  });

  it('deixa a materia em branco no cartao sem materia', () => {
    const text = toTsv([card()], new Map());

    // Sem `trim`: a terceira coluna vazia e justamente o TAB do fim da linha.
    expect(text.split('\n')[TSV_HEADER_LINES.length]).toBe('a\tb\t');
  });

  it('nao exporta cartao excluido', () => {
    const text = toTsv([card({ deletedAt: NOW })], new Map());

    expect(text.trim().split('\n')).toEqual([...TSV_HEADER_LINES]);
  });

  it('agrupa por materia e, dentro dela, pela ordem de criacao', () => {
    const names = new Map([
      ['s1', 'Banco'],
      ['s2', 'Algoritmos'],
    ]);

    const text = toTsv(
      [
        card({ deckId: 's1', front: 'b1', createdAt: NOW + 2 }),
        card({ deckId: 's2', front: 'a2', createdAt: NOW + 1 }),
        card({ deckId: 's2', front: 'a1', createdAt: NOW }),
      ],
      names,
    );

    expect(
      text
        .trim()
        .split('\n')
        .slice(TSV_HEADER_LINES.length)
        .map((line) => line.split('\t')[0]),
    ).toEqual(['a1', 'a2', 'b1']);
  });

  it('o que sai volta igual pelo parseTsv', () => {
    const text = toTsv(
      [card({ deckId: 's1', front: 'A & B', back: 'linha 1\nlinha 2' })],
      new Map([['s1', 'Matéria']]),
    );

    expect(parseTsv(text).rows).toEqual([
      { front: 'A & B', back: 'linha 1\nlinha 2', deckName: 'Matéria', ...basicCardFields() },
    ]);
  });
});

describe('missingDeckNames', () => {
  it('devolve so os baralhos que faltam, sem repetir', () => {
    const rows = parseTsv(
      ['a\tb\tCálculo I', 'c\td\tcálculo i', 'e\tf\tBanco', 'g\th', 'i\tj\tBanco'].join('\n'),
    ).rows;

    expect(missingDeckNames(rows, [deck('s1', 'cálculo I')])).toEqual(['Banco']);
    expect(missingDeckNames(rows, [])).toEqual(['Cálculo I', 'Banco']);
  });

  it('baralho excluido nao conta como existente', () => {
    const rows = parseTsv('a\tb\tBanco').rows;

    expect(missingDeckNames(rows, [deck('s1', 'Banco', NOW)])).toEqual(['Banco']);
  });
});

describe('planTsvImport', () => {
  it('cria o que nao existe', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\taloca\tProgramação').rows,
      cards: [],
      defaultDeckId: DEFAULT_DECK,
      decks: [deck('s1', 'Programação')],
    });

    expect(plan.created).toEqual([
      { deckId: 's1', front: 'malloc', back: 'aloca', ...basicCardFields() },
    ]);
    expect(plan.updated).toEqual([]);
    expect(plan.unchanged).toBe(0);
  });

  it('atualiza so o verso de um cartao que ja existe', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\taloca memória\tProgramação').rows,
      cards: [existing('c1', { deckId: 's1', front: 'Malloc', back: 'antigo' })],
      defaultDeckId: DEFAULT_DECK,
      decks: [deck('s1', 'Programação')],
    });

    expect(plan.updated).toEqual([{ id: 'c1', back: 'aloca memória', ...basicCardFields() }]);
    expect(plan.created).toEqual([]);
  });

  it('reimportar o mesmo arquivo nao muda nada', () => {
    const rows = parseTsv('malloc\taloca\tProgramação').rows;
    const plan = planTsvImport({
      rows,
      cards: [existing('c1', { deckId: 's1', front: 'malloc', back: 'aloca' })],
      defaultDeckId: DEFAULT_DECK,
      decks: [deck('s1', 'Programação')],
    });

    expect(plan).toEqual({
      created: [],
      updated: [],
      duplicates: 0,
      unchanged: 1,
      unresolved: 0,
    });
  });

  it('a mesma frente em baralhos diferentes sao dois cartoes', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\taloca\tProgramação\nmalloc\toutra coisa\tBanco').rows,
      cards: [existing('c1', { deckId: 's1', front: 'malloc', back: 'aloca' })],
      defaultDeckId: DEFAULT_DECK,
      decks: [deck('s1', 'Programação'), deck('s2', 'Banco')],
    });

    expect(plan.created).toEqual([
      { deckId: 's2', front: 'malloc', back: 'outra coisa', ...basicCardFields() },
    ]);
    expect(plan.unchanged).toBe(1);
  });

  it('linha repetida no proprio arquivo nao cria dois cartoes: vale a ultima', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\tprimeiro\nmalloc\tsegundo').rows,
      cards: [],
      defaultDeckId: DEFAULT_DECK,
      decks: [],
    });

    expect(plan.created).toEqual([
      { deckId: DEFAULT_DECK, front: 'malloc', back: 'segundo', ...basicCardFields() },
    ]);
    expect(plan.duplicates).toBe(1);
  });

  it('linha repetida tambem corrige a decisao de "nada a fazer"', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\tigual\nmalloc\tdiferente').rows,
      cards: [existing('c1', { front: 'malloc', back: 'igual' })],
      defaultDeckId: DEFAULT_DECK,
      decks: [],
    });

    expect(plan.updated).toEqual([{ id: 'c1', back: 'diferente', ...basicCardFields() }]);
    expect(plan.unchanged).toBe(0);
    expect(plan.duplicates).toBe(1);
  });

  it('cartao excluido nao e reaproveitado: entra um novo', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\taloca').rows,
      cards: [existing('c1', { front: 'malloc', back: 'aloca', deletedAt: NOW })],
      defaultDeckId: DEFAULT_DECK,
      decks: [],
    });

    expect(plan.created).toHaveLength(1);
    expect(plan.updated).toEqual([]);
  });

  it('conta a linha cujo baralho nao existe, em vez de adivinhar', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\taloca\tFantasma').rows,
      cards: [],
      defaultDeckId: DEFAULT_DECK,
      decks: [],
    });

    expect(plan.created).toEqual([]);
    expect(plan.unresolved).toBe(1);
  });

  it('o estado do FSRS nunca aparece no plano: so o conteudo muda', () => {
    const plan = planTsvImport({
      rows: parseTsv('malloc\tnovo verso').rows,
      cards: [existing('c1', { front: 'malloc', back: 'antigo' })],
      defaultDeckId: DEFAULT_DECK,
      decks: [],
    });

    // Nenhum campo de agendamento (`due`, `stability`, `reps`...) na lista: o
    // que o importador grava e so o que estava escrito no arquivo.
    expect(Object.keys(plan.updated[0] ?? {}).sort()).toEqual([
      'back',
      'choices',
      'correctChoiceId',
      'explanation',
      'id',
      'kind',
      'shuffleChoices',
    ]);
  });
});

describe('cardsFileName', () => {
  it('usa a data do aparelho no nome', () => {
    expect(cardsFileName(new Date(2026, 11, 8, 15, 0).getTime())).toBe(
      'studyflow-cartoes-2026-12-08.tsv',
    );
  });
});

describe('multipla escolha no TSV', () => {
  function card(patch: Partial<TsvExportCard> = {}): TsvExportCard {
    return {
      deckId: DEFAULT_DECK,
      front: 'a',
      back: 'b',
      ...basicCardFields(),
      createdAt: NOW,
      deletedAt: null,
      ...patch,
    };
  }

  const LINHA = 'Quem aloca na pilha?\t*O compilador|O programador|O sistema\tProgramação';

  it('le a pergunta, as alternativas e a correta', () => {
    const row = parseTsv(LINHA).rows[0];

    expect(row).toMatchObject({
      front: 'Quem aloca na pilha?',
      kind: 'choice',
      correctChoiceId: 'a',
      deckName: 'Programação',
      shuffleChoices: true,
    });
    expect(row?.choices).toEqual([
      { id: 'a', text: 'O compilador' },
      { id: 'b', text: 'O programador' },
      { id: 'c', text: 'O sistema' },
    ]);
  });

  it('o verso de um cartao de escolha e a alternativa correta', () => {
    // E o que faz a lista, a previa e a deduplicacao continuarem funcionando
    // sem saber que esse tipo de cartao existe.
    expect(parseTsv(LINHA).rows[0]?.back).toBe('O compilador');
  });

  it('a correta pode estar em qualquer posicao', () => {
    const row = parseTsv('P?\tA|B|*C\tMatéria').rows[0];

    expect(row).toMatchObject({ correctChoiceId: 'c', back: 'C' });
  });

  it('a quarta coluna vira a explicacao', () => {
    const row = parseTsv('P?\t*A|B\tMatéria\tPorque A é assim').rows[0];

    expect(row?.explanation).toBe('Porque A é assim');
  });

  it('"todas as anteriores" prende a ordem das alternativas', () => {
    const row = parseTsv('P?\tA|B|*Todas as anteriores\t').rows[0];

    expect(row?.shuffleChoices).toBe(false);
  });

  it('verso com | mas sem marca continua sendo verso comum', () => {
    const row = parseTsv('P?\tlista: a | b | c\t').rows[0];

    expect(row).toMatchObject({ kind: 'basic', back: 'lista: a | b | c' });
  });

  it('alternativa que comeca com asterisco de verdade e escrita com barra', () => {
    const row = parseTsv('P?\t*certa|\\*errada').rows[0];

    expect(row?.choices).toEqual([
      { id: 'a', text: 'certa' },
      { id: 'b', text: '*errada' },
    ]);
  });

  it('descarta a linha que quis ser escolha e nao deu', () => {
    // Uma alternativa so, alternativa vazia e alternativas repetidas: em todos
    // os casos a pessoa escreveu uma pergunta que nao da para responder.
    const result = parseTsv(['P?\t*so esta|', 'P?\t*igual|igual', 'P?\t*A|B|C|D|E|F|G'].join('\n'));

    expect(result.rows).toEqual([]);
    expect(result.skipped).toBe(3);
  });

  it('exporta no formato do StudyFlow e volta igual', () => {
    const rows = parseTsv(LINHA).rows;
    const plan = planTsvImport({
      rows,
      cards: [],
      decks: [deck('s1', 'Programação')],
      defaultDeckId: DEFAULT_DECK,
    });
    const criado = plan.created[0];

    const text = toTsv(
      [
        card({
          deckId: 's1',
          front: criado?.front ?? '',
          back: criado?.back ?? '',
          kind: 'choice',
          choices: criado?.choices ?? [],
          correctChoiceId: criado?.correctChoiceId ?? null,
        }),
      ],
      new Map([['s1', 'Programação']]),
    );

    expect(parseTsv(text).rows[0]).toMatchObject({
      front: 'Quem aloca na pilha?',
      kind: 'choice',
      back: 'O compilador',
    });
  });

  it('exportando para o Anki, a pergunta e as alternativas viram a frente', () => {
    const escolha = card({
      front: 'Quem aloca na pilha?',
      back: 'O compilador',
      kind: 'choice',
      choices: [
        { id: 'a', text: 'O compilador' },
        { id: 'b', text: 'O programador' },
      ],
      correctChoiceId: 'a',
      explanation: 'A pilha é gerida pelo compilador.',
    });

    const text = toTsv([escolha], new Map(), 'anki');
    const linha = text.split('\n')[TSV_HEADER_LINES.length] ?? '';
    const [frente, verso] = linha.split('\t');

    expect(frente).toBe('Quem aloca na pilha?<br>a) O compilador<br>b) O programador');
    expect(verso).toBe('Resposta: O compilador<br><br>A pilha é gerida pelo compilador.');
  });

  it('o arquivo do Anki nao volta a ser multipla escolha: e a troca desse formato', () => {
    const escolha = card({
      front: 'P?',
      back: 'A',
      kind: 'choice',
      choices: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctChoiceId: 'a',
    });

    const text = toTsv([escolha], new Map(), 'anki');

    expect(parseTsv(text).rows[0]).toMatchObject({ kind: 'basic' });
  });

  it('o nome do arquivo do Anki e outro', () => {
    const at = new Date(2026, 11, 8, 15, 0).getTime();

    expect(cardsFileName(at, 'anki')).toBe('studyflow-cartoes-anki-2026-12-08.tsv');
  });

  it('reimportar a mesma escolha nao muda nada', () => {
    const rows = parseTsv(LINHA).rows;
    const row = rows[0];
    const plan = planTsvImport({
      rows,
      cards: [
        existing('c1', {
          deckId: 's1',
          front: row?.front ?? '',
          back: row?.back ?? '',
          kind: 'choice',
          choices: row?.choices ?? [],
          correctChoiceId: row?.correctChoiceId ?? null,
        }),
      ],
      defaultDeckId: DEFAULT_DECK,
      decks: [deck('s1', 'Programação')],
    });

    expect(plan.unchanged).toBe(1);
    expect(plan.updated).toEqual([]);
    expect(plan.created).toEqual([]);
  });

  it('trocar uma alternativa no arquivo atualiza o cartao', () => {
    const plan = planTsvImport({
      rows: parseTsv('P?\t*A|B').rows,
      cards: [
        existing('c1', {
          front: 'P?',
          back: 'A',
          kind: 'choice',
          choices: [
            { id: 'a', text: 'A' },
            { id: 'b', text: 'Z' },
          ],
          correctChoiceId: 'a',
        }),
      ],
      decks: [],
      defaultDeckId: DEFAULT_DECK,
    });

    expect(plan.updated[0]).toMatchObject({
      id: 'c1',
      kind: 'choice',
      choices: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
    });
  });

  it('um cartao comum que vira escolha no arquivo e atualizado, nao duplicado', () => {
    const plan = planTsvImport({
      rows: parseTsv('P?\t*A|B').rows,
      cards: [existing('c1', { front: 'P?', back: 'A' })],
      defaultDeckId: DEFAULT_DECK,
      decks: [],
    });

    expect(plan.created).toEqual([]);
    expect(plan.updated[0]).toMatchObject({ id: 'c1', kind: 'choice' });
  });
});

describe('parseChoiceField', () => {
  it('sem separador, nao e escolha', () => {
    expect(parseChoiceField('verso comum')).toEqual({ kind: 'none' });
  });

  it('com separador e sem marca, nao e escolha', () => {
    expect(parseChoiceField('a | b')).toEqual({ kind: 'none' });
  });

  it('a primeira marca manda, se vierem duas', () => {
    expect(parseChoiceField('*a|*b')).toMatchObject({ correctIndex: 0 });
  });

  it('escreve de volta com a marca na correta', () => {
    const texto = formatChoiceField(
      [
        { id: 'a', text: 'Um' },
        { id: 'b', text: 'Dois' },
      ],
      'b',
    );

    expect(texto).toBe('Um|*Dois');
  });

  it('o separador dentro da alternativa vira barra', () => {
    expect(formatChoiceField([{ id: 'a', text: 'a|b' }], 'a')).toBe('*a/b');
  });

  it('o que escreve e o que le se entendem', () => {
    const choices = [
      { id: 'a', text: '*especial' },
      { id: 'b', text: 'normal' },
    ];

    const field = parseChoiceField(formatChoiceField(choices, 'b'));

    expect(field).toMatchObject({ texts: ['*especial', 'normal'], correctIndex: 1 });
  });
});

describe('parseTsvHeaders', () => {
  it('sem cabecalho, o baralho e a terceira coluna', () => {
    expect(parseTsvHeaders(['a\tb\tc'])).toEqual({ deckColumn: 2, deckName: null });
  });

  it('entende o "#deck column:3" do Anki', () => {
    expect(parseTsvHeaders(['#separator:tab', '#deck column:3'])).toEqual({
      deckColumn: 2,
      deckName: null,
    });
  });

  it('entende a coluna em outro lugar', () => {
    expect(parseTsvHeaders(['#deck column:5']).deckColumn).toBe(4);
  });

  it('entende o "#deck:Nome", que vale para o arquivo inteiro', () => {
    expect(parseTsvHeaders(['#deck:Inglês']).deckName).toBe('Inglês');
  });

  it('ignora cabecalho que nao e sobre baralho', () => {
    expect(parseTsvHeaders(['#notetype column:1', '#tags column:5'])).toEqual({
      deckColumn: 2,
      deckName: null,
    });
  });

  it('cabecalho torto nao estraga a leitura', () => {
    expect(parseTsvHeaders(['#deck column:abc', '#deck column:0'])).toEqual({
      deckColumn: 2,
      deckName: null,
    });
  });
});

describe('a coluna do baralho na leitura', () => {
  it('o "#deck:Nome" vale para a linha que nao tem terceira coluna', () => {
    const rows = parseTsv(['#deck:Inglês', 'cat\tgato', 'dog\tcachorro\tOutro'].join('\n')).rows;

    expect(rows.map((row) => row.deckName)).toEqual(['Inglês', 'Outro']);
  });

  it('respeita a coluna declarada pelo Anki', () => {
    const rows = parseTsv(['#deck column:4', 'cat\tgato\tetiqueta\tInglês'].join('\n')).rows;

    expect(rows[0]?.deckName).toBe('Inglês');
  });

  it('num arquivo do Anki com a coluna em outro lugar nao ha explicacao', () => {
    // A quarta coluna ali e do Anki (etiquetas), e nao a nossa explicacao.
    const rows = parseTsv(['#deck column:3', 'P?\t*A|B\tInglês\tporque A'].join('\n')).rows;
    const outro = parseTsv(['#deck column:5', 'P?\t*A|B\tx\ty\tInglês'].join('\n')).rows;

    expect(rows[0]?.explanation).toBe('porque A');
    expect(outro[0]?.explanation).toBe('');
  });
});

describe('a exportacao escreve o cabecalho do baralho', () => {
  it('o arquivo comeca dizendo que a terceira coluna e o baralho', () => {
    expect(TSV_HEADER_LINES).toContain('#deck column:3');
  });

  it('e o arquivo exportado volta inteiro numa releitura', () => {
    const cards: TsvExportCard[] = [
      {
        deckId: 'd1',
        front: 'cat',
        back: 'gato',
        ...basicCardFields(),
        createdAt: NOW,
        deletedAt: null,
      },
    ];

    const text = toTsv(cards, new Map([['d1', 'Inglês']]));
    const rows = parseTsv(text).rows;

    expect(rows).toEqual([
      { front: 'cat', back: 'gato', deckName: 'Inglês', ...basicCardFields() },
    ]);
  });
});
