import { useCallback, useEffect, useMemo, useRef } from 'react';
import { allCases } from '../../content';
import { CAMADAS, camadaDaTabela } from '../../data/camadas';
import { auroraSchema, type TableSchema } from '../../data/schema';
import { estadoDaCarreira, missoesAbertas } from '../../progress/carreira';
import { useProgress } from '../../progress/useProgress';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { PortalTrancado } from '../portal/Trancado';
import { Terminal } from '../terminal/Terminal';
import { erroDePermissao, tabelasSemPermissao } from './permissao';
import './servidor.css';

export const CHAVE_RASCUNHO_SERVIDOR = 'detetive.os.servidor';
const RASCUNHO_SERVIDOR = '-- Servidor de dados: as camadas do Portal de Dados e o banco de treinamento\nSELECT * FROM analitica_clientes_segmento LIMIT 10;\n';

/** Tabelas agrupadas: cada camada na ordem de CAMADAS, depois o banco de treinamento (sem prefixo). */
function grupos(): { id: string; titulo: string; tabelas: TableSchema[] }[] {
  const todas = auroraSchema();
  return [
    ...CAMADAS.map((c) => ({ id: c.id, titulo: c.nome, tabelas: todas.filter((t) => camadaDaTabela(t.name) === c.id) })),
    { id: 'treinamento', titulo: 'Banco de treinamento', tabelas: todas.filter((t) => camadaDaTabela(t.name) === null) },
  ];
}

/**
 * Servidor de dados (Portal de Dados): o Terminal com o selo do ambiente, rascunho próprio e, ao lado, as tabelas por
 * camada. Só consultas, sem cota: o mesmo motor do Terminal (semente 1). Tabela confidencial com o pedido de acesso
 * sem resposta dá erro de permissão antes de executar (`erroDePermissao`).
 */
export function Servidor(props: PropsConteudoJanela) {
  const { progress } = useProgress();
  const aberto = missoesAbertas(progress, allCases());
  const selo = useMemo(() => estadoDaCarreira(progress, allCases()).selo, [progress]);
  const lista = useRef<HTMLElement>(null);
  const tabela = props.params.tabela;
  const semPermissao = useMemo(() => new Set(tabelasSemPermissao(progress)), [progress]);
  const antesDeExecutar = useCallback((sql: string) => erroDePermissao(sql, progress), [progress]);

  useEffect(() => {
    if (!tabela || !lista.current) return;
    const el = lista.current.querySelector<HTMLDetailsElement>(`details[data-tabela="${CSS.escape(tabela)}"]`);
    if (el) { el.open = true; el.scrollIntoView?.({ block: 'nearest' }); }
  }, [tabela, aberto]);

  if (!aberto) return <PortalTrancado progress={progress} />;

  const lateral = (
    <aside className="os-terminal-lateral os-servidor-lateral" aria-label="Tabelas por camada" ref={lista}>
      <h2 className="os-servidor-titulo">Tabelas por camada</h2>
      {grupos().map((g) => (
        <section key={g.id} className="os-servidor-grupo" aria-label={g.titulo}>
          <h3>{g.titulo}</h3>
          {g.tabelas.map((t) => (
            <details key={t.name} data-tabela={t.name} open={t.name === tabela} className="os-servidor-tabela">
              <summary>{t.name}{semPermissao.has(t.name) && <span className="os-servidor-sem-permissao"> · 🔒 sem permissão</span>}</summary>
              <ul>
                {t.columns.map((c) => <li key={c.name}><code>{c.name}</code> <span>{c.type}</span></li>)}
              </ul>
            </details>
          ))}
        </section>
      ))}
    </aside>
  );

  return (
    <div className="os-servidor">
      <p className="os-servidor-faixa" role="note">
        <span className="os-servidor-selo">{selo}</span>
        <span>Servidor de dados · só consultas (SELECT e WITH): nada do que você roda altera tabelas. Dados fictícios.</span>
      </p>
      <div className="os-servidor-corpo">
        <Terminal
          {...props} chaveRascunho={CHAVE_RASCUNHO_SERVIDOR} rascunhoInicial={RASCUNHO_SERVIDOR} lateral={lateral} antesDeExecutar={antesDeExecutar}
          rodape="Conectado: servidor de dados · camadas do Portal de Dados e banco de treinamento · Somente SELECT e WITH"
        />
      </div>
    </div>
  );
}
