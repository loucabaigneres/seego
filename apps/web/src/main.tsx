import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app';
import './index.css';
import { initAnalytics } from './lib/analytics';
import { initErrorTracking, reactErrorHooks } from './lib/error-tracking';

initErrorTracking();
initAnalytics();

createRoot(document.getElementById('root')!, reactErrorHooks).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
