import { createRoot } from 'react-dom/client';
import DesignPreview from './design-preview/DesignPreview';
import NewFinzApp from './app/NewFinzApp';
import { ErrorBoundary } from './app/ErrorBoundary';
import './design/tokens.css';
import './styles.css';

const path = window.location.pathname.replace(/\/+$/, '') || '/';
if (path === '/') {
  window.history.replaceState(null, '', '/app');
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {path === '/design-preview' ? <DesignPreview /> : <NewFinzApp />}
  </ErrorBoundary>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
