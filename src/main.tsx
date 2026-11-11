import '@fontsource-variable/manrope';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './app/App.tsx';
import { safeLocalStorage, startThemeSync } from './design/theme';

startThemeSync(
  document.documentElement,
  safeLocalStorage(),
  window.matchMedia('(prefers-color-scheme: dark)'),
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
