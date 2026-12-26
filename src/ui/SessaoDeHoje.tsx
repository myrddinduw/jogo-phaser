/** Sessão de hoje (painel do início do site, também usado pelo AuroraOS): itens do dia, boas-vindas e resumo do fim. */
import { useState } from 'react';
import { allMissoes, caseById, conceptCard } from '../content/index';
import type { Case } from '../content/schema';
import { localDay, type Progress } from '../progress/model';
import { QUESTOES_TREINO_TRILHA, sessionSummary, statusDoItem, todaySession, type SessionItem, type TodaySession } from '../progress/session';
import { diasSeguidos, metaDaSemana, textoMotivacao } from '../progress/motivacao';
import { mostrarBoasVindas } from '../progress/primeirosPassos';
import { ROTULOS } from '../aptidao/categorias';
import { routeToHash } from '../app/router';
import { DISTRICTS, type District } from '../map/districts';
import { Stars } from './Stars';
import { chamadoDaSessao } from './missoes/telaDeMissao';

const ROTULO_ITEM: Record<SessionItem['kind'], string> = {
  revisao: '🔁 Revisão', novo: '▶ Caso novo', enigma: '🧩 Enigma de lógica', trilha: '🏢 Trilha de Seleção',
};

/** Título e link de um item da sessão (o da Trilha leva à revisão ou ao treino da Sala de Testes). */
export function textoDoItem(i: SessionItem): { titulo: string; href: string } {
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
export function ResumoDaSessao({ s, progress, today, cases }: { s: TodaySession; progress: Progress; today: string; cases: Case[] }) {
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

export function SessaoDeHoje({ light, progress, cases }: { light: boolean; progress: Progress; cases: Case[] }) {
  const today = localDay(new Date());
  const s = todaySession(progress, today, light, cases, { trilha: true });
  const novato = Object.keys(progress.records).length === 0 && !progress.placement;
  const proximo = s.itens.find((i) => !i.done);
  const [fechado, setFechado] = useState(lerFechado);
  const boasVindas = mostrarBoasVindas(progress, fechado);
  const fecharBoasVindas = () => { try { localStorage.setItem(CHAVE_BOAS_VINDAS, '1'); } catch { /* sem armazenamento: some só nesta visita */ } setFechado(true); };
  const motivacao = textoMotivacao(diasSeguidos(progress, today), metaDaSemana(progress, today));
  // Missões não viram item da sessão: só uma linha com o próximo chamado (no AuroraOS a ponte leva ao Pipeline).
  const chamado = chamadoDaSessao(progress, cases, allMissoes(), light);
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
          {s.concluida && <ResumoDaSessao s={s} progress={progress} today={today} cases={cases} />}
        </>
      )}
      {chamado && <p className="chamado-aberto">📨 Chamado aberto: <a href={routeToHash({ name: 'missao', id: chamado.id })}>{chamado.titulo} ({chamado.chamado})</a></p>}
      {s.paraComputador > 0 && <p className="muted">📌 {s.paraComputador} {s.paraComputador === 1 ? 'revisão de investigação espera' : 'revisões de investigação esperam'} você abrir no computador. Isso não conta como atraso.</p>}
      {novato && !boasVindas && <p className="muted">Já sabe um pouco de SQL? <a href={routeToHash({ name: 'nivelamento' })}>Faça o nivelamento</a> e pule o que já domina.</p>}
      {light && <p className="muted">Versão leve: revisão, lógica e exercícios curtos. Casos com 📌 são para o computador.</p>}
    </section>
  );
}
