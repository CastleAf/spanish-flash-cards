import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import PlacementScreen from '../features/placement/PlacementScreen';
import PracticeScreen from '../features/practice/PracticeScreen';
import ReviewScreen from '../features/review/ReviewScreen';
import SettingsScreen from '../features/settings/SettingsScreen';
import StatsScreen from '../features/stats/StatsScreen';
import TodayScreen from '../features/today/TodayScreen';
import WordsScreen from '../features/words/WordsScreen';
import WordDetailScreen from '../features/words/WordDetailScreen';
import { Button } from '../ui/Button';
import { TabBar } from '../ui/TabBar';
import type { AppData } from './appData';
import { AppDataProvider } from './AppDataProvider';

// Loaded when first opened, to keep the first load small. The service worker has it offline.
const Grammar = lazy(() =>
  import('../features/grammar/Grammar').catch(() => ({
    default: GrammarFailed,
  })),
);

function GrammarFailed() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-ink">
      <p className="text-[14px] text-muted">
        Couldn't load the grammar pages. Check your connection and try again.
      </p>
      <Button
        variant="primary"
        onClick={() => window.location.reload()}
        className="px-8"
      >
        Reload
      </Button>
      <TabBar />
    </main>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TodayScreen />} />
      <Route path="/review" element={<ReviewScreen />} />
      <Route path="/placement" element={<PlacementScreen />} />
      <Route path="/practice" element={<PracticeScreen />} />
      <Route path="/practice/endless" element={<PracticeScreen endless />} />
      <Route path="/words" element={<WordsScreen />} />
      <Route path="/words/:id" element={<WordDetailScreen />} />
      <Route
        path="/grammar/*"
        element={
          <Suspense fallback={<TabBar />}>
            <Grammar />
          </Suspense>
        }
      />
      <Route path="/stats" element={<StatsScreen />} />
      <Route path="/settings" element={<SettingsScreen />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

export default function App({ open }: { open?: () => Promise<AppData> } = {}) {
  return (
    <AppDataProvider open={open}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppDataProvider>
  );
}
