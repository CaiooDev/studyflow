import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page.tsx';
import { Card } from '../../ui/Card.tsx';
import { ChevronLeftIcon } from '../../ui/icons.tsx';
import { isInstalled } from '../../app/platform.ts';
import styles from './SettingsPage.module.css';

/**
 * Como instalar o app na tela de inicio.
 *
 * O iOS nao deixa nenhum site oferecer a instalacao por conta propria (nao
 * existe o aviso automatico que o Android mostra), por isso o caminho precisa
 * estar escrito em algum lugar.
 */
export function InstallPage() {
  const installed = isInstalled();

  return (
    <Page title="Como instalar" subtitle="Para o StudyFlow abrir como um app.">
      <Link to="/ajustes" className={styles.back}>
        <ChevronLeftIcon />
        Ajustes
      </Link>

      {installed ? (
        <Card>
          <p className={styles.text}>
            <strong>Pronto: você já está com o app instalado.</strong> As instruções abaixo valem
            para instalar em outro aparelho.
          </p>
        </Card>
      ) : (
        <Card>
          <p className={styles.text}>
            Instalado na tela de início, o StudyFlow abre em tela cheia, sem a barra do navegador, e
            funciona sem internet.
          </p>
        </Card>
      )}

      <Card title="iPhone e iPad">
        <ol className={styles.steps}>
          <li>
            Abra este site no <strong>Safari</strong> (pelo Chrome do iPhone não dá).
          </li>
          <li>Toque no botão Compartilhar, o quadradinho com a flecha para cima.</li>
          <li>
            Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
          </li>
          <li>Toque em Adicionar. O ícone aparece junto com os outros apps.</li>
        </ol>
      </Card>

      <Card title="Android">
        <ol className={styles.steps}>
          <li>
            Abra este site no <strong>Chrome</strong>.
          </li>
          <li>Toque no menu de três pontinhos, no canto.</li>
          <li>
            Toque em <strong>Instalar app</strong> (ou "Adicionar à tela inicial").
          </li>
          <li>Confirme.</li>
        </ol>
      </Card>

      <Card title="Bom saber">
        <p className={styles.text}>
          O app instalado guarda os dados em um lugar separado do navegador. Se você já criou
          matérias abrindo o site no navegador, elas não aparecem sozinhas no app instalado: use
          <strong> Exportar</strong> em Ajustes no navegador e <strong>Importar</strong> no app.
        </p>
      </Card>
    </Page>
  );
}
