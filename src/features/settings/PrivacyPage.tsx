import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { ChevronLeftIcon } from '../../ui/icons.tsx';
import { isSyncConfigured } from '../sync/config.ts';
import styles from './SettingsPage.module.css';

const REPOSITORY_URL = 'https://github.com/CaiooDev/studyflow';

/**
 * Politica de privacidade, escrita para ser lida - e nao para se proteger de
 * quem a le. O app e de codigo aberto: tudo que esta aqui pode ser conferido
 * no repositorio.
 */
export function PrivacyPage() {
  const syncAvailable = isSyncConfigured();

  return (
    <Page title="Privacidade" subtitle="O que o StudyFlow guarda, e onde.">
      <Link to="/ajustes" className={styles.back}>
        <ChevronLeftIcon />
        Ajustes
      </Link>

      <Card>
        <p className={styles.text}>
          <strong>Resumo:</strong> seus estudos ficam no seu aparelho. Nada é enviado para a
          internet enquanto você não entrar com seu e-mail para sincronizar. Não existe anúncio,
          rastreador nem medição de uso no app.
        </p>
      </Card>

      <Card title="O que fica no aparelho">
        <p className={styles.text}>
          Matérias, aulas, sessões de estudo, questões resolvidas, revisões agendadas, cartões de
          memorização e o histórico de respostas deles ficam no armazenamento do próprio navegador
          (IndexedDB). O tema escolhido e as preferências ficam no armazenamento local. Apagar o app
          ou os dados do site apaga tudo isso - por isso vale exportar o backup em arquivo de vez em
          quando.
        </p>
      </Card>

      {syncAvailable ? (
        <>
          <Card title="O que vai para a nuvem">
            <p className={styles.text}>
              Só depois de você entrar com e-mail e senha. Aí uma cópia das matérias, aulas,
              sessões, questões, revisões e cartões fica num banco de dados no{' '}
              <strong>Supabase</strong>, ligada ao seu usuário, para os seus aparelhos verem a mesma
              coisa.
            </p>
            <p className={styles.text}>
              Cada linha guardada carrega o seu identificador de usuário, e o banco tem regras de
              segurança por linha: uma conta só consegue ler e escrever as linhas dela.
            </p>
          </Card>

          <Card title="Seu e-mail e sua senha">
            <p className={styles.text}>
              O e-mail serve para uma coisa só: identificar a sua conta. Não existe lista de
              novidades, e ele não é passado para ninguém. A senha nunca é guardada como você a
              digitou: o Supabase guarda só um resumo embaralhado dela, e o app não a mantém depois
              do login.
            </p>
          </Card>

          <Card title="O cronômetro em andamento">
            <p className={styles.text}>
              A sessão que está correndo agora nunca sai do aparelho. Só a sessão finalizada vira
              registro e sincroniza.
            </p>
          </Card>

          <Card title="Apagar tudo">
            <p className={styles.text}>
              Em Ajustes, <strong>Apagar conta</strong> apaga a conta e todos os dados dela na
              nuvem, sem cópia de segurança nossa, e limpa o aparelho. Também dá para só sair da
              conta: os dados continuam no aparelho e na nuvem.
            </p>
          </Card>
        </>
      ) : (
        <Card title="Nuvem">
          <p className={styles.text}>
            Esta versão do app não tem sincronização ligada: não existe para onde os dados irem.
          </p>
        </Card>
      )}

      <Card title="Código aberto">
        <p className={styles.text}>
          O StudyFlow é software livre, com licença MIT. Dá para ler cada linha do que está escrito
          aqui - inclusive o SQL do banco e as regras de segurança - no repositório:
        </p>
        <a className={styles.link} href={REPOSITORY_URL} target="_blank" rel="noreferrer">
          <span>
            <span className={styles.linkTitle}>github.com/CaiooDev/studyflow</span>
            <span className={styles.linkHint}>Código, SQL e histórico de mudanças</span>
          </span>
        </a>
      </Card>
    </Page>
  );
}
