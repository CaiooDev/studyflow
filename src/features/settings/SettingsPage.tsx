import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { ChevronRightIcon } from '../../ui/icons.tsx';
import { APP_VERSION } from '../../app/version.ts';
import { useTheme } from '../../app/useTheme.ts';
import { THEME_OPTIONS } from '../../app/theme.ts';
import { TimerSettingsCard } from '../timer/TimerSettingsCard.tsx';
import { SyncCard } from '../sync/SyncCard.tsx';
import { CardSettingsCard } from '../cards/CardSettingsCard.tsx';
import { TsvCard } from '../cards/TsvCard.tsx';
import { BackupCard } from './BackupCard.tsx';
import { StorageCard } from './StorageCard.tsx';
import { WelcomeSheet } from './WelcomeSheet.tsx';
import styles from './SettingsPage.module.css';

const REPOSITORY_URL = 'https://github.com/CaiooDev/studyflow';

export function SettingsPage() {
  const { theme, changeTheme } = useTheme();
  const [showingWelcome, setShowingWelcome] = useState(false);

  return (
    <Page title="Ajustes" subtitle="Aparência, ajuda e backup.">
      <Card title="Aparência">
        <Segmented
          label="Tema"
          block
          value={theme}
          onChange={changeTheme}
          options={THEME_OPTIONS}
        />
        <p className={styles.text}>
          No tema do sistema, o app acompanha o aparelho: fica claro de dia e escuro de noite, se o
          seu celular estiver assim.
        </p>
      </Card>

      <TimerSettingsCard />

      <CardSettingsCard />

      <SyncCard />

      <BackupCard />

      <TsvCard />

      <StorageCard />

      <Card title="Ajuda">
        <Link to="/privacidade" className={styles.link}>
          <span>
            <span className={styles.linkTitle}>Privacidade</span>
            <span className={styles.linkHint}>O que é guardado e onde</span>
          </span>
          <ChevronRightIcon />
        </Link>
        <Link to="/instalar" className={styles.link}>
          <span>
            <span className={styles.linkTitle}>Como instalar</span>
            <span className={styles.linkHint}>Deixar o StudyFlow na tela de início</span>
          </span>
          <ChevronRightIcon />
        </Link>
        <Button variant="ghost" onClick={() => setShowingWelcome(true)}>
          Ver as boas-vindas
        </Button>
      </Card>

      <Card title="Sobre">
        <p className={styles.text}>
          O StudyFlow é gratuito e de código aberto. Os dados ficam no seu aparelho: nada sai dele
          enquanto você não entrar com seu e-mail para sincronizar.
        </p>
        <div className={styles.list}>
          <div className={styles.row}>
            <span>Versão</span>
            <span className={styles.value}>{APP_VERSION}</span>
          </div>
          <div className={styles.row}>
            <span>Licença</span>
            <span className={styles.value}>MIT</span>
          </div>
          <div className={styles.row}>
            <span>Código</span>
            <a className={styles.value} href={REPOSITORY_URL} target="_blank" rel="noreferrer">
              github.com/CaiooDev
            </a>
          </div>
        </div>
      </Card>

      {showingWelcome ? <WelcomeSheet onClose={() => setShowingWelcome(false)} /> : null}
    </Page>
  );
}
