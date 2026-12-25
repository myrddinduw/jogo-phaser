import { lazy, Suspense, useEffect, useState } from 'react';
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

const CentroScreen = lazy(() => import('../ui/selecao/CentroScreen'));
const EntrevistaScreen = lazy(() => import('../ui/selecao/entrevista/EntrevistaScreen'));
const CasesScreen = lazy(() => import('../ui/selecao/cases/CasesScreen'));
const SelecaoCaseScreen = lazy(() => import('../ui/selecao/cases/SelecaoCaseScreen'));
// Sala de Testes (Trilha de Seleção): carregada sob demanda.
const TestesScreen = lazy(() => import('../ui/selecao/testes/TestesScreen'));
const SimuladoScreen = lazy(() => import('../ui/selecao/testes/SimuladoScreen'));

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
        {route.name === 'selecao-entrevista' && (
          <Suspense fallback={<p className="muted">Carregando a Sala de Entrevista…</p>}><EntrevistaScreen /></Suspense>
        )}
        <Suspense fallback={<p className="muted">Carregando…</p>}>
          {route.name === 'selecao' && <CentroScreen />}
          {route.name === 'selecao-cases' && <CasesScreen light={light} />}
          {route.name === 'selecao-case' && <SelecaoCaseScreen key={route.id} id={route.id} light={light} />}
          {route.name === 'selecao-testes' && <TestesScreen />}
          {route.name === 'selecao-treino' && <TestesScreen key={`${route.categoria}${route.sessao ? '/sessao' : ''}`} categoria={route.categoria} sessao={route.sessao} />}
          {route.name === 'selecao-simulado' && <SimuladoScreen key={route.tipo} tipo={route.tipo} light={light} />}
        </Suspense>
      </main>
    </div>
  );
}

export function App() {
  return <ProgressProvider><Shell /></ProgressProvider>;
}
