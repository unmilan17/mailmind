import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { ErrorBoundary, applyTheme } from '@mailmind/shared/ui';
import { clearCache } from './lib/storage';

// Keep the theme in sync (and follow the phone in "Match phone" mode).
applyTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary onReset={clearCache}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
