import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { APP_VERSION } from '../../app/version.ts';
import styles from './SettingsPage.module.css';

export function SettingsPage() {
  return (
    <Page title="Ajustes">
      <Card title="Sobre">
        <p className={styles.text}>
          StudyFlow e um app gratuito e de codigo aberto para organizar os estudos. Tudo fica
          guardado no proprio aparelho.
        </p>
        <div className={styles.list}>
          <div className={styles.row}>
            <span>Versao</span>
            <span className={styles.value}>{APP_VERSION}</span>
          </div>
          <div className={styles.row}>
            <span>Licenca</span>
            <span className={styles.value}>MIT</span>
          </div>
        </div>
      </Card>

      <Card title="Em breve">
        <p className={styles.text}>
          Tema claro e escuro, backup em arquivo e a tela "Como instalar" chegam nas proximas
          etapas.
        </p>
      </Card>
    </Page>
  );
}
