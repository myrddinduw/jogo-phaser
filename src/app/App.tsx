import { useEffect, useState } from 'react';
import { parseRoute, type Route } from './router';

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  return (
    <main className="app">
      <h1>Detetive de Dados</h1>
      <p>Rota: {route.name}</p>
    </main>
  );
}
