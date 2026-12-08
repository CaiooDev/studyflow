import { useEffect, useRef } from 'react';

export interface CardShortcuts {
  /** Desliga os atalhos (ex.: com um painel aberto por cima). */
  enabled: boolean;
  /** Espaco ou Enter: virar o cartao. */
  onReveal: () => void;
  /** Um numero de 1 a 9: a alternativa ou a nota, quem decide e a tela. */
  onDigit: (digit: number) => void;
  /** S: pular. */
  onSkip: () => void;
  /** E: editar. */
  onEdit: () => void;
}

/**
 * Os atalhos de teclado da sessao de revisao.
 *
 * Existem para o computador: no celular ninguem usa teclado para estudar, mas
 * quem revisa sentado passa cartao muito mais rapido com a mao parada.
 *
 * O ouvinte e montado **uma vez** e le as acoes de uma referencia atualizada a
 * cada desenho: remontar o ouvinte a cada cartao perderia a tecla pressionada
 * bem na troca. Teclas digitadas dentro de um campo de texto nao contam -
 * senao escrever "sim" num cartao pularia ele no "s".
 */
export function useCardShortcuts(handlers: CardShortcuts): void {
  const latest = useRef(handlers);

  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const current = latest.current;
      if (!current.enabled) return;

      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      // Atalho do navegador (Ctrl+S, Cmd+E) continua sendo do navegador.
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === ' ' || event.key === 'Enter') {
        // Com um botao em foco, espaco e Enter ja sao o clique dele: o
        // navegador cuida, e virar o cartao por cima seria uma acao a mais
        // que ninguem pediu.
        if (target?.tagName === 'BUTTON') return;

        event.preventDefault();
        current.onReveal();
        return;
      }

      const key = event.key.toLowerCase();

      if (key === 's') {
        event.preventDefault();
        current.onSkip();
        return;
      }

      if (key === 'e') {
        event.preventDefault();
        current.onEdit();
        return;
      }

      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        current.onDigit(Number(event.key));
      }
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
