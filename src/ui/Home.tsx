import { lazy, Suspense } from 'react';
import { allCases, casesOfDistrict } from '../content/index';
import { isMobileFriendly } from '../content/schema';
import { isDistrictUnlocked, localDay, masteredConcepts, reviewQueue, stars } from '../progress/model';
import { useProgress } from '../progress/useProgress';
import { routeToHash } from '../app/router';
import { DISTRICTS } from '../map/districts';
import { Stars } from './Stars';

const CityMap = lazy(() => import('../map/CityMap'));

const TIPO_ICONE: Record<string, string> = {
  investigacao: '🔎 Investigação', 'prever-saida': '🔮 Prever a saída', 'achar-erro': '🐞 Achar o erro',
  'dados-sujos': '🧹 Dados sujos', logica: '🧩 Lógica', 'montar-pecas': '🧱 Montar peças',
};

export function Home({ light }: { light: boolean }) {
  const { progress } = useProgress();
  const cases = allCases();
  const due = reviewQueue(progress, localDay(new Date()), light, cases).fila;
  const pending = cases.filter((c) => !progress.records[c.id]?.solved && isDistrictUnlocked(c.distrito, progress, cases));
  const next = (light ? pending.find(isMobileFriendly) : undefined) ?? pending[0];
  const mastered = masteredConcepts(progress, cases);
  const novato = Object.keys(progress.records).length === 0 && !progress.placement;
  const abertos = DISTRICTS.filter((d) => casesOfDistrict(d.numero).length > 0 && isDistrictUnlocked(d.numero, progress, cases));

  return (
    <div className="home">
      <section className="today">
        <h2>Sessão de hoje</h2>
        {due.length > 0 && <a className="button primary" href={routeToHash({ name: 'revisao' })}>🔁 Fazer {due.length} {due.length === 1 ? 'revisão' : 'revisões'}</a>}
        {next ? <a className={due.length ? 'button' : 'button primary'} href={routeToHash({ name: 'caso', id: next.id })}>▶ Continuar: {next.titulo}</a>
          : <p>Você resolveu todos os casos disponíveis. Novos distritos chegam em breve!</p>}
        {novato && <p className="muted">Já sabe um pouco de SQL? <a href={routeToHash({ name: 'nivelamento' })}>Faça o nivelamento</a> e pule o que já domina.</p>}
        {light && <p className="muted">Versão leve: revisão, lógica e exercícios curtos. Casos com 📌 são para o computador.</p>}
      </section>

      {!light && (
        <Suspense fallback={<div className="map-placeholder">Carregando o mapa…</div>}>
          <CityMap progress={progress} />
        </Suspense>
      )}

      {abertos.map((d) => {
        const cs = casesOfDistrict(d.numero);
        const conceitos = [...new Set(cs.flatMap((c) => c.conceitos))];
        return (
          <section key={d.numero} className="district" id={`distrito-${d.numero}`}>
            <h2>Distrito {d.numero}: {d.nome}</h2>
            <p className="muted">{d.tema} · Conceitos dominados: {conceitos.filter((k) => mastered.has(k)).length} de {conceitos.length}</p>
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
    </div>
  );
}
