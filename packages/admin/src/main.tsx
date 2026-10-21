import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '@/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import { startErrorReports } from '@/monitoring/errorReports';

startErrorReports('admin');

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
