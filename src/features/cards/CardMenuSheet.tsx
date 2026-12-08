import { Sheet } from '../../ui/Sheet.tsx';
import { MoonIcon, PencilIcon, SunriseIcon } from '../../ui/icons.tsx';
import { cardPreview } from '../../domain/cards/text.ts';
import styles from './CardMenuSheet.module.css';

interface CardMenuSheetProps {
  front: string;
  onClose: () => void;
  onPostpone: () => void;
  onSuspend: () => void;
  onEdit: () => void;
}

/**
 * O menu "⋯" do cartao em revisao.
 *
 * Painel, e nao um menuzinho flutuante: no celular o menu suspenso fica
 * pequeno demais para o dedo e some com qualquer toque errado. Aqui cada
 * opcao e uma linha de 44 px, com o que ela faz escrito embaixo - sao tres
 * acoes parecidas ("esse aqui nao, agora"), e a diferenca entre elas precisa
 * estar na tela.
 */
export function CardMenuSheet({
  front,
  onClose,
  onPostpone,
  onSuspend,
  onEdit,
}: CardMenuSheetProps) {
  return (
    <Sheet title="Este cartão" onClose={onClose}>
      <p className={styles.front}>{cardPreview(front, 70)}</p>

      <ul className={styles.list}>
        <li>
          <button type="button" className={styles.item} onClick={onPostpone}>
            <SunriseIcon />
            <span className={styles.text}>
              <strong>Adiar para amanhã</strong>
              <span className={styles.hint}>Sai da fila de hoje e volta amanhã, como está.</span>
            </span>
          </button>
        </li>
        <li>
          <button type="button" className={styles.item} onClick={onSuspend}>
            <MoonIcon />
            <span className={styles.text}>
              <strong>Suspender</strong>
              <span className={styles.hint}>
                Fica fora das revisões até você reativar na lista de cartões.
              </span>
            </span>
          </button>
        </li>
        <li>
          <button type="button" className={styles.item} onClick={onEdit}>
            <PencilIcon />
            <span className={styles.text}>
              <strong>Editar</strong>
              <span className={styles.hint}>Corrigir o texto não mexe na memória do cartão.</span>
            </span>
          </button>
        </li>
      </ul>
    </Sheet>
  );
}
