/**
 * Pedido de armazenamento persistente.
 *
 * O navegador pode apagar os dados de um site quando o espaco do aparelho fica
 * curto. `navigator.storage.persist()` pede para o app ficar de fora dessa
 * limpeza. O Chrome aceita quando o app esta instalado na tela de inicio; no
 * iPhone, o app instalado ja nasce protegido. Como nao e garantido em lugar
 * nenhum, o backup em arquivo continua sendo a rede de seguranca.
 */
export type PersistenceState = 'granted' | 'denied' | 'unsupported';

export async function ensurePersistence(): Promise<PersistenceState> {
  try {
    if (!navigator.storage?.persist) return 'unsupported';
    if (await navigator.storage.persisted()) return 'granted';
    return (await navigator.storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export interface StorageUsage {
  /** Bytes usados pelo app. */
  usage: number;
  /** Bytes que o navegador reserva para ele. */
  quota: number;
}

/** Quanto o app esta ocupando, quando o navegador conta. */
export async function estimateStorage(): Promise<StorageUsage | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    if (usage === undefined || quota === undefined) return null;
    return { usage, quota };
  } catch {
    return null;
  }
}
