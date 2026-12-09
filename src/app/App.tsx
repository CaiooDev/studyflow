import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './AppLayout.tsx';
import { UpdatePrompt } from './UpdatePrompt.tsx';
import { TodayPage } from '../features/stats/TodayPage.tsx';
import { SubjectsPage } from '../features/subjects/SubjectsPage.tsx';
import { SubjectDetailPage } from '../features/subjects/SubjectDetailPage.tsx';
import { TimerPage } from '../features/timer/TimerPage.tsx';
import { CardsPage } from '../features/cards/CardsPage.tsx';
import { DeckPage } from '../features/cards/DeckPage.tsx';
import { ReviewSessionPage } from '../features/cards/ReviewSessionPage.tsx';
import { StatsPage } from '../features/stats/StatsPage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { InstallPage } from '../features/settings/InstallPage.tsx';
import { PrivacyPage } from '../features/settings/PrivacyPage.tsx';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<TodayPage />} />
          <Route path="/materias" element={<SubjectsPage />} />
          <Route path="/materias/:subjectId" element={<SubjectDetailPage />} />
          <Route path="/revisar" element={<CardsPage />} />
          <Route path="/revisar/baralhos/:deckId" element={<DeckPage />} />
          <Route path="/cronometro" element={<TimerPage />} />
          <Route path="/estatisticas" element={<StatsPage />} />
          <Route path="/ajustes" element={<SettingsPage />} />
          <Route path="/instalar" element={<InstallPage />} />
          <Route path="/privacidade" element={<PrivacyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>

        {/*
          A sessao de revisao fica FORA do layout das abas, de proposito: um
          cartao por vez, sem barra embaixo nem mini-cronometro dividindo a
          atencao. O botao de fechar e o caminho de volta.
        */}
        <Route path="/revisar/sessao" element={<ReviewSessionPage />} />
        <Route path="/revisar/sessao/:deckId" element={<ReviewSessionPage />} />
      </Routes>
      <UpdatePrompt />
    </BrowserRouter>
  );
}
