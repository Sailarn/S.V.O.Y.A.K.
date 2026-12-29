import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from '@/App';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StatusBarScrim } from '@/components/StatusBarScrim';
import { initI18n } from '@/i18n';
import { installMediaUnlock } from '@/lib/media/browserDeck';
import { startErrorReports } from '@/lib/monitoring/errorReports';
import { registerServiceWorker } from '@/lib/offline/registerServiceWorker';
import { CrashScreen } from '@/screens/CrashScreen';
import { useAccount } from '@/state/account';
// The game's own fonts ship with it (OFL): a table with no internet looks the same, and
// nothing is fetched from anyone else.
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '@/styles/index.css';

const language = useAccount.getState().language;
document.documentElement.lang = language;

await initI18n(language);
installMediaUnlock();
startErrorReports('client');
registerServiceWorker();

const mount = document.getElementById('root');
if (!mount) throw new Error('#root is missing from index.html');

createRoot(mount).render(
  <StrictMode>
    <ErrorBoundary screen={(error) => <CrashScreen error={error} />}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
    <StatusBarScrim />
  </StrictMode>,
);
