import { useEffect, useState } from 'react';
import { ProgressProvider, useProgress } from '../progress/useProgress';
import { localDay, reviewQueue } from '../progress/model';
import { allCases } from '../content/index';
import { CaseScreen } from '../ui/CaseScreen';
import { Home } from '../ui/Home';
import { PlacementScreen } from '../ui/PlacementScreen';
import { ProfileScreen } from '../ui/ProfileScreen';
import { ReviewScreen } from '../ui/ReviewScreen';
import { parseRoute, type Route } from './router';
import { useLightMode } from './useMobile';
import { TituloDaTela } from './TituloDaTela';
import { TelasSelecao } from './TelasSelecao';

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => { setRoute(parseRoute(location.hash)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

function Shell() {
  const route = useRoute();
  const light = useLightMode();
  const { progress } = useProgress();
  const due = reviewQueue(progress, localDay(new Date()), light, allCases()).fila.length;
  return (
    <div className={light ? 'app light' : 'app'}>
      <nav className="topbar">
        <a href="#/" className="brand">🕵️ Detetive de Dados</a>
        <a href="#/revisao">Revisão{due > 0 ? ` (${due})` : ''}</a>
        <a href="#/selecao">Seleção</a>
        <a href="#/nivelamento">Nivelamento</a>
        <a href="#/perfil">Perfil</a>
      </nav>
      <main>
        <TituloDaTela route={route} />
        {route.name === 'inicio' && <Home light={light} />}
        {route.name === 'caso' && <CaseScreen key={route.id} id={route.id} light={light} />}
        {route.name === 'revisao' && <ReviewScreen key={route.item ?? ''} light={light} item={route.item} />}
        {route.name === 'nivelamento' && <PlacementScreen key={route.distrito ?? 1} distrito={route.distrito ?? 1} />}
        {route.name === 'perfil' && <ProfileScreen />}
        <TelasSelecao route={route} light={light} />
      </main>
    </div>
  );
}

export function App() {
  return <ProgressProvider><Shell /></ProgressProvider>;
}
