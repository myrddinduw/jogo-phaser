import { lazy, Suspense, useState } from 'react';
import { allCases, caseById, casesOfDistrict, conceptCard, placementOf } from '../content/index';
import { isMobileFriendly, type Case } from '../content/schema';
import { consolidatedConcepts, isDistrictUnlocked, localDay, masteredConcepts, stars, type Progress } from '../progress/model';
import { QUESTOES_TREINO_TRILHA, sessionSummary, statusDoItem, todaySession, type SessionItem, type TodaySession } from '../progress/session';
import { comoAbrirDistrito, O_QUE_E_DOMINAR, textoComoAbrir, type ComoAbrir } from '../progress/desbloqueio';
import { diasSeguidos, metaDaSemana, textoMotivacao } from '../progress/motivacao';
import { mostrarBoasVindas } from '../progress/primeirosPassos';
import { ROTULOS } from '../aptidao/categorias';
import { useProgress } from '../progress/useProgress';
import { routeToHash } from '../app/router';
import { CENTRO_SELECAO, DISTRICTS, type District } from '../map/districts';
import { Stars } from './Stars';

const CityMap = lazy(() => import('../map/CityMap'));

const TIPO_ICONE: Record<string, string> = {
  investigacao: '🔎 Investigação', 'prever-saida': '🔮 Prever a saída', 'achar-erro': '🐞 Achar o erro',
  'dados-sujos': '🧹 Dados sujos', logica: '🧩 Lógica', 'montar-pecas': '🧱 Montar peças',
};

const ROTULO_ITEM: Record<SessionItem['kind'], string> = {
  revisao: '🔁 Revisão', novo: '▶ Caso novo', enigma: '🧩 Enigma de lógica', trilha: '🏢 Trilha de Seleção',
};

