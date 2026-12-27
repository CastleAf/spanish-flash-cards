import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import PlacementScreen from '../features/placement/PlacementScreen';
import PracticeScreen from '../features/practice/PracticeScreen';
import ReviewScreen from '../features/review/ReviewScreen';
import SettingsScreen from '../features/settings/SettingsScreen';
import StatsScreen from '../features/stats/StatsScreen';
import TodayScreen from '../features/today/TodayScreen';
import WordsScreen from '../features/words/WordsScreen';
import WordDetailScreen from '../features/words/WordDetailScreen';
import type { AppData } from './appData';
import { AppDataProvider } from './AppDataProvider';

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
