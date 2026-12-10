import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app';
import './index.css';
import { initErrorTracking, reactErrorHooks } from './lib/error-tracking';

initErrorTracking();

createRoot(document.getElementById('root')!, reactErrorHooks).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
