import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import PlacementScreen from '../features/placement/PlacementScreen';
import ReviewScreen from '../features/review/ReviewScreen';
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
      <Route path="/words" element={<WordsScreen />} />
      <Route path="/words/:id" element={<WordDetailScreen />} />
      <Route path="/settings" element={<Navigate to="/" replace />} />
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
