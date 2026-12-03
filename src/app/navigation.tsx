import type { ReactNode } from 'react';
import { HomeIcon, BooksIcon, TimerIcon, ChartIcon } from '../ui/icons.tsx';

export interface TabItem {
  /** Caminho da rota. */
  to: string;
  /** Rotulo mostrado na barra de abas. */
  label: string;
  icon: ReactNode;
}

/** As 4 abas principais, na ordem em que aparecem na barra. */
export const TABS: TabItem[] = [
  { to: '/', label: 'Hoje', icon: <HomeIcon /> },
  { to: '/materias', label: 'Matérias', icon: <BooksIcon /> },
  { to: '/cronometro', label: 'Cronômetro', icon: <TimerIcon /> },
  { to: '/estatisticas', label: 'Estatísticas', icon: <ChartIcon /> },
];
