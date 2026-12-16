/**
 * O bipe do fim do temporizador.
 *
 * O som e **gerado na hora** pela Web Audio API: dois tons curtos, nenhum
 * arquivo de audio no pacote e nada baixado da internet.
 *
 * O iPhone so deixa tocar audio a partir de um toque da pessoa. Por isso
 * `primeAlarm()` e chamado no toque em "Iniciar": e ali que o contexto de audio
 * nasce (ou volta de suspenso), ainda dentro do gesto. Sem esse passo, o bipe
 * de 25 minutos depois seria recusado em silencio - e o aparelho teria ficado
 * mudo justamente na hora que importa.
 *
 * Tudo dentro de `try`: se o navegador nao tiver Web Audio, ou recusar o
 * contexto, o temporizador continua funcionando - so nao apita.
 */

type AudioContextConstructor = new () => AudioContext;

function audioContextClass(): AudioContextConstructor | null {
  const scope = window as typeof window & { webkitAudioContext?: AudioContextConstructor };

  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

let context: AudioContext | null = null;

/**
 * Prepara o audio dentro de um toque da pessoa. Chamar mais de uma vez nao
 * custa nada: o contexto e um so e e reaproveitado.
 */
export function primeAlarm(): void {
  try {
    const Ctor = audioContextClass();
    if (!Ctor) return;

    context ??= new Ctor();
    // O navegador pode ter suspendido o contexto quando o app foi para tras.
    if (context.state === 'suspended') void context.resume();
  } catch {
    context = null;
  }
}

/** Um tom curto, com entrada e saida suaves (um corte seco estala). */
function tone(ctx: AudioContext, startAt: number, frequency: number, seconds: number): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;

  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(0.18, startAt + 0.02);
  gain.gain.linearRampToValueAtTime(0, startAt + seconds);

  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + seconds + 0.02);
}

/** Dois bipes curtos: "acabou". */
export function playAlarm(): void {
  try {
    primeAlarm();
    const ctx = context;
    if (!ctx) return;

    const at = ctx.currentTime;
    tone(ctx, at, 880, 0.14);
    tone(ctx, at + 0.2, 1175, 0.18);
  } catch {
    // Sem som: o fim do temporizador ja aparece na tela de qualquer jeito.
  }
}
