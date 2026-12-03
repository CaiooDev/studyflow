/**
 * Tipos do modelo de dados.
 *
 * Todo registro que um dia vai sincronizar (v2) carrega os mesmos campos base:
 * um id gerado no aparelho, quando foi criado, quando mudou pela ultima vez e
 * se foi excluido. A exclusao e "mole" (soft delete): o registro fica no banco
 * marcado com `deletedAt`, para a nuvem saber que ele sumiu e para o usuario
 * poder desfazer.
 */
export interface SyncableRecord {
  /** UUID gerado no aparelho. Nunca um numero sequencial. */
  id: string;
  /** Epoch em milissegundos. */
  createdAt: number;
  updatedAt: number;
  /** null = ativo. Qualquer numero = excluido naquele instante. */
  deletedAt: number | null;
}

export interface Subject extends SyncableRecord {
  name: string;
  /** Uma das cores de `SUBJECT_COLORS`. */
  color: string;
  icon?: string;
  /** Posicao na lista, comecando em 0. */
  order: number;
  /** null = ativa. Materia arquivada some da lista principal (Etapa 6). */
  archivedAt: number | null;
}

export interface Lesson extends SyncableRecord {
  subjectId: string;
  title: string;
  order: number;
  /** null = pendente. Qualquer numero = concluida naquele instante. */
  completedAt: number | null;
}

/** Cores disponiveis para as materias, na ordem em que aparecem na escolha. */
export const SUBJECT_COLORS = [
  '#7c8cff',
  '#4fc3a1',
  '#f5a524',
  '#ef6f6c',
  '#b57edc',
  '#4cb8e8',
] as const;

export type SubjectColor = (typeof SUBJECT_COLORS)[number];
