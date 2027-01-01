import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/big-shoulders/wght.css';
import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-600.css';
import '@fontsource/atkinson-hyperlegible-next/latin-700.css';
import './styles.css';
import './app.css';
import { AppProvider } from './state';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { Today } from './pages/Today';
import { Timeline } from './pages/Timeline';
import { Projects, ProjectDetail } from './pages/Projects';
import { FormatEditor } from './pages/FormatEditor';
import { Tasks, Review, Settings } from './pages/Other';
import { Tracker } from './pages/TrackerPage';
import { Calendar } from './pages/Calendar';
import { Habits } from './pages/Habits';
import { Train } from './pages/Train';
import { Progress } from './pages/Progress';
import { Savings } from './pages/Savings';
import { Stats } from './pages/Stats';
import { Skin } from './pages/Skin';

// Use the theme chosen in Settings, if there is one.
try {
  const theme = localStorage.getItem('logbook.theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  /* follow the system */
}

// The one-file preview runs inside another page, where the address isn't ours.
const Router = import.meta.env.MODE === 'singlefile' ? MemoryRouter : HashRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <AuthGate>
      <Router>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Today />} />
            <Route path="train" element={<Train />} />
            <Route path="skin" element={<Skin />} />
            <Route path="progress" element={<Progress />} />
            <Route path="savings" element={<Savings />} />
            <Route path="tracker" element={<Tracker />} />
            <Route path="habits" element={<Habits />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="timeline" element={<Timeline />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:id" element={<ProjectDetail />} />
            <Route path="formats/:id" element={<FormatEditor />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="stats" element={<Stats />} />
            <Route path="review" element={<Review />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Router>
      </AuthGate>
    </AppProvider>
  </StrictMode>,
);
