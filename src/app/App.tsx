import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import ReviewScreen from '../features/review/ReviewScreen';
import TodayScreen from '../features/today/TodayScreen';
import type { AppData } from './appData';
import { AppDataProvider } from './AppDataProvider';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TodayScreen />} />
      <Route path="/review" element={<ReviewScreen />} />
      {/* Replaced by the placement screen in Task 6. */}
      <Route path="/placement" element={<Navigate to="/" />} />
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
