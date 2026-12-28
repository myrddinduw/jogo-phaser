import { lazy, Suspense, useEffect, useState } from 'react';
import { ProgressProvider, useProgress } from '../progress/useProgress';
import { ehIdDeMissao, localDay, reviewQueue } from '../progress/model';
import { allCases } from '../content/index';
import { CaseScreen } from '../ui/CaseScreen';
import { Home } from '../ui/Home';
import { PlacementScreen } from '../ui/PlacementScreen';
import { ProfileScreen } from '../ui/ProfileScreen';
import { ReviewScreen } from '../ui/ReviewScreen';
import MissoesScreen from '../ui/missoes/MissoesScreen';
import MissaoScreen from '../ui/missoes/MissaoScreen';
import ExpressaScreen from '../ui/expressa/ExpressaScreen';
import RevisaoCodigoScreen from '../ui/revisaoCodigo/RevisaoCodigoScreen';
import { parseRoute, type Route } from './router';
import { useLightMode } from './useMobile';
import { TituloDaTela } from './TituloDaTela';
import { TelasSelecao } from './TelasSelecao';
import { escolherCasca, rodandoNoDesktop, type Casca } from './casca';
import { ErroDoApp } from './ErroDoApp';

/** AuroraOS (computador do banco): pacote próprio, baixado só quando a casca escolhida é o AuroraOS. */
const AuroraOS = lazy(() => import('../os/AuroraOS'));
/** Central de Modelos: pacote próprio, baixado só em #/modelos. */
const CentralDeModelos = lazy(() => import('../ui/modelos/CentralDeModelos'));
/** Observatório: simulações em JS puro, baixadas só ao abrir a tela. */
const ObservatorioScreen = lazy(() => import('../ui/observatorio/ObservatorioScreen'));
/** Caderno: no modo leve só o aviso de 📌; no computador o editor e o DuckDB vêm sob demanda. */
const CadernoScreen = lazy(() => import('../ui/caderno/CadernoScreen'));
/** Painéis: montar painéis no estilo BI, com as séries prontas (sem DuckDB), baixados só ao abrir a tela. */
const PaineisScreen = lazy(() => import('../ui/paineis/PaineisScreen'));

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
        {/* #/caso/m-01 passa pela mesma porta de #/missao/m-01 (Portal fechado mostra o que falta). */}
        {route.name === 'caso' && (ehIdDeMissao(route.id) ? <MissaoScreen key={route.id} id={route.id} light={light} />
          : <CaseScreen key={route.id} id={route.id} light={light} />)}
        {route.name === 'missoes' && <MissoesScreen light={light} />}
        {route.name === 'missao' && <MissaoScreen key={route.id} id={route.id} light={light} />}
        {route.name === 'expressa' && <ExpressaScreen light={light} />}
        {route.name === 'revisao-codigo' && <RevisaoCodigoScreen />}
        {route.name === 'modelos' && <Suspense fallback={<p className="muted">Carregando a Central de Modelos…</p>}><CentralDeModelos light={light} /></Suspense>}
        {route.name === 'observatorio' && <Suspense fallback={<p className="muted">Abrindo o Observatório…</p>}><ObservatorioScreen light={light} /></Suspense>}
        {route.name === 'caderno' && <Suspense fallback={<p className="muted">Abrindo o Caderno…</p>}><CadernoScreen light={light} /></Suspense>}
        {route.name === 'paineis' && <Suspense fallback={<p className="muted">Abrindo os Painéis…</p>}><PaineisScreen light={light} /></Suspense>}
        {route.name === 'revisao' && <ReviewScreen key={route.item ?? ''} light={light} item={route.item} />}
        {route.name === 'nivelamento' && <PlacementScreen key={route.distrito ?? 1} distrito={route.distrito ?? 1} />}
        {route.name === 'perfil' && <ProfileScreen />}
        <TelasSelecao route={route} light={light} />
      </main>
    </div>
  );
}

/** Casca escolhida uma vez, ao abrir: o app instalado e `#/os` abrem o AuroraOS; o resto é o site de sempre. */
function cascaAoAbrir(): Casca {
  let sessao: Storage | undefined;
  try { sessao = window.sessionStorage; } catch { sessao = undefined; }
  return escolherCasca({ desktop: rodandoNoDesktop(window), hash: location.hash, sessao });
}

export function App() {
  const [casca] = useState(cascaAoAbrir);
  // ErroDoApp por fora de tudo: uma tela que quebra mostra "Exportar progresso" e "Recomeçar", não a página em branco.
  if (casca === 'os') {
    return (
      <ErroDoApp>
        <ProgressProvider>
          <Suspense fallback={<p className="muted">AuroraOS · iniciando…</p>}><AuroraOS /></Suspense>
        </ProgressProvider>
      </ErroDoApp>
    );
  }
  return <ErroDoApp><ProgressProvider><Shell /></ProgressProvider></ErroDoApp>;
}
