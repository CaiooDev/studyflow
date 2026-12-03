import { useEffect, useState } from 'react';
import { Card } from '../../ui/Card.tsx';
import { Button } from '../../ui/Button.tsx';
import { ensurePersistence, estimateStorage } from '../../db/persist.ts';
import type { PersistenceState, StorageUsage } from '../../db/persist.ts';
import styles from './SettingsPage.module.css';

/** Bytes em texto curto: "820 KB", "1,2 MB". */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;

  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${Math.round(kilobytes)} KB`;

  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(kilobytes / 1024)} MB`;
}

const EXPLANATION: Record<PersistenceState, string> = {
  granted: 'O navegador avisou que não vai apagar seus dados para liberar espaço.',
  denied:
    'O navegador pode apagar os dados se o espaço do aparelho ficar muito curto. Instalar o app na tela de início normalmente resolve.',
  unsupported: 'Este navegador não informa se os dados estão protegidos.',
};

export function StorageCard() {
  const [state, setState] = useState<PersistenceState | null>(null);
  const [usage, setUsage] = useState<StorageUsage | null>(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      const [persistence, estimate] = await Promise.all([ensurePersistence(), estimateStorage()]);
      // A tela pode ter sido fechada enquanto o navegador respondia.
      if (!active) return;
      setState(persistence);
      setUsage(estimate);
    })();

    return () => {
      active = false;
    };
  }, []);

  function handleRequest() {
    void (async () => {
      setState(await ensurePersistence());
    })();
  }

  return (
    <Card title="Dados no aparelho">
      <div className={styles.list}>
        <div className={styles.row}>
          <span>Proteção</span>
          <span className={styles.value}>
            {state === null
              ? '...'
              : state === 'granted'
                ? 'Ativa'
                : state === 'denied'
                  ? 'Não garantida'
                  : 'Não informada'}
          </span>
        </div>
        {usage ? (
          <div className={styles.row}>
            <span>Espaço usado</span>
            <span className={styles.value}>{formatBytes(usage.usage)}</span>
          </div>
        ) : null}
      </div>

      <p className={styles.text}>{state === null ? '' : EXPLANATION[state]}</p>

      {state === 'denied' ? (
        <Button variant="secondary" onClick={handleRequest}>
          Pedir proteção
        </Button>
      ) : null}
    </Card>
  );
}
