import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { CloseIcon } from './icons.tsx';
import styles from './Sheet.module.css';

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Painel que sobe de baixo no celular e vira uma caixa centralizada em telas
 * largas. Usa o <dialog> do proprio navegador, entao ganha de graca o fundo
 * escurecido, o foco preso dentro do painel e o fechar com Esc.
 *
 * Quem usa monta o Sheet so enquanto ele deve aparecer - assim o conteudo
 * sempre comeca com os valores do momento da abertura.
 */
export function Sheet({ title, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={title}
      onClose={onClose}
      onCancel={onClose}
      onClick={(event) => {
        // Clique fora do conteudo (na propria area do dialog) fecha o painel.
        if (event.target === ref.current) onClose();
      }}
    >
      <div className={styles.inner}>
        <div className={styles.grabber} aria-hidden="true" />
        <div className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Fechar">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
