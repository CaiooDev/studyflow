import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { initTheme } from './app/theme.ts';
import { ensurePersistence } from './db/persist.ts';
import './styles/global.css';

initTheme();

// Pede desde a primeira abertura que o navegador nao apague os dados do app.
void ensurePersistence();

const container = document.getElementById('root');
if (!container) throw new Error('Elemento #root nao encontrado no index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
