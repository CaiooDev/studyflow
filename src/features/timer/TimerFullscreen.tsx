import { useEffect, useRef } from 'react';
import { Button } from '../../ui/Button.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { CollapseIcon } from '../../ui/icons.tsx';
import { TimerDisplay } from './TimerDisplay.tsx';
import type { TimerState } from './TimerDisplay.tsx';
import { enterFullscreen, leaveFullscreen } from './fullscreen.ts';
import styles from './TimerFullscreen.module.css';

interface TimerFullscreenProps {
  ms: number;
  state: TimerState;
  status: string;
  color: string | null;
  ratio: number | null;
  running: boolean;
  /** O temporizador chegou a zero: os botoes passam a ser outros. */
  done: boolean;
  onToggleRun: () => void;
  onFinish: () => void;
  onDiscard: () => void;
  onContinue: () => void;
  onExit: () => void;
}

/**
 * Foco total: o visor sozinho, por cima de tudo.
 *
 * E um overlay desta mesma tela, e nao uma rota nova, porque sair da tela cheia
 * nao pode mexer no cronometro - com uma rota, o botao "voltar" do aparelho
 * entraria nessa conversa. A tela cheia do navegador e pedida por cima disso,
 * so para sumir tambem com a barra de endereco onde ela existe; no iPhone, onde
 * a API nao existe, o overlay ja faz o servico sozinho.
 */
export function TimerFullscreen({
  ms,
  state,
  status,
  color,
  ratio,
  running,
  done,
  onToggleRun,
  onFinish,
  onDiscard,
  onContinue,
  onExit,
}: TimerFullscreenProps) {
  const screen = useRef<HTMLDivElement>(null);

  // Pede a tela cheia do navegador ao abrir e devolve ao fechar. A promessa e
  // ignorada de proposito: recusada, o overlay continua valendo.
  useEffect(() => {
    void enterFullscreen(screen.current);

    return () => {
      void leaveFullscreen();
    };
  }, []);

  // Esc sai. No computador e o gesto esperado; o navegador tambem usa Esc para
  // sair da tela cheia dele, e as duas saidas levam ao mesmo lugar.
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onExit();
    }

    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, [onExit]);

  return (
    <div className={styles.screen} ref={screen} role="dialog" aria-modal="true" aria-label="Foco">
      <div className={styles.bar}>
        <IconButton label="Sair da tela cheia" icon={<CollapseIcon />} onClick={onExit} />
      </div>

      <div className={styles.stage}>
        <TimerDisplay ms={ms} state={state} status={status} color={color} ratio={ratio} large />
      </div>

      <div className={styles.controls}>
        {done ? (
          <>
            <Button variant="primary" block onClick={onFinish}>
              Finalizar
            </Button>
            <div className={styles.secondRow}>
              <Button variant="secondary" onClick={onContinue}>
                Continuar estudando
              </Button>
              <Button variant="ghost" onClick={onDiscard}>
                Descartar
              </Button>
            </div>
          </>
        ) : (
          <div className={styles.secondRow}>
            <Button variant="secondary" onClick={onToggleRun}>
              {running ? 'Pausar' : 'Retomar'}
            </Button>
            <Button variant="primary" onClick={onFinish}>
              Finalizar
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