/** Título e link de um item da sessão (o da Trilha leva à revisão ou ao treino da Sala de Testes). */
function textoDoItem(i: SessionItem): { titulo: string; href: string } {
  const t = i.trilha;
  if (t) {
    const titulo = t.tipo === 'apt' ? `revisão de ${ROTULOS[t.categoria]} (Sala de Testes)`
      : t.tipo === 'tec' ? 'revisão de um cartão técnico (Sala de Entrevista)'
      : `treino de ${ROTULOS[t.categoria]}, ${QUESTOES_TREINO_TRILHA} questões (Sala de Testes)`;
    return { titulo, href: t.href };
  }
  const href = i.kind === 'revisao' ? routeToHash({ name: 'revisao' }) : routeToHash({ name: 'caso', id: i.caseId });
  return { titulo: caseById(i.caseId)?.titulo ?? i.caseId, href };
}
const districtOf = (n: number): District | undefined => DISTRICTS.find((d) => d.numero === n);
const nomeConceito = (id: string) => conceptCard(id)?.titulo ?? id;
function dataCurta(dia: string, today: string): string {
  if (dia <= today) return 'hoje';
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Fim da sessão: primeiro as conquistas (itens, casos, estrelas, conceitos dominados), depois o que rever. */
function SessionResumo({ s, progress, today, cases }: { s: TodaySession; progress: Progress; today: string; cases: Case[] }) {
  const r = sessionSummary(s, progress, today, cases);
  const partes = [
    plural(r.feitos, 'item feito', 'itens feitos'),
    r.casosResolvidos > 0 ? plural(r.casosResolvidos, 'caso resolvido', 'casos resolvidos') : null,
    r.estrelas > 0 ? `${r.estrelas} ★` : null,
    r.dePrimeira > 0 ? `${r.dePrimeira} de primeira` : null,
  ].filter(Boolean);
  return (
    <div className="verdict right session-summary">
      <h3>Sessão de hoje concluída ✓</h3>
      <p><strong>{partes.join(' · ')}</strong></p>
      {r.conceitosDominados.length > 0 && <p>🏆 {r.conceitosDominados.length === 1 ? 'Conceito dominado hoje' : 'Conceitos dominados hoje'}: {r.conceitosDominados.map((k) => <span key={k} className="tag">{nomeConceito(k)}</span>)}</p>}
      <p>{r.conceitoMaisErrado ? <>Para rever: <strong>{nomeConceito(r.conceitoMaisErrado)}</strong>. </> : 'Nenhum erro hoje. '}
        {r.proximaRevisao ? <>Próxima revisão: <strong>{dataCurta(r.proximaRevisao, today)}</strong>.</> : 'Nenhuma revisão marcada.'}</p>
      <p className="muted">Se quiser continuar, os casos dos distritos abaixo seguem abertos para treinar.</p>
    </div>
  );
}

/** Boas-vindas na primeira visita: some depois do primeiro caso resolvido ou ao fechar (lembrado no aparelho). */
const CHAVE_BOAS_VINDAS = 'detetive-boas-vindas-fechado';
function lerFechado(): boolean { try { return localStorage.getItem(CHAVE_BOAS_VINDAS) === '1'; } catch { return false; } }
function BoasVindas({ fechar }: { fechar: () => void }) {
  return (
    <aside className="boas-vindas" aria-label="Boas-vindas">
      <button className="ghost fechar" aria-label="Fechar boas-vindas" onClick={fechar}>✕</button>
      <p><strong>Você é detetive de dados do Banco Aurora.</strong> Cada caso ensina um conceito de SQL.</p>
      <p>Dominar os conceitos abre o próximo distrito.</p>
      <p>Já sabe SQL? <a href={routeToHash({ name: 'nivelamento' })}>Faça o nivelamento (5 min)</a></p>
    </aside>
  );
}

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

function TodayPanel({ light, progress, cases }: { light: boolean; progress: Progress; cases: Case[] }) {
  const today = localDay(new Date());
  const s = todaySession(progress, today, light, cases, { trilha: true });
  const novato = Object.keys(progress.records).length === 0 && !progress.placement;
  const proximo = s.itens.find((i) => !i.done);
  const [fechado, setFechado] = useState(lerFechado);
  const boasVindas = mostrarBoasVindas(progress, fechado);
  const fecharBoasVindas = () => { try { localStorage.setItem(CHAVE_BOAS_VINDAS, '1'); } catch { /* sem armazenamento: some só nesta visita */ } setFechado(true); };
  const motivacao = textoMotivacao(diasSeguidos(progress, today), metaDaSemana(progress, today));
  return (
    <section className="today">
      {boasVindas && <BoasVindas fechar={fecharBoasVindas} />}
      <h2>Sessão de hoje <span className="muted">· 20 a 30 minutos</span></h2>
      {motivacao && <p className="motivacao">{motivacao}</p>}
      {s.itens.length === 0 ? <p>Você resolveu todos os casos disponíveis e não há revisões para hoje. Novos distritos chegam em breve!</p> : (
        <>
          <p className="muted" role="status">{s.concluida ? 'Tudo feito por hoje.' : `Faltam ${s.faltam} de ${s.itens.length} ${s.itens.length === 1 ? 'item' : 'itens'}.`}</p>
          <ol className="session-list">
            {s.itens.map((i) => {
              const c = caseById(i.caseId);
              const d = c ? districtOf(c.distrito) : undefined;
              const { titulo, href } = textoDoItem(i);
              const st = statusDoItem(i, progress);
              return (
                <li key={`${i.kind}:${i.caseId}`} className={i.done ? 'done' : i === proximo ? 'next' : undefined}>
                  <a href={href}>
                    <span className={st.icone === '↻' ? 'session-check again' : 'session-check'} aria-label={st.rotulo}>{st.icone}</span>
                    <span>
                      <span className="case-title">{ROTULO_ITEM[i.kind]}: {titulo}</span>
                      {(d || i.done) && <span className="muted session-area">
                        {d && `Distrito ${d.numero} · ${d.area}`}
                        {i.done && st.estrelas > 0 && <> · <Stars n={st.estrelas} /></>}
                        {i.done && st.icone === '↻' && ' · volta amanhã'}
                      </span>}
                    </span>
                    {st.dePrimeira && <span className="selo-primeira">de primeira</span>}
                  </a>
                </li>
              );
            })}
          </ol>
          {proximo && <a className="button primary" href={textoDoItem(proximo).href}>
            {proximo === s.itens[0] ? 'Começar' : 'Continuar'}: {ROTULO_ITEM[proximo.kind].replace(/^\S+ /, '').toLowerCase()}</a>}
          {s.concluida && <SessionResumo s={s} progress={progress} today={today} cases={cases} />}
        </>
      )}
      {s.paraComputador > 0 && <p className="muted">📌 {s.paraComputador} {s.paraComputador === 1 ? 'revisão de investigação espera' : 'revisões de investigação esperam'} você abrir no computador. Isso não conta como atraso.</p>}
      {novato && !boasVindas && <p className="muted">Já sabe um pouco de SQL? <a href={routeToHash({ name: 'nivelamento' })}>Faça o nivelamento</a> e pule o que já domina.</p>}
      {light && <p className="muted">Versão leve: revisão, lógica e exercícios curtos. Casos com 📌 são para o computador.</p>}
    </section>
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

  return (
    <div className="home">
      <TodayPanel light={light} progress={progress} cases={cases} />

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
