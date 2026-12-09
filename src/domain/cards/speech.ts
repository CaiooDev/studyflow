/**
 * Escolher a voz do aparelho para ler um cartao em voz alta.
 *
 * A parte pura mora aqui: dado o que o navegador diz ter instalado e o idioma
 * do baralho, qual voz usar. O `speechSynthesis` em si fica em
 * `features/cards/speech.ts` - estas funcoes nao conhecem navegador nenhum, e e
 * isso que as torna testaveis.
 */

/** O que interessa de uma voz do navegador (`SpeechSynthesisVoice`). */
export interface SpeechVoice {
  name: string;
  lang: string;
  /** Voz que o sistema marca como padrao do idioma dele. */
  default?: boolean;
  /** Voz instalada no aparelho - as outras precisam de internet. */
  localService?: boolean;
}

/** "en_US" e "EN-us" viram "en-US"; o resto fica como esta. */
export function normalizeLangTag(lang: string): string {
  const parts = lang.trim().replace(/_/g, '-').split('-');
  const language = (parts[0] ?? '').toLowerCase();
  const region = parts[1];

  if (language === '') return '';

  return region === undefined ? language : `${language}-${region.toUpperCase()}`;
}

/** So a lingua, sem a regiao: "en-US" vira "en". */
export function languageOf(lang: string): string {
  return normalizeLangTag(lang).split('-')[0] ?? '';
}

/**
 * A melhor voz instalada para um idioma, ou null quando nao ha nenhuma - e aí
 * quem chama deixa o navegador escolher sozinho.
 *
 * A ordem e: idioma exato primeiro ("en-US" para "en-US"), depois a mesma
 * lingua em outra regiao ("en-GB" serve para "en-US" - sotaque trocado e melhor
 * que ler ingles com voz portuguesa). Entre as candidatas, ganha a que esta
 * **no aparelho**: a voz remota depende de internet, e o app e para usar no
 * onibus; empatado isso, ganha a que o sistema marca como padrao.
 */
export function pickVoice<T extends SpeechVoice>(voices: readonly T[], lang: string): T | null {
  const wanted = normalizeLangTag(lang);
  if (wanted === '') return null;

  const language = languageOf(wanted);

  const score = (voice: T): number => {
    const tag = normalizeLangTag(voice.lang);
    if (tag === wanted) return 2;
    if (languageOf(tag) === language) return 1;

    return 0;
  };

  let best: T | null = null;
  let bestScore = 0;

  for (const voice of voices) {
    const value = score(voice);
    if (value === 0) continue;

    if (best === null || value > bestScore) {
      best = voice;
      bestScore = value;
      continue;
    }

    if (value < bestScore) continue;

    // Mesmo encaixe de idioma: decide o desempate.
    const betterLocal = voice.localService === true && best.localService !== true;
    const sameLocal = voice.localService === best.localService;
    const betterDefault = sameLocal && voice.default === true && best.default !== true;

    if (betterLocal || betterDefault) best = voice;
  }

  return best;
}

/**
 * O texto do cartao preparado para ser falado.
 *
 * As crases saem: elas marcam codigo na tela, e nenhuma voz deve dizer "crase
 * malloc crase". As quebras de linha viram ponto final, senao a voz emenda os
 * dois lados de uma lista numa frase so, sem respirar.
 */
export function speakableText(text: string): string {
  return text
    .replace(/`/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => (/[.!?:;,]$/.test(line) ? line : `${line}.`))
    .join(' ');
}
