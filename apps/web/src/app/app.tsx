import { withoutToken } from '@/lib/url';
import { Analytics } from '@vercel/analytics/react';
import { AppProvider } from './provider';
import { AppRouter } from './router';

export function App() {
  return (
    <AppProvider>
      <AppRouter />
      <Analytics beforeSend={(event) => ({ ...event, url: withoutToken(event.url) })} />
    </AppProvider>
  );
}
