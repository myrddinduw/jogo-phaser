import { lazy, Suspense } from 'react';
import { allCases, casesOfDistrict, placementOf } from '../content/index';
import { isMobileFriendly } from '../content/schema';
import { consolidatedConcepts, isDistrictUnlocked, masteredConcepts, stars } from '../progress/model';
import { comoAbrirDistrito, O_QUE_E_DOMINAR, textoComoAbrir, type ComoAbrir } from '../progress/desbloqueio';
import { useProgress } from '../progress/useProgress';
import { routeToHash } from '../app/router';
import { CENTRO_SELECAO, DISTRICTS } from '../map/districts';
import { SessaoDeHoje } from './SessaoDeHoje';
import { SecaoDaExpressa } from './expressa/ExpressaScreen';
import { SecaoDaRevisaoCodigo } from './revisaoCodigo/RevisaoCodigoScreen';
import { SecaoDaCentral } from './modelos/SecaoDaCentral';
import { SecaoDoObservatorio } from './observatorio/SecaoDoObservatorio';
import { SecaoDoCaderno } from './caderno/SecaoDoCaderno';
import { SecaoDosPaineis } from './paineis/SecaoDosPaineis';
import { ListaDeMissoes, PortalFechado, TEXTO_MISSOES } from './missoes/MissoesScreen';
import { secaoDeMissoes } from './missoes/telaDeMissao';
import { Stars } from './Stars';

const CityMap = lazy(() => import('../map/CityMap'));

const TIPO_ICONE: Record<string, string> = {
  investigacao: '🔎 Investigação', 'prever-saida': '🔮 Prever a saída', 'achar-erro': '🐞 Achar o erro',
  'dados-sujos': '🧹 Dados sujos', logica: '🧩 Lógica', 'montar-pecas': '🧱 Montar peças', revisar: '📝 Revisão de código',
};

/** Linha "Para abrir…" com barra de progresso (distrito trancado e cabeçalho do distrito atual). */
function ComoAbrirLinha({ info, explicar }: { info: ComoAbrir; explicar?: boolean }) {
  const texto = textoComoAbrir(info);
  return (
    <div className="como-abrir">
      <p>{texto}</p>
      <span className="bar" role="img" aria-label={`${Math.round(info.fracao * 100)}% do caminho`}><span style={{ width: `${info.fracao * 100}%` }} /></span>
      {explicar && <p className="muted">{O_QUE_E_DOMINAR}</p>}
    </div>
  );
}

export function Home({ light }: { light: boolean }) {
  const { progress } = useProgress();
  const cases = allCases();
  const mastered = masteredConcepts(progress, cases);
  const consolidados = consolidatedConcepts(progress, cases);
  const abertos = DISTRICTS.filter((d) => casesOfDistrict(d.numero).length > 0 && isDistrictUnlocked(d.numero, progress, cases));
  // O próximo distrito com casos que ainda está trancado: aparece na lista com o que falta para abrir.
  const trancado = DISTRICTS.find((d) => casesOfDistrict(d.numero).length > 0 && !isDistrictUnlocked(d.numero, progress, cases));
  const abrirTrancado = trancado ? comoAbrirDistrito(trancado.numero, progress, cases) : null;
  const missoes = secaoDeMissoes(progress, cases);

  return (
    <div className="home">
      <SessaoDeHoje light={light} progress={progress} cases={cases} />

      {!light && (
        <Suspense fallback={<div className="map-placeholder">Carregando o mapa…</div>}>
          <CityMap progress={progress} />
        </Suspense>
      )}

      <section className="district centro-acesso">
        <h2>🏢 {CENTRO_SELECAO.nome}</h2>
        <p className="muted">{CENTRO_SELECAO.tema}. Preparação para processos seletivos de estágio e trainee.</p>
        <a className="button" href={CENTRO_SELECAO.href}>Entrar no Centro de Seleção</a>
      </section>

      <SecaoDaExpressa progress={progress} light={light} />

      <SecaoDaRevisaoCodigo progress={progress} />
      <SecaoDaCentral />
      <SecaoDoObservatorio />
      <SecaoDosPaineis />

      <SecaoDoCaderno light={light} />

      {missoes.tipo !== 'nada' && (
        <section className={missoes.tipo === 'aberta' ? 'district missoes' : 'district missoes trancado'} id="missoes">
          <h2>{missoes.tipo === 'aberta' ? '📨' : '🔒'} Missões de dados</h2>
          <p className="muted">{TEXTO_MISSOES}</p>
          {missoes.tipo === 'aberta' ? <ListaDeMissoes progress={progress} light={light} /> : <PortalFechado texto={missoes.texto} fracao={missoes.fracao} />}
        </section>
      )}

      {abertos.map((d) => {
        const cs = casesOfDistrict(d.numero);
        const conceitos = [...new Set(cs.flatMap((c) => c.conceitos))];
        return (
          <section key={d.numero} className="district" id={`distrito-${d.numero}`}>
            <h2>Distrito {d.numero}: {d.nome}</h2>
            <p className="muted">Área do banco: {d.area} · 🎯 Caso-chefe: {d.chefe}</p>
            {abrirTrancado && abrirTrancado.anterior === d.numero && <ComoAbrirLinha info={abrirTrancado} />}
            <p className="muted">{d.tema} · Conceitos dominados: {conceitos.filter((k) => mastered.has(k)).length} de {conceitos.length}{conceitos.some((k) => consolidados.has(k)) && <> · <span title="Lembrou numa revisão feita 3 ou mais dias depois de dominar">🏅 consolidados: {conceitos.filter((k) => consolidados.has(k)).length}</span></>}</p>
            {placementOf(d.numero) && <p><a href={routeToHash({ name: 'nivelamento', distrito: d.numero })}>Nivelamento do distrito</a></p>}
            <ol className="case-list">
              {cs.map((c) => {
                const desk = light && !isMobileFriendly(c);
                return (
                  <li key={c.id}>
                    <a href={routeToHash({ name: 'caso', id: c.id })} className={desk ? 'desk' : undefined}>
                      <span className="case-title">{c.chefe ? '🎯 ' : ''}{c.titulo}</span>
                      <span className="muted">{TIPO_ICONE[c.tipo]}{desk ? ' · 📌 para o computador' : ''}</span>
                      <Stars n={stars(progress.records[c.id])} />
                    </a>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      {trancado && abrirTrancado && (
        <section className="district trancado" id={`distrito-${trancado.numero}`}>
          <h2>🔒 Distrito {trancado.numero}: {trancado.nome}</h2>
          <p className="muted">Área do banco: {trancado.area} · {trancado.tema}</p>
          <ComoAbrirLinha info={abrirTrancado} explicar />
        </section>
      )}
    </div>
  );
}
