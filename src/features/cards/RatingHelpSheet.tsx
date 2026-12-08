import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { ratingHelp } from '../../domain/cards/settings.ts';
import styles from './RatingHelpSheet.module.css';

interface RatingHelpSheetProps {
  onClose: () => void;
}

/**
 * O que cada um dos quatro botoes quer dizer.
 *
 * Aparece sozinha na primeira sessao com quatro botoes e depois so pelo "?"
 * da sessao. A confusao que ela existe para desfazer e uma so: "Difícil" **e
 * acerto**, e quem nao lembrou tem que responder "De novo" - errar essa
 * escolha estraga o agendamento nos dois sentidos, adiantando o que deveria
 * voltar logo e atrasando o que ja estava sabido.
 */
export function RatingHelpSheet({ onClose }: RatingHelpSheetProps) {
  return (
    <Sheet title="Os quatro botões" onClose={onClose}>
      <div className={styles.body}>
        <p className={styles.lead}>
          A nota diz <strong>o quanto custou lembrar</strong>, e é com ela que o app marca a próxima
          data.
        </p>

        <ul className={styles.list}>
          {ratingHelp().map((item) => (
            <li key={item.rating} className={styles.item}>
              <span className={`${styles.chip} ${item.rating === 1 ? styles.chipAgain : ''}`}>
                {item.label}
              </span>
              <div className={styles.text}>
                <strong className={styles.hint}>{item.hint}</strong>
                <span className={styles.when}>{item.when}</span>
              </div>
            </li>
          ))}
        </ul>

        <p className={styles.note}>
          Na dúvida entre <strong>De novo</strong> e <strong>Difícil</strong>: se a resposta não
          veio à cabeça, é <strong>De novo</strong>.
        </p>

        <Button variant="primary" block onClick={onClose}>
          Entendi
        </Button>
      </div>
    </Sheet>
  );
}
