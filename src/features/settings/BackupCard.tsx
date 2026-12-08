import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { useDataCounts } from '../../db/hooks.ts';
import { exportBackup, importBackup } from '../../db/backup.ts';
import type { ImportCount } from '../../db/backup.ts';
import { backupFileName, parseBackup } from '../../domain/backup.ts';
import type { BackupParsed } from '../../domain/backup.ts';
import { formatDate } from '../../domain/time.ts';
import { downloadText } from './download.ts';
import styles from './SettingsPage.module.css';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function sum(counts: ImportCount[], field: keyof ImportCount): number {
  return counts.reduce((total, count) => total + count[field], 0);
}

/** Backup em arquivo: a unica forma de levar os dados para outro aparelho na v1. */
export function BackupCard() {
  const counts = useDataCounts();
  const fileInput = useRef<HTMLInputElement>(null);

  const [pending, setPending] = useState<BackupParsed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function handleExport() {
    setError(null);

    void (async () => {
      try {
        const file = await exportBackup();
        downloadText(backupFileName(file.exportedAt), JSON.stringify(file, null, 2));
      } catch {
        setError('Não foi possível gerar o arquivo.');
      }
    })();
  }

  function handlePick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const chosen = input.files?.[0];
    // Limpa o campo: sem isso, escolher o mesmo arquivo de novo nao avisa nada.
    input.value = '';
    if (!chosen) return;

    setError(null);

    void (async () => {
      try {
        const result = parseBackup(await chosen.text());
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPending(result.parsed);
      } catch {
        setError('Não foi possível ler o arquivo.');
      }
    })();
  }

  function handleConfirm() {
    if (!pending) return;
    setBusy(true);

    void (async () => {
      try {
        const summary = await importBackup(pending.file);
        const all = [
          summary.subjects,
          summary.lessons,
          summary.sessions,
          summary.questionLogs,
          summary.scheduledReviews,
          summary.cards,
          summary.reviewLogs,
        ];
        const added = sum(all, 'added');
        const updated = sum(all, 'updated');

        setMessage(
          added + updated === 0
            ? 'Tudo do arquivo já estava aqui.'
            : `${plural(added, 'registro novo', 'registros novos')} e ${updated} atualizados.`,
        );
      } catch {
        setError('Não foi possível importar o arquivo.');
      } finally {
        setBusy(false);
        setPending(null);
      }
    })();
  }

  const file = pending?.file;

  return (
    <Card title="Backup">
      <p className={styles.text}>
        <strong>Exportar</strong> guarda tudo num arquivo: matérias, aulas, sessões e cartões.{' '}
        <strong>Importar</strong> junta um arquivo com o que já está no aparelho — nada é apagado.
      </p>

      <div className={styles.actions}>
        <Button variant="secondary" onClick={handleExport}>
          Exportar
        </Button>
        <Button variant="secondary" onClick={() => fileInput.current?.click()}>
          Importar
        </Button>
      </div>

      <input
        ref={fileInput}
        className="visually-hidden"
        type="file"
        accept="application/json,.json"
        aria-label="Escolher arquivo de backup"
        onChange={handlePick}
      />

      {counts ? (
        <p className={styles.hint}>
          Guardado aqui: {plural(counts.subjects, 'matéria', 'matérias')},{' '}
          {plural(counts.lessons, 'aula', 'aulas')}, {plural(counts.sessions, 'sessão', 'sessões')}{' '}
          e {plural(counts.cards, 'cartão', 'cartões')}.
        </p>
      ) : null}

      <p className={styles.hint}>
        No iPhone, Exportar abre a tela de compartilhar: escolha "Salvar em Arquivos".
      </p>

      {error ? <p className={styles.error}>{error}</p> : null}

      {file ? (
        <Sheet title="Importar backup?" onClose={() => setPending(null)}>
          <p className={styles.text}>
            O arquivo tem {plural(file.data.subjects.length, 'matéria', 'matérias')},{' '}
            {plural(file.data.lessons.length, 'aula', 'aulas')},{' '}
            {plural(file.data.sessions.length, 'sessão', 'sessões')} e{' '}
            {plural(file.data.cards.length, 'cartão', 'cartões')}
            {file.exportedAt > 0 ? `, de ${formatDate(file.exportedAt)}` : ''}.
          </p>
          <p className={styles.text}>
            Nada é apagado. Quando o mesmo item estiver nos dois lados, vale a versão alterada mais
            recentemente.
          </p>
          {pending && pending.skipped > 0 ? (
            <p className={styles.hint}>
              {plural(pending.skipped, 'registro', 'registros')} do arquivo estão fora do formato e
              vão ser ignorados.
            </p>
          ) : null}

          <div className={styles.actions}>
            <Button variant="ghost" block onClick={() => setPending(null)}>
              Cancelar
            </Button>
            <Button variant="primary" block disabled={busy} onClick={handleConfirm}>
              {busy ? 'Importando...' : 'Importar'}
            </Button>
          </div>
        </Sheet>
      ) : null}

      {message ? <Snackbar message={message} onDismiss={() => setMessage(null)} /> : null}
    </Card>
  );
}
