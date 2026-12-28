import { lazy, Suspense, type JSX } from 'react';
import type { Route } from './router';

// Telas da Trilha de Seleção (`#/selecao…`), todas carregadas sob demanda.
const CentroScreen = lazy(() => import('../ui/selecao/CentroScreen'));
const EntrevistaScreen = lazy(() => import('../ui/selecao/entrevista/EntrevistaScreen'));
const CasesScreen = lazy(() => import('../ui/selecao/cases/CasesScreen'));
const SelecaoCaseScreen = lazy(() => import('../ui/selecao/cases/SelecaoCaseScreen'));
const TestesScreen = lazy(() => import('../ui/selecao/testes/TestesScreen'));
const SimuladoScreen = lazy(() => import('../ui/selecao/testes/SimuladoScreen'));
const SimuladoTecnicoScreen = lazy(() => import('../ui/selecao/tecnica/SimuladoTecnicoScreen'));

/** O bloco das rotas `selecao*` (mesmos textos de carregamento e a mesma ordem de antes em `App.tsx`). */
export function TelasSelecao({ route, light }: { route: Route; light: boolean }): JSX.Element | null {
  return (
    <>
      {route.name === 'selecao-entrevista' && (
        <Suspense fallback={<p className="muted">Carregando a Sala de Entrevista…</p>}><EntrevistaScreen key={route.pergunta ?? ''} pergunta={route.pergunta} /></Suspense>
      )}
      <Suspense fallback={<p className="muted">Carregando…</p>}>
        {route.name === 'selecao' && <CentroScreen />}
        {route.name === 'selecao-cases' && <CasesScreen light={light} />}
        {route.name === 'selecao-case' && <SelecaoCaseScreen key={route.id} id={route.id} light={light} />}
        {route.name === 'selecao-testes' && <TestesScreen />}
        {route.name === 'selecao-treino' && <TestesScreen key={`${route.categoria}${route.umaQuestao ? '/selecao' : route.sessao ? '/sessao' : ''}`} categoria={route.categoria} sessao={route.sessao} umaQuestao={route.umaQuestao} />}
        {route.name === 'selecao-simulado' && <SimuladoScreen key={route.tipo} tipo={route.tipo} light={light} />}
        {route.name === 'selecao-entrevista-tecnica' && <SimuladoTecnicoScreen light={light} />}
      </Suspense>
    </>
  );
}
