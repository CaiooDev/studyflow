/**
 * Ler um cartao em voz alta com a voz do proprio aparelho
 * (`window.speechSynthesis`), sem servico externo nenhum: nada do que esta
 * escrito no cartao sai do celular.
 *
 * A escolha da voz e pura e mora em `domain/cards/speech.ts`. Aqui fica so o
 * que depende do navegador - e tudo dentro de `try`, porque esta API e das mais
 * irregulares que existem: no iPhone a lista de vozes chega vazia na primeira
 * leitura e so aparece depois do evento `voiceschanged`, e em alguns
 * navegadores ela simplesmente nao existe.
 */
import { pickVoice, speakableText } from '../../domain/cards/speech.ts';

function synth(): SpeechSynthesis | null {
  try {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis
      : null;
  } catch {
    return null;
  }
}

/** Se da para falar neste navegador. */
export function canSpeak(): boolean {
  return synth() !== null;
}

/**
 * Faz o navegador comecar a carregar a lista de vozes.
 *
 * No iPhone a lista chega vazia na primeira leitura e so fica pronta um instante
 * depois. Nada na tela depende dela (a voz e escolhida na hora do toque), entao
 * nao ha o que redesenhar: basta pedir a lista cedo, para o primeiro toque ja
 * encontrar as vozes carregadas.
 */
export function primeVoices(): void {
  const speech = synth();
  if (speech === null) return;

  try {
    speech.getVoices();
  } catch {
    // Alguns navegadores lancam antes de o motor estar pronto.
  }
}

/** Para de falar. Chamado antes de cada fala nova e ao sair da sessao. */
export function stopSpeaking(): void {
  const speech = synth();
  if (speech === null) return;

  try {
    speech.cancel();
  } catch {
    // Nada a fazer: o pior caso e a frase anterior terminar de ser lida.
  }
}

/**
 * Fala o texto no idioma pedido.
 *
 * **So funciona a partir de um toque da pessoa** (no iPhone e regra do
 * sistema), e e sempre o caso aqui: quem chama e um botao.
 */
export function speak(text: string, lang: string): void {
  const speech = synth();
  if (speech === null) return;

  const spoken = speakableText(text);
  if (spoken === '') return;

  try {
    // Sem isso, tocar o botao duas vezes enfileira as duas leituras.
    speech.cancel();

    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = lang;

    const voice = pickVoice(speech.getVoices(), lang);
    if (voice !== null) utterance.voice = voice;

    speech.speak(utterance);
  } catch {
    // Navegador sem voz instalada para o idioma, ou API bloqueada.
  }
}
