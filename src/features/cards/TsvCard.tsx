import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import { exportCardsTsv, importCardsTsv, previewCardsTsv } from '../../db/cards.ts';
import type { TsvPreview } from '../../db/cards.ts';
import { cardsFileName, parseTsv } from '../../domain/cards/tsv.ts';
import type { TsvFlavor, TsvRow } from '../../domain/cards/tsv.ts';
import { downloadText } from '../settings/download.ts';
import styles from './TsvCard.module.css';

const TSV_TYPE = 'text/tab-separated-values';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

interface Pending {
  rows: TsvRow[];
  /** Linhas do arquivo que nao tinham frente e verso. */
  skipped: number;
  preview: TsvPreview;
}

/**
 * Importar e exportar cartoes em texto simples (TSV), o formato de "Notas em
 * texto simples" do Anki. E o caminho para trazer um glossario de fora sem
 * digitar tudo de novo - e para levar os cartoes daqui para outro programa.
 */
export function TsvCard() {
  const fileInput = useRef<HTMLInputElement>(null);

  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function handleExport(flavor: TsvFlavor) {
    setError(null);

    void (async () => {
      try {
        const text = await exportCardsTsv(flavor);
        downloadText(cardsFileName(Date.now(), flavor), text, TSV_TYPE);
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
        const parsed = parseTsv(await chosen.text());

        if (parsed.rows.length === 0) {
          setError(
            parsed.skipped > 0
              ? 'Nenhuma linha do arquivo tem frente e verso separados por TAB.'
              : 'Esse arquivo não tem nenhum cartão.',
          );
          return;
        }

        setPending({
          rows: parsed.rows,
          skipped: parsed.skipped,
          preview: await previewCardsTsv(parsed.rows),
        });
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
        const summary = await importCardsTsv(pending.rows);

        setMessage(
          summary.created + summary.updated === 0
            ? 'Todos os cartões do arquivo já estavam aqui.'
            : `${plural(summary.created, 'cartão novo', 'cartões novos')} e ${summary.updated} atualizados.`,
        );
      } catch {
        setError('Não foi possível importar o arquivo.');
      } finally {
        setBusy(false);
        setPending(null);
      }
    })();
  }

  const plan = pending?.preview.plan;

  return (
    <Card title="Cartões em texto (TSV)">
      <p className={styles.text}>
        O mesmo formato de "Notas em texto simples" do Anki:{' '}
        <code className={styles.code}>frente</code> TAB <code className={styles.code}>verso</code>,
        com uma terceira coluna opcional para o nome da matéria.
      </p>

      <p className={styles.text}>
        Para <strong>múltipla escolha</strong>, escreva as alternativas na coluna do verso,
        separadas por <code className={styles.code}>|</code>, com um{' '}
        <code className={styles.code}>*</code> na correta. A quarta coluna, opcional, é a
        explicação:
      </p>

      <pre className={styles.sample}>
        {'Quem aloca na pilha?	*O compilador|O programador	Programação	A pilha é do compilador.'}
      </pre>

      <div className={styles.actions}>
        <Button variant="secondary" onClick={() => handleExport('studyflow')}>
          Exportar TSV
        </Button>
        <Button variant="secondary" onClick={() => fileInput.current?.click()}>
          Importar TSV
        </Button>
      </div>

      <Button variant="ghost" onClick={() => handleExport('anki')}>
        Exportar para o Anki
      </Button>

      <input
        ref={fileInput}
        className="visually-hidden"
        type="file"
        accept=".tsv,.txt,.csv,text/tab-separated-values,text/plain"
        aria-label="Escolher arquivo de cartões"
        onChange={handlePick}
      />

      <p className={styles.hint}>
        Importar nunca duplica: cartão que já existe com a mesma frente na mesma matéria só tem o
        verso atualizado, e o histórico de revisões dele fica intacto.
      </p>

      <p className={styles.hint}>
        O arquivo "para o Anki" achata cada múltipla escolha em frente e verso, porque o Anki não
        tem esse tipo de cartão — ele serve para levar daqui, não para trazer de volta.
      </p>

      {error ? <p className={styles.error}>{error}</p> : null}

      {pending && plan ? (
        <Sheet title="Importar cartões?" onClose={() => setPending(null)}>
          <p className={styles.text}>
            O arquivo tem {plural(pending.rows.length, 'linha', 'linhas')}:{' '}
            <strong>{plural(plan.created.length, 'cartão novo', 'cartões novos')}</strong> e{' '}
            <strong>{plan.updated.length} com o verso atualizado</strong>.
          </p>

          <ul className={styles.list}>
            {plan.unchanged > 0 ? (
              <li>{plural(plan.unchanged, 'cartão', 'cartões')} já estava igual.</li>
            ) : null}
            {plan.duplicates > 0 ? (
              <li>
                {plural(plan.duplicates, 'linha', 'linhas')} repetiam outra do próprio arquivo: vale
                a última.
              </li>
            ) : null}
            {pending.skipped > 0 ? (
              <li>
                {plural(pending.skipped, 'linha', 'linhas')} sem frente e verso vão ser ignoradas.
              </li>
            ) : null}
            {pending.preview.newSubjects.length > 0 ? (
              <li>
                {plural(pending.preview.newSubjects.length, 'matéria nova', 'matérias novas')} vão
                ser criadas: {pending.preview.newSubjects.join(', ')}.
              </li>
            ) : null}
          </ul>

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
