import { describe, expect, it } from 'vitest';
import { languageOf, normalizeLangTag, pickVoice, speakableText } from './speech.ts';
import type { SpeechVoice } from './speech.ts';

function voice(name: string, lang: string, patch: Partial<SpeechVoice> = {}): SpeechVoice {
  return { name, lang, ...patch };
}

describe('normalizeLangTag', () => {
  it('arruma a escrita que os navegadores usam', () => {
    expect(normalizeLangTag('en_US')).toBe('en-US');
    expect(normalizeLangTag('EN-us')).toBe('en-US');
    expect(normalizeLangTag(' pt-br ')).toBe('pt-BR');
    expect(normalizeLangTag('en')).toBe('en');
  });

  it('texto vazio nao vira idioma nenhum', () => {
    expect(normalizeLangTag('   ')).toBe('');
  });
});

describe('languageOf', () => {
  it('tira a regiao', () => {
    expect(languageOf('en-US')).toBe('en');
    expect(languageOf('pt_br')).toBe('pt');
  });
});

describe('pickVoice', () => {
  it('prefere o idioma exato', () => {
    const voices = [voice('A', 'en-GB'), voice('B', 'en-US')];

    expect(pickVoice(voices, 'en-US')?.name).toBe('B');
  });

  it('aceita a mesma lingua em outra regiao', () => {
    // Sotaque trocado e melhor que ler ingles com voz portuguesa.
    const voices = [voice('A', 'pt-BR'), voice('B', 'en-GB')];

    expect(pickVoice(voices, 'en-US')?.name).toBe('B');
  });

  it('nao devolve voz de outra lingua', () => {
    expect(pickVoice([voice('A', 'pt-BR')], 'ja-JP')).toBeNull();
  });

  it('entre duas iguais, fica com a instalada no aparelho', () => {
    const voices = [
      voice('Remota', 'en-US', { localService: false, default: true }),
      voice('Local', 'en-US', { localService: true }),
    ];

    expect(pickVoice(voices, 'en-US')?.name).toBe('Local');
  });

  it('empatado o resto, fica com a padrao do sistema', () => {
    const voices = [
      voice('Outra', 'en-US', { localService: true }),
      voice('Padrao', 'en-US', { localService: true, default: true }),
    ];

    expect(pickVoice(voices, 'en-US')?.name).toBe('Padrao');
  });

  it('o idioma exato ganha da local de outra regiao', () => {
    const voices = [
      voice('GB local', 'en-GB', { localService: true }),
      voice('US remota', 'en-US', { localService: false }),
    ];

    expect(pickVoice(voices, 'en-US')?.name).toBe('US remota');
  });

  it('lista vazia ou idioma vazio devolvem nada', () => {
    expect(pickVoice([], 'en-US')).toBeNull();
    expect(pickVoice([voice('A', 'en-US')], '')).toBeNull();
  });
});

describe('speakableText', () => {
  it('tira as crases: elas marcam codigo na tela, nao se fala', () => {
    expect(speakableText('O que é `malloc`?')).toBe('O que é malloc?');
  });

  it('cada linha vira uma frase, para a voz respirar', () => {
    expect(speakableText('um\ndois')).toBe('um. dois.');
  });

  it('nao repete a pontuacao que ja estava la', () => {
    expect(speakableText('Pronto!\nAgora sim.')).toBe('Pronto! Agora sim.');
  });

  it('ignora linha vazia', () => {
    expect(speakableText('um\n\n\ndois')).toBe('um. dois.');
  });

  it('texto sem nada devolve nada', () => {
    expect(speakableText('   \n  ')).toBe('');
  });
});
