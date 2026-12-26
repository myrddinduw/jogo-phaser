import { useEffect, useMemo, useState } from 'react';
import { allCases, allMissoes } from '../../content';
import { CAMADAS, camadaDaTabela, type IdCamada } from '../../data/camadas';
import { auroraSchema } from '../../data/schema';
import { missoesAbertas } from '../../progress/carreira';
import { resumoDasMissoes } from '../../progress/missoes';
import { useProgress } from '../../progress/useProgress';
import { DICIONARIO } from '../arquivos/dicionario';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { ROTULO_CLASSIFICACAO, ROTULO_PEDIDO_PENDENTE, TEXTO_PEDIDO_PENDENTE, acessoDaTabela, catalogoPorCamada, type EntradaCatalogo } from './catalogo';
import { PortalTrancado } from './Trancado';
import './portal.css';

type Vista = { tipo: 'camada'; camada: IdCamada } | { tipo: 'chamados' };

function vistaInicial(tabela: string | undefined): Vista {
  return { tipo: 'camada', camada: (tabela && camadaDaTabela(tabela)) || CAMADAS[0].id };
}

/** Portal de Dados: catálogo do data lake por camada, painel da tabela e os chamados (missões) das áreas. */
export function Portal({ params, abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const aberto = missoesAbertas(progress, allCases());
  const porCamada = useMemo(() => catalogoPorCamada(), []);
  const chamados = useMemo(() => resumoDasMissoes(progress, allMissoes(), false), [progress]);

  const [vista, setVista] = useState<Vista>(() => vistaInicial(params.tabela));
  const [selecionada, setSelecionada] = useState<string | undefined>(params.tabela);
  useEffect(() => {
    if (params.tabela && camadaDaTabela(params.tabela)) { setVista(vistaInicial(params.tabela)); setSelecionada(params.tabela); }
  }, [params.tabela]);

  if (!aberto) return <PortalTrancado progress={progress} />;

  const lista = vista.tipo === 'camada' ? porCamada[vista.camada] : [];
  const entrada: EntradaCatalogo | undefined = lista.find((e) => e.tabela === selecionada) ?? lista[0];
  const camadaAtual = vista.tipo === 'camada' ? CAMADAS.find((c) => c.id === vista.camada) : undefined;
  const novos = chamados.filter((c) => c.estado === 'nova').length;
  const solicitar = (e: EntradaCatalogo) => { if (e.missao) abrir('pipeline', { missao: e.missao }); };

  return (
    <div className="os-portal">
      <div className="os-portal-barra" role="toolbar" aria-label="Ações do Portal de Dados">
        <p className="os-portal-caminho">
          dados.aurora / {vista.tipo === 'camada' ? <>catálogo / <strong>{camadaAtual?.nome}</strong></> : <strong>chamados</strong>}
        </p>
        {vista.tipo === 'camada' && entrada && (
          <button type="button" className="primary" onClick={() => abrir('servidor', { tabela: entrada.tabela })}>
            Abrir no Servidor
          </button>
        )}
      </div>

      <div className="os-portal-corpo">
        <nav className="os-portal-camadas" aria-label="Camadas do data lake">
          <h3>Camadas</h3>
          <ul>
            {CAMADAS.map((c) => {
              const atual = vista.tipo === 'camada' && vista.camada === c.id;
              return (
                <li key={c.id}>
                  <button type="button" className="os-portal-camada" aria-current={atual ? 'true' : undefined}
                    onClick={() => { setVista({ tipo: 'camada', camada: c.id }); setSelecionada(undefined); }}>
                    <span className="os-portal-camada-nome">
                      {c.medalhao && <span className="os-portal-medalhao" data-medalhao={c.medalhao}>{c.medalhao}</span>}
                      {c.nome}
                    </span>
                    <span className="os-portal-contagem" aria-label={`${porCamada[c.id].length} tabelas`}>{porCamada[c.id].length}</span>
                  </button>
                  <p className="os-portal-resumo">{c.resumo}</p>
                </li>
              );
            })}
          </ul>
          <h3>Chamados</h3>
          <button type="button" className="os-portal-camada" aria-current={vista.tipo === 'chamados' ? 'true' : undefined}
            onClick={() => setVista({ tipo: 'chamados' })}>
            <span>Chamados das áreas</span>
            <span className="os-portal-contagem" aria-label={`${novos} novos`}>{novos}</span>
          </button>
        </nav>

        {vista.tipo === 'chamados' ? (
          <section className="os-portal-lista os-portal-chamados" aria-label="Chamados das áreas">
            {chamados.length === 0 ? (
              <p className="muted">Nenhum chamado por enquanto.</p>
            ) : (
              <ul>
                {chamados.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="os-portal-chamado" onClick={() => abrir('pipeline', { missao: c.id })}>
                      <span className="os-portal-chamado-cabeca">
                        <code>{c.chamado}</code> · {c.remetente}
                        <span className="os-portal-estado" data-estado={c.estado}>
                          {c.estado === 'resolvida' ? `resolvido ${'★'.repeat(c.estrelas)}` : 'novo'}
                        </span>
                      </span>
                      <strong>{c.titulo}</strong>
                      <span className="muted">{c.etapas} {c.etapas === 1 ? 'etapa' : 'etapas'} · abrir no Pipeline →</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <>
            <section className="os-portal-lista" aria-label={`Tabelas da camada ${camadaAtual?.nome ?? ''}`}>
              <table>
                <thead><tr><th>Tabela</th><th>Dono</th><th>Atualização</th><th>Classificação</th><th>Seu acesso</th></tr></thead>
                <tbody>
                  {lista.map((e) => {
                    const acesso = acessoDaTabela(e, progress);
                    const atual = e.tabela === entrada?.tabela;
                    return (
                      <tr key={e.tabela} className={atual ? 'os-portal-linha-atual' : undefined}>
                        <td>
                          <button type="button" className="os-portal-tabela" aria-current={atual ? 'true' : undefined}
                            onClick={() => setSelecionada(e.tabela)}>{e.tabela}</button>
                        </td>
                        <td>{e.dono}</td>
                        <td>{e.atualizacao}</td>
                        <td><span className="os-portal-classe" data-classe={e.classificacao}>{ROTULO_CLASSIFICACAO[e.classificacao]}</span></td>
                        <td>
                          {acesso === 'leitura' ? <span>✓ leitura</span> : (
                            <button type="button" onClick={() => solicitar(e)}>{ROTULO_PEDIDO_PENDENTE}</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {lista.length === 0 && <p className="muted">Nenhuma tabela nesta camada.</p>}
            </section>

            {entrada && <PainelDaTabela e={entrada} acesso={acessoDaTabela(entrada, progress)} abrir={abrir} solicitar={solicitar} />}
          </>
        )}
      </div>
    </div>
  );
}

function PainelDaTabela({ e, acesso, abrir, solicitar }: {
  e: EntradaCatalogo; acesso: 'leitura' | 'solicitar'; abrir: PropsConteudoJanela['abrir']; solicitar: (e: EntradaCatalogo) => void;
}) {
  const dic = DICIONARIO[e.tabela];
  const colunas = auroraSchema().find((t) => t.name === e.tabela)?.columns ?? [];
  return (
    <aside className="os-portal-painel" aria-label={`Tabela ${e.tabela}`}>
      <h3>Tabela selecionada</h3>
      <h2>{e.tabela}</h2>
      <p><span className="os-portal-classe" data-classe={e.classificacao}>{ROTULO_CLASSIFICACAO[e.classificacao]}</span></p>
      {dic && <p>{dic.descricao}</p>}
      <dl className="os-portal-ficha">
        <dt>Dono</dt><dd>{e.dono}</dd>
        <dt>Atualização</dt><dd>{e.atualizacao}</dd>
      </dl>

      <h3>Linhagem</h3>
      <p className="os-portal-linhagem">
        {e.origem.length === 0 ? <span className="muted">sistema de origem</span> : e.origem.map((o) => <code key={o}>{o}</code>)}
        <span aria-hidden="true"> → </span><code className="os-portal-linhagem-atual">{e.tabela}</code>
      </p>

      <h3>Colunas</h3>
      <ul className="os-portal-colunas">
        {colunas.map((c) => (
          <li key={c.name}><code>{c.name}</code> <span className="muted">{dic?.colunas[c.name]?.oQueE ?? c.type}</span></li>
        ))}
      </ul>

      <h3>Colunas sensíveis</h3>
      <p>{e.sensiveis.length ? e.sensiveis.map((s) => <code key={s}>{s}</code>) : <span className="muted">Nenhuma.</span>}</p>

      {acesso === 'solicitar' && <p className="os-portal-pedido">{TEXTO_PEDIDO_PENDENTE}</p>}
      <div className="os-portal-acoes">
        <button type="button" onClick={() => abrir('servidor', { tabela: e.tabela })}>Abrir no Servidor</button>
        {acesso === 'solicitar' && <button type="button" className="primary" onClick={() => solicitar(e)}>{ROTULO_PEDIDO_PENDENTE}</button>}
      </div>
    </aside>
  );
}
