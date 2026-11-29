import { useCallback, useEffect, useState } from 'react';
import { APP_ROUTES, parseAppRoute, type AppRoute } from './router';

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() => parseAppRoute());

  useEffect(() => {
    const handlePopState = () => setRoute(parseAppRoute());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const path = APP_ROUTES[next];
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(next);
    window.scrollTo({ top: 0 });
  }, []);

  return { route, navigate };
}
