import { NavLink, Outlet } from 'react-router-dom';
import { TABS } from './navigation.tsx';
import { SettingsIcon, SparkIcon } from '../ui/icons.tsx';
import { MiniTimer } from '../features/timer/MiniTimer.tsx';
import { useAutoSync } from '../features/sync/useSync.ts';
import styles from './AppLayout.module.css';

/**
 * Esqueleto do app: barra de abas embaixo no celular e barra lateral
 * em telas largas. O conteudo de cada aba entra no <Outlet />.
 */
export function AppLayout() {
  // Sincroniza atras, em qualquer aba. Sem login configurado, nao faz nada.
  useAutoSync();

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <NavLink to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            <SparkIcon />
          </span>
          StudyFlow
        </NavLink>

        <nav className={styles.sideNav} aria-label="Seções do app">
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                isActive ? `${styles.sideLink} ${styles.sideLinkActive}` : styles.sideLink
              }
            >
              {tab.icon}
              {tab.label}
            </NavLink>
          ))}
        </nav>

        <div className={styles.sideFooter}>
          <NavLink
            to="/ajustes"
            className={({ isActive }) =>
              isActive ? `${styles.sideLink} ${styles.sideLinkActive}` : styles.sideLink
            }
          >
            <SettingsIcon />
            Ajustes
          </NavLink>
        </div>
      </aside>

      <main className={styles.main}>
        <Outlet />
      </main>

      <MiniTimer />

      <nav className={styles.tabbar} aria-label="Seções do app">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.to === '/'}
            className={({ isActive }) =>
              isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab
            }
          >
            {tab.icon}
            <span className={styles.tabLabel}>{tab.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
