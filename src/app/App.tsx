import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import TodayScreen from '../features/today/TodayScreen';
import type { AppData } from './appData';
import { AppDataProvider } from './AppDataProvider';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TodayScreen />} />
      {/* Replaced by the review and placement screens in Tasks 5 and 6. */}
      <Route path="/review" element={<Navigate to="/" />} />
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
