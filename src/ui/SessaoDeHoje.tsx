/** Sessão de hoje (painel do início do site, também usado pelo AuroraOS): itens do dia, boas-vindas e resumo do fim. */
import { useEffect, useState } from 'react';
import { allMissoes, caseById, conceptCard } from '../content/index';
import type { Case } from '../content/schema';
import { localDay, type Progress } from '../progress/model';
import { QUESTOES_TREINO_TRILHA, sessionSummary, statusDoItem, todaySession, type SessionItem, type TodaySession } from '../progress/session';
import {
  DIAS_DO_PLANO, ROTULOS_PLANO, categoriaDoItemPlano, estadoDoPlano, ligarPlano, pausarPlano, registrarDiaDoPlano, resumoDoPlano,
  sortearDiaDoPlano, type CatalogoPlano, type CategoriaPlano,
} from '../progress/planoSelecao';
import { useProgress } from '../progress/useProgress';
import { diasSeguidos, metaDaSemana, textoMotivacao } from '../progress/motivacao';
import { mostrarBoasVindas } from '../progress/primeirosPassos';
import { ROTULOS } from '../aptidao/categorias';
import { routeToHash } from '../app/router';
import { DISTRICTS, type District } from '../map/districts';
import { Stars } from './Stars';
import { chamadoDaSessao } from './missoes/telaDeMissao';

const ROTULO_ITEM: Record<SessionItem['kind'], string> = {
  revisao: '🔁 Revisão', novo: '▶ Caso novo', enigma: '🧩 Enigma de lógica', trilha: '🏢 Trilha de Seleção', selecao: '🎯 Seleção',
};
const ROTULO_PLANO: Record<CategoriaPlano, string> = {
  apt: '🧮 Sala de Testes', tec: '🗂 Cartão técnico', sql: '🔎 SQL', star: '🎤 Entrevista',
};
const rotuloDoItem = (i: SessionItem): string => (i.selecao ? ROTULO_PLANO[i.selecao.categoria] : ROTULO_ITEM[i.kind]);

/** Textos da Sala de Entrevista para o modo Seleção (carregados sob demanda, só com o modo ligado). */
interface CatalogoTela { tec: Map<string, string>; perguntas: Map<string, string> }
const catalogoDoPlano = (c: CatalogoTela): CatalogoPlano => ({ tec: [...c.tec.keys()], perguntas: [...c.perguntas.keys()] });
function useCatalogo(ligado: boolean): CatalogoTela | null {
  const [c, setC] = useState<CatalogoTela | null>(null);
  useEffect(() => {
    if (!ligado || c) return;
    let vivo = true;
    import('../selecao/entrevista').then((m) => {
      if (vivo) setC({ tec: new Map(m.cartoesTecnicos().map((x) => [x.id, x.pergunta.pt])), perguntas: new Map(m.perguntasComportamentais().map((x) => [x.id, x.pt])) });
    }).catch(() => { if (vivo) setC({ tec: new Map(), perguntas: new Map() }); });
    return () => { vivo = false; };
  }, [ligado, c]);
  return c;
}

/** Título de um item do modo Seleção pelo id (também usado no resumo dos 14 dias). */
function tituloDoPlano(id: string, catalogo: CatalogoTela | null): string {
  switch (categoriaDoItemPlano(id)) {
    case 'apt': return `1 questão de ${ROTULOS[id.slice(4) as keyof typeof ROTULOS] ?? id.slice(4)}`;
    case 'tec': return catalogo?.tec.get(id.slice(4)) ?? 'cartão técnico da Sala de Entrevista';
    case 'star': return `responder com uma história STAR: ${catalogo?.perguntas.get(id.slice(5)) ?? 'pergunta de entrevista'}`;
    case 'sql': return `${caseById(id)?.titulo ?? id} (revisão em variante)`;
  }
}

