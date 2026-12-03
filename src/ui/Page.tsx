import type { ReactNode } from 'react';
import styles from './Page.module.css';

interface PageProps {
  title: string;
  subtitle?: string;
  /** Botoes no topo direito (ex.: ajustes, adicionar). */
  action?: ReactNode;
  children?: ReactNode;
}

/** Moldura padrao de uma aba: titulo, acao opcional e conteudo centralizado. */
export function Page({ title, subtitle, action, children }: PageProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        {action ? <div className={styles.action}>{action}</div> : null}
      </header>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
