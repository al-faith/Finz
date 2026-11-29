import { createRoot } from 'react-dom/client';
import App from './App';
import DesignPreview from './design-preview/DesignPreview';
import NewFinzApp from './app/NewFinzApp';
import { isAppRoute } from './app/router';
import './design/tokens.css';
import './styles.css';

const path = window.location.pathname.replace(/\/+$/, '');
const isDesignPreview = path === '/design-preview';
const isNewApp = isAppRoute(path);

createRoot(document.getElementById('root')!).render(
  isDesignPreview ? <DesignPreview /> : isNewApp ? <NewFinzApp /> : <App />,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
