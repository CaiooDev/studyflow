import { describe, expect, it } from 'vitest';
import {
  countBetween,
  dailyTotals,
  dayTotal,
  lastDaysRange,
  segmentOverlap,
  sliceByDay,
  totalBetween,
  totalEver,
  totalsBySubject,
} from './index.ts';
import { HOUR_MS, MINUTE_MS, shiftDay, startOfDay } from '../time.ts';

/** Datas montadas no fuso do aparelho, para os testes passarem em qualquer lugar. */
const HOJE = new Date(2026, 2, 10, 15, 0).getTime();
const DIA = startOfDay(HOJE);

function at(day: number, hour: number, minute = 0): number {
  const date = new Date(day);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

/** Sessao de uma materia, com um trecho so. */
function session(start: number, end: number, subjectId: string | null = null) {
  return { subjectId, segments: [{ start, end }] };
}

describe('segmentOverlap', () => {
  const janelaInicio = at(DIA, 8);
  const janelaFim = at(DIA, 12);

  it('conta o trecho inteiro quando ele cabe na janela', () => {
    expect(segmentOverlap({ start: at(DIA, 9), end: at(DIA, 10) }, janelaInicio, janelaFim)).toBe(
      HOUR_MS,
    );
  });

  it('corta o que sobra para fora da janela', () => {
    expect(segmentOverlap({ start: at(DIA, 7), end: at(DIA, 9) }, janelaInicio, janelaFim)).toBe(
      HOUR_MS,
    );
    expect(segmentOverlap({ start: at(DIA, 11), end: at(DIA, 14) }, janelaInicio, janelaFim)).toBe(
      HOUR_MS,
    );
  });

  it('da zero para trecho totalmente fora', () => {
    expect(segmentOverlap({ start: at(DIA, 5), end: at(DIA, 6) }, janelaInicio, janelaFim)).toBe(0);
    expect(segmentOverlap({ start: at(DIA, 13), end: at(DIA, 14) }, janelaInicio, janelaFim)).toBe(
      0,
    );
  });

  it('o fim da janela nao conta (janela aberta no fim)', () => {
    expect(segmentOverlap({ start: janelaFim, end: at(DIA, 13) }, janelaInicio, janelaFim)).toBe(0);
  });
});

describe('totalBetween', () => {
  it('soma todos os trechos de todas as sessoes', () => {
    const sessoes = [
      {
        segments: [
          { start: at(DIA, 8), end: at(DIA, 9) },
          { start: at(DIA, 10), end: at(DIA, 11) },
        ],
      },
      session(at(DIA, 14), at(DIA, 14, 30)),
    ];

    expect(totalBetween(sessoes, DIA, shiftDay(DIA, 1))).toBe(2 * HOUR_MS + 30 * MINUTE_MS);
  });

  it('da zero sem sessao nenhuma', () => {
    expect(totalBetween([], DIA, shiftDay(DIA, 1))).toBe(0);
  });
});

describe('sessao que passa da meia-noite', () => {
  // 23:30 de um dia ate 00:30 do dia seguinte.
  const virada = session(at(DIA, 23, 30), at(shiftDay(DIA, 1), 0, 30));

  it('entra metade em cada dia', () => {
    expect(dayTotal([virada], DIA)).toBe(30 * MINUTE_MS);
    expect(dayTotal([virada], shiftDay(DIA, 1))).toBe(30 * MINUTE_MS);
  });

  it('continua valendo uma hora no total', () => {
    expect(totalEver([virada])).toBe(HOUR_MS);
    expect(dayTotal([virada], DIA) + dayTotal([virada], shiftDay(DIA, 1))).toBe(
      totalEver([virada]),
    );
  });

  it('e contada como sessao nos dois dias', () => {
    expect(countBetween([virada], DIA, shiftDay(DIA, 1))).toBe(1);
    expect(countBetween([virada], shiftDay(DIA, 1), shiftDay(DIA, 2))).toBe(1);
  });

  it('e contada uma vez so numa janela que cobre os dois dias', () => {
    expect(countBetween([virada], DIA, shiftDay(DIA, 2))).toBe(1);
  });
});

describe('dailyTotals', () => {
  const sessoes = [
    session(at(DIA, 9), at(DIA, 10)),
    session(at(shiftDay(DIA, -2), 20), at(shiftDay(DIA, -2), 22)),
  ];

  it('devolve um dia por posicao, do mais antigo para hoje', () => {
    const dias = dailyTotals(sessoes, HOJE, 7);

    expect(dias).toHaveLength(7);
    expect(dias[0]?.day).toBe(shiftDay(DIA, -6));
    expect(dias[6]?.day).toBe(DIA);
  });

  it('marca zero nos dias sem estudo', () => {
    const dias = dailyTotals(sessoes, HOJE, 7);

    expect(dias[6]?.ms).toBe(HOUR_MS);
    expect(dias[4]?.ms).toBe(2 * HOUR_MS);
    expect(dias[5]?.ms).toBe(0);
    expect(dias[0]?.ms).toBe(0);
  });

  it('soma o mesmo que a janela dos ultimos dias', () => {
    const { from, to } = lastDaysRange(HOJE, 7);
    const soma = dailyTotals(sessoes, HOJE, 7).reduce((total, dia) => total + dia.ms, 0);

    expect(soma).toBe(totalBetween(sessoes, from, to));
  });
});

describe('lastDaysRange', () => {
  it('cobre de seis dias atras ate o fim de hoje', () => {
    expect(lastDaysRange(HOJE, 7)).toEqual({ from: shiftDay(DIA, -6), to: shiftDay(DIA, 1) });
  });

  it('com um dia, cobre so hoje', () => {
    expect(lastDaysRange(HOJE, 1)).toEqual({ from: DIA, to: shiftDay(DIA, 1) });
  });
});

describe('totalsBySubject', () => {
  const sessoes = [
    session(at(DIA, 8), at(DIA, 9), 'calculo'),
    session(at(DIA, 10), at(DIA, 11), 'calculo'),
    session(at(DIA, 14), at(DIA, 14, 30), 'fisica'),
    session(at(DIA, 16), at(DIA, 16, 30), null),
    // Fora da janela de hoje.
    session(at(shiftDay(DIA, -3), 8), at(shiftDay(DIA, -3), 12), 'fisica'),
  ];
  const totais = totalsBySubject(sessoes, DIA, shiftDay(DIA, 1));

  it('agrupa por materia e ordena da maior para a menor', () => {
    expect(totais.map((item) => item.subjectId)).toEqual(['calculo', 'fisica', null]);
    expect(totais[0]?.ms).toBe(2 * HOUR_MS);
  });

  it('junta num grupo so o estudo sem materia', () => {
    expect(totais.find((item) => item.subjectId === null)?.ms).toBe(30 * MINUTE_MS);
  });

  it('ignora o que ficou fora da janela', () => {
    expect(totais.find((item) => item.subjectId === 'fisica')?.ms).toBe(30 * MINUTE_MS);
  });

  it('devolve fatias que somam o periodo inteiro', () => {
    const soma = totais.reduce((total, item) => total + item.ratio, 0);
    expect(soma).toBeCloseTo(1);
  });

  it('nao lista materia sem tempo no periodo', () => {
    expect(totalsBySubject(sessoes, shiftDay(DIA, -1), DIA)).toEqual([]);
  });
});

describe('sliceByDay', () => {
  it('devolve um pedaco so para sessao que cabe no dia', () => {
    const slices = sliceByDay(session(at(DIA, 9), at(DIA, 10, 30)));

    expect(slices).toHaveLength(1);
    expect(slices[0]).toEqual({
      day: DIA,
      start: at(DIA, 9),
      end: at(DIA, 10, 30),
      ms: HOUR_MS + 30 * MINUTE_MS,
    });
  });

  it('divide na meia-noite, cortando os horarios na virada', () => {
    const amanha = shiftDay(DIA, 1);
    const slices = sliceByDay(session(at(DIA, 23, 30), at(amanha, 0, 30)));

    expect(slices).toHaveLength(2);
    expect(slices[0]).toEqual({
      day: DIA,
      start: at(DIA, 23, 30),
      end: amanha,
      ms: 30 * MINUTE_MS,
    });
    expect(slices[1]).toEqual({
      day: amanha,
      start: amanha,
      end: at(amanha, 0, 30),
      ms: 30 * MINUTE_MS,
    });
  });

  it('nao cria pedaco vazio quando a sessao termina na meia-noite', () => {
    const slices = sliceByDay(session(at(DIA, 23), shiftDay(DIA, 1)));

    expect(slices).toHaveLength(1);
    expect(slices[0]?.day).toBe(DIA);
  });

  it('pula os dias em que a sessao nao teve nenhum trecho', () => {
    // Pausa longa: um trecho hoje e outro depois de amanha.
    const slices = sliceByDay({
      segments: [
        { start: at(DIA, 9), end: at(DIA, 10) },
        { start: at(shiftDay(DIA, 2), 9), end: at(shiftDay(DIA, 2), 10) },
      ],
    });

    expect(slices.map((slice) => slice.day)).toEqual([DIA, shiftDay(DIA, 2)]);
  });

  it('soma o mesmo que a sessao inteira', () => {
    const sessao = session(at(DIA, 22), at(shiftDay(DIA, 1), 2));
    const soma = sliceByDay(sessao).reduce((total, slice) => total + slice.ms, 0);

    expect(soma).toBe(totalEver([sessao]));
  });

  it('devolve lista vazia para sessao sem trecho', () => {
    expect(sliceByDay({ segments: [] })).toEqual([]);
  });
});

describe('historico e estatisticas contam o mesmo', () => {
  /**
   * Gerador simples e previsivel (sem Math.random, para o teste nunca mudar de
   * resultado entre execucoes).
   */
  function pseudoRandom(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
  }

  /** Sessoes espalhadas por 20 dias, varias atravessando a meia-noite. */
  function fakeSessions() {
    const random = pseudoRandom(7);
    const sessions = [];

    for (let index = 0; index < 60; index += 1) {
      // De ontem para tras: assim nenhuma sessao gerada passa do fim de hoje,
      // que e onde as janelas das estatisticas terminam.
      const day = shiftDay(DIA, -1 - Math.floor(random() * 19));
      const startHour = Math.floor(random() * 24);
      const minutes = 5 + Math.floor(random() * 300);
      const start = at(day, startHour) + Math.floor(random() * 60) * MINUTE_MS;

      sessions.push({
        subjectId: index % 3 === 0 ? null : `materia-${index % 3}`,
        segments: [{ start, end: start + minutes * MINUTE_MS }],
      });
    }

    return sessions;
  }

  const sessions = fakeSessions();

  it('o total de cada dia no historico e o mesmo do grafico', () => {
    // Historico: cada sessao dividida por dia, somada dia a dia.
    const historyByDay = new Map<number, number>();
    for (const session of sessions) {
      for (const slice of sliceByDay(session)) {
        historyByDay.set(slice.day, (historyByDay.get(slice.day) ?? 0) + slice.ms);
      }
    }

    // Estatisticas: a janela de cada dia dos ultimos 30.
    for (const { day, ms } of dailyTotals(sessions, HOJE, 30)) {
      expect(ms).toBe(historyByDay.get(day) ?? 0);
    }
  });

  it('a soma dos dias e o tempo total, sem perder nem repetir nada', () => {
    const porDia = dailyTotals(sessions, HOJE, 60).reduce((total, dia) => total + dia.ms, 0);
    expect(porDia).toBe(totalEver(sessions));
  });

  it('a soma das materias e o tempo total do periodo', () => {
    const { from, to } = lastDaysRange(HOJE, 30);
    const porMateria = totalsBySubject(sessions, from, to).reduce(
      (total, item) => total + item.ms,
      0,
    );

    expect(porMateria).toBe(totalBetween(sessions, from, to));
  });
});
