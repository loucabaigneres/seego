import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { I18nProvider } from './i18n/I18nProvider';
import './index.css';
import { initAnalytics } from './lib/analytics';

// The site is a single page: the server answers every URL with it (Vite fallback in dev,
// vercel.json rewrite in prod), so old paths like /immersive are brought back to /.
if (window.location.pathname !== '/') {
  window.history.replaceState(null, '', `/${window.location.search}${window.location.hash}`);
}

initAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
