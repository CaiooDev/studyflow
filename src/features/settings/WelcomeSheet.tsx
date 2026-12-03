import { Link } from 'react-router-dom';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { BooksIcon, SparkIcon, TimerIcon } from '../../ui/icons.tsx';
import styles from './WelcomeSheet.module.css';

interface WelcomeSheetProps {
  onClose: () => void;
}

/** Boas-vindas, mostradas uma vez na primeira abertura do app. */
export function WelcomeSheet({ onClose }: WelcomeSheetProps) {
  return (
    <Sheet title="Bem-vindo ao StudyFlow" onClose={onClose}>
      <ul className={styles.list}>
        <li className={styles.item}>
          <span className={styles.mark} aria-hidden="true">
            <BooksIcon />
          </span>
          <span>
            <strong>Matérias e aulas.</strong> Crie uma matéria, adicione as aulas de uma vez e vá
            marcando o que terminou. O progresso se calcula sozinho.
          </span>
        </li>
        <li className={styles.item}>
          <span className={styles.mark} aria-hidden="true">
            <TimerIcon />
          </span>
          <span>
            <strong>Cronômetro.</strong> Marque o tempo de estudo, com ou sem matéria escolhida.
            Pode bloquear a tela: o tempo continua certo.
          </span>
        </li>
        <li className={styles.item}>
          <span className={styles.mark} aria-hidden="true">
            <SparkIcon />
          </span>
          <span>
            <strong>Seu, e só seu.</strong> Tudo fica guardado no próprio aparelho. Funciona sem
            internet, sem conta e sem anúncios.
          </span>
        </li>
      </ul>

      <div className={styles.actions}>
        <Link to="/instalar" className={styles.link} onClick={onClose}>
          Como instalar
        </Link>
        <Button variant="primary" onClick={onClose}>
          Começar
        </Button>
      </div>
    </Sheet>
  );
}