/** Título e link de um item da sessão (o da Trilha leva à revisão ou ao treino da Sala de Testes). */
export function textoDoItem(i: SessionItem, catalogo: CatalogoTela | null = null): { titulo: string; href: string } {
  if (i.selecao) return { titulo: tituloDoPlano(i.caseId, catalogo) + (i.selecao.paraComputador ? ' · 📌 para o computador' : ''), href: i.selecao.href };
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

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Fim dos 14 dias: o que melhorou (primeira semana × segunda), o que caiu e o que revisar. */
function ResumoDoPlano({ progress, catalogo, aberto }: { progress: Progress; catalogo: CatalogoTela | null; aberto: boolean }) {
  const r = resumoDoPlano(progress);
  return (
    <details className="plano-resumo" open={aberto}>
      <summary><strong>Resumo do modo Seleção</strong> · {r.dias} de {DIAS_DO_PLANO} dias · {r.feitos} de {r.total} itens feitos</summary>
      {r.melhorou.length > 0
        ? <p>📈 Melhorou da primeira para a segunda semana: {r.melhorou.map((m) => `${ROTULOS_PLANO[m.categoria]} (${pct(m.antes)} → ${pct(m.depois)})`).join('; ')}.</p>
        : <p>📈 Ainda não dá para comparar as duas semanas: faltam respostas numa delas.</p>}
      {r.piorou.length > 0 && <p>📉 Caiu: {r.piorou.map((m) => `${ROTULOS_PLANO[m.categoria]} (${pct(m.antes)} → ${pct(m.depois)})`).join('; ')}. Vale treinar de novo.</p>}
      {r.revisar.length > 0
        ? <><p>Para revisar (a última resposta no plano saiu errada):</p><ul>{r.revisar.map((id) => <li key={id}>{ROTULO_PLANO[categoriaDoItemPlano(id)]}: {tituloDoPlano(id, catalogo)}</li>)}</ul></>
        : <p>Nenhum item ficou com a última resposta errada.</p>}
    </details>
  );
}

/** Modo Seleção: ligar, pausar e retomar, com o "Dia N de 14". */
function PainelSelecao({ situacao, dia, alternar }: { situacao: ReturnType<typeof estadoDoPlano>['situacao']; dia: number; alternar: () => void }) {
  if (situacao === 'desligado') {
    return (
      <aside className="plano-selecao" aria-label="Modo Seleção">
        <p><strong>🎯 Modo Seleção</strong> (opcional): {DIAS_DO_PLANO} dias de treino para processos seletivos de estágio em dados.
          Cada dia, 20 a 30 minutos com 1 questão da Sala de Testes, 1 cartão técnico, 1 revisão de SQL e 1 pergunta de
          entrevista para responder com uma história STAR. Dá para pausar quando quiser sem perder nada.</p>
        <button type="button" onClick={alternar}>Ligar o modo Seleção</button>
      </aside>
    );
  }
  if (situacao === 'pausado') {
    return (
      <aside className="plano-selecao" aria-label="Modo Seleção">
        <p><strong>🎯 Modo Seleção pausado</strong> {dia > 0 ? `no dia ${dia} de ${DIAS_DO_PLANO}` : 'antes do dia 1'}. Nada se perdeu: ao retomar, o plano segue do dia seguinte.</p>
        <button type="button" onClick={alternar}>Retomar o modo Seleção</button>
      </aside>
    );
  }
  if (situacao === 'concluido') return null;
  return (
    <p className="plano-selecao-linha"><strong className="plano-dia">🎯 Modo Seleção · Dia {dia} de {DIAS_DO_PLANO}</strong>{' '}
      <button type="button" className="ghost" onClick={alternar}>Pausar</button></p>
  );
}

export function SessaoDeHoje({ light, progress, cases }: { light: boolean; progress: Progress; cases: Case[] }) {
  const today = localDay(new Date());
  const { update } = useProgress();
  const plano = estadoDoPlano(progress, today);
  const catalogo = useCatalogo(plano.situacao !== 'desligado');
  const comPlano = plano.situacao === 'ativo';
  // O dia do plano é sorteado e guardado na primeira vez que a sessão abre nele (fica igual o dia todo e nos aparelhos).
  useEffect(() => {
    if (!comPlano || plano.registrado || !catalogo) return;
    update((p) => registrarDiaDoPlano(p, today, sortearDiaDoPlano(p, today, light, cases, catalogoDoPlano(catalogo))));
  }, [comPlano, plano.registrado, catalogo, update, today, light, cases]);
  const alternarPlano = () => update((p) => {
    const e = estadoDoPlano(p, today);
    return e.situacao === 'ativo' ? pausarPlano(p, new Date()) : ligarPlano(p, new Date());
  });
  const s = comPlano && plano.itens
    ? todaySession(progress, today, light, cases, { selecao: plano.itens })
    : todaySession(progress, today, light, cases, { trilha: true });
  const preparando = comPlano && !plano.itens;
  const novato = Object.keys(progress.records).length === 0 && !progress.placement;
  const proximo = s.itens.find((i) => !i.done && !i.selecao?.paraComputador);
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
      <PainelSelecao situacao={plano.situacao} dia={plano.dia} alternar={alternarPlano} />
      {preparando ? <p className="muted" role="status">Preparando o dia {plano.dia} do modo Seleção…</p> : s.itens.length === 0 ? <p>Você resolveu todos os casos disponíveis e não há revisões para hoje. Novos distritos chegam em breve!</p> : (
        <>
          <p className="muted" role="status">{s.concluida ? 'Tudo feito por hoje.' : `Faltam ${s.faltam} de ${s.itens.length} ${s.itens.length === 1 ? 'item' : 'itens'}.`}</p>
          <ol className="session-list">
            {s.itens.map((i) => {
              const c = caseById(i.caseId);
              const d = c ? districtOf(c.distrito) : undefined;
              const { titulo, href } = textoDoItem(i, catalogo);
              const st = statusDoItem(i, progress);
              return (
                <li key={`${i.kind}:${i.caseId}`} data-plano={i.selecao?.categoria} className={i.done ? 'done' : i === proximo ? 'next' : undefined}>
                  <a href={href}>
                    <span className={st.icone === '↻' ? 'session-check again' : 'session-check'} aria-label={st.rotulo}>{st.icone}</span>
                    <span>
                      <span className="case-title">{rotuloDoItem(i)}: {titulo}</span>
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
          {proximo && <a className="button primary" href={textoDoItem(proximo, catalogo).href}>
            {proximo === s.itens[0] ? 'Começar' : 'Continuar'}: {rotuloDoItem(proximo).replace(/^\S+ /, '').toLowerCase()}</a>}
          {s.concluida && <ResumoDaSessao s={s} progress={progress} today={today} cases={cases} />}
        </>
      )}
      {(plano.situacao === 'concluido' || (comPlano && plano.dia === DIAS_DO_PLANO && s.concluida)) && (
        <ResumoDoPlano progress={progress} catalogo={catalogo} aberto />
      )}
      {chamado && <p className="chamado-aberto">📨 Chamado aberto: <a href={routeToHash({ name: 'missao', id: chamado.id })}>{chamado.titulo} ({chamado.chamado})</a></p>}
      {s.paraComputador > 0 && <p className="muted">📌 {s.paraComputador} {s.paraComputador === 1 ? 'revisão de investigação espera' : 'revisões de investigação esperam'} você abrir no computador. Isso não conta como atraso.</p>}
      {novato && !boasVindas && <p className="muted">Já sabe um pouco de SQL? <a href={routeToHash({ name: 'nivelamento' })}>Faça o nivelamento</a> e pule o que já domina.</p>}
      {light && <p className="muted">Versão leve: revisão, lógica e exercícios curtos. Casos com 📌 são para o computador.</p>}
    </section>
  );
}
