import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { ChevronRightIcon } from '../../ui/icons.tsx';
import { useNow } from '../../app/useNow.ts';
import { formatDayLabel, formatTimeOfDay, MINUTE_MS } from '../../domain/time.ts';
import { LoginSheet } from './LoginSheet.tsx';
import { useSync } from './useSync.ts';
import styles from './SyncCard.module.css';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "Hoje às 14:05" / "10 de mar. às 09:12". */
function formatMoment(ts: number, now: number): string {
  return `${formatDayLabel(ts, now)} às ${formatTimeOfDay(ts)}`;
}

/**
 * Cartao de sincronizacao em Ajustes.
 *
 * Sem as variaveis do Supabase no build, o cartao nem aparece: a v1 continua
 * sendo um app 100% local, e nao faz sentido oferecer algo que nao existe.
 */
export function SyncCard() {
  const sync = useSync();
  // So para o "Hoje às 14:05" nao envelhecer na tela aberta.
  const now = useNow(true, MINUTE_MS);
  const [loggingIn, setLoggingIn] = useState(false);
  const [confirmingWipe, setConfirmingWipe] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!sync.configured) return null;

  if (!sync.session) {
    return (
      <Card title="Sincronizar">
        <p className={styles.text}>
          Entre com e-mail e senha para ter as mesmas matérias, aulas e sessões no celular e no
          tablet. O app continua funcionando offline: a nuvem é só uma cópia.
        </p>
        <Button variant="primary" block onClick={() => setLoggingIn(true)}>
          Entrar ou criar conta
        </Button>
        <Link to="/privacidade" className={styles.link}>
          <span>
            <span className={styles.linkTitle}>Privacidade</span>
            <span className={styles.linkHint}>O que é guardado e onde</span>
          </span>
          <ChevronRightIcon />
        </Link>

        {loggingIn ? (
          <LoginSheet
            enter={sync.enter}
            register={sync.register}
            onClose={() => setLoggingIn(false)}
            onEntered={(result) => {
              setLoggingIn(false);
              if (result === 'needs-wipe') setConfirmingWipe(true);
            }}
          />
        ) : null}

        {confirmingWipe ? (
          <WipeSheet
            onCancel={() => {
              void sync.leave();
              setConfirmingWipe(false);
            }}
            onConfirm={() => {
              void sync.wipeAndEnter();
              setConfirmingWipe(false);
              setNotice('Aparelho preparado para a nova conta.');
            }}
          />
        ) : null}

        {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}
      </Card>
    );
  }

  const status = sync.syncing
    ? 'Sincronizando...'
    : sync.pending > 0
      ? `${plural(sync.pending, 'mudança', 'mudanças')} para enviar`
      : sync.lastSyncAt === null
        ? 'Pronto para a primeira sincronização'
        : 'Tudo sincronizado';

  return (
    <Card title="Sincronizar">
      <div className={styles.account}>
        <span className={styles.email}>{sync.session.email}</span>
        <span className={styles.status}>
          {status}
          {sync.lastSyncAt !== null ? ` - ${formatMoment(sync.lastSyncAt, now)}` : ''}
        </span>
      </div>

      <Button variant="primary" block disabled={sync.syncing} onClick={() => void sync.sync()}>
        {sync.syncing ? 'Sincronizando...' : 'Sincronizar agora'}
      </Button>

      <p className={styles.text}>
        O app sincroniza sozinho ao abrir, ao voltar para ele e quando a internet volta. Tudo que
        você faz offline fica guardado e sobe depois.
      </p>

      <Link to="/privacidade" className={styles.link}>
        <span>
          <span className={styles.linkTitle}>Privacidade</span>
          <span className={styles.linkHint}>O que é guardado e onde</span>
        </span>
        <ChevronRightIcon />
      </Link>

      <div className={styles.footer}>
        <Button variant="ghost" onClick={() => void sync.leave()}>
          Sair desta conta
        </Button>
        <Button variant="danger" onClick={() => setConfirmingDelete(true)}>
          Apagar conta
        </Button>
      </div>

      {sync.outcome && sync.outcome.pushed + sync.outcome.added + sync.outcome.updated > 0 ? (
        <Snackbar
          message={`${sync.outcome.pushed} enviados, ${sync.outcome.added} recebidos.`}
          onDismiss={sync.dismissOutcome}
        />
      ) : null}

      {sync.error ? <Snackbar message={sync.error} onDismiss={sync.dismissError} /> : null}
      {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}

      {confirmingDelete ? (
        <Sheet title="Apagar a conta?" onClose={() => setConfirmingDelete(false)}>
          <p className={styles.text}>
            Isso apaga sua conta e tudo que está na nuvem, para sempre. Os dados{' '}
            <strong>deste</strong> aparelho também saem. Se quiser guardar uma cópia, exporte o
            backup antes, em Ajustes.
          </p>
          <div className={styles.actions}>
            <Button variant="ghost" onClick={() => setConfirmingDelete(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmingDelete(false);
                void (async () => {
                  try {
                    await sync.removeAccount();
                    setNotice('Conta apagada.');
                  } catch {
                    setNotice('Não foi possível apagar a conta agora.');
                  }
                })();
              }}
            >
              Apagar tudo
            </Button>
          </div>
        </Sheet>
      ) : null}
    </Card>
  );
}

interface WipeSheetProps {
  onCancel: () => void;
  onConfirm: () => void;
}

/** Aviso de que o aparelho tem dados de outra conta. */
function WipeSheet({ onCancel, onConfirm }: WipeSheetProps) {
  return (
    <Sheet title="Este aparelho tem dados de outra conta" onClose={onCancel}>
      <p className={styles.text}>
        Para entrar com esta conta, o que está guardado aqui precisa sair - senão os estudos de duas
        pessoas se misturariam. O que já tinha subido continua na outra conta.
      </p>
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onCancel}>
          Não entrar
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Limpar e entrar
        </Button>
      </div>
    </Sheet>
  );
}
