import { createRoot } from 'react-dom/client';
import DesignPreview from './design-preview/DesignPreview';
import NewFinzApp from './app/NewFinzApp';
import './design/tokens.css';
import './styles.css';

const path = window.location.pathname.replace(/\/+$/, '') || '/';
if (path === '/') {
  window.history.replaceState(null, '', '/app');
}

createRoot(document.getElementById('root')!).render(
  path === '/design-preview' ? <DesignPreview /> : <NewFinzApp />,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
