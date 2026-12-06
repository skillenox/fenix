import { useEffect, useState } from 'react';

export type Route = 'hoy' | 'salud' | 'docs' | 'ia' | 'ficha';
const ROUTES: Route[] = ['hoy', 'salud', 'docs', 'ia', 'ficha'];

function readRoute(): Route {
  const r = window.location.hash.replace(/^#\/?/, '') as Route;
  return ROUTES.includes(r) ? r : 'hoy';
}

export function go(r: Route) {
  window.location.hash = `/${r}`;
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => {
    const on = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
