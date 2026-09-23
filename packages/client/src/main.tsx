import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from '@/App';
import { initI18n } from '@/i18n';
import { installMediaUnlock } from '@/lib/media/browserDeck';
import { useAccount } from '@/state/account';
import '@/styles/index.css';

const language = useAccount.getState().language;
document.documentElement.lang = language;

await initI18n(language);
installMediaUnlock();

const mount = document.getElementById('root');
if (!mount) throw new Error('#root is missing from index.html');

createRoot(mount).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
