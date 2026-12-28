import { useEffect, useMemo, useState } from 'react';
import { allCases } from '../../content';
import { auroraSchema } from '../../data/schema';
import type { QueryResult } from '../../engine/types';
import { isDistrictUnlocked } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { ResultTable } from '../../ui/ResultTable';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { DICIONARIO } from './dicionario';
import { textoDaPrevia, valoresDaTabela } from './valores';
import { andarDaTabela, casosQueCitam, rotuloDoAndar, TABELAS_POR_ANDAR } from './tabelas';
import './arquivos.css';

type Previa = { estado: 'carregando' } | { estado: 'erro'; msg: string }
  | { estado: 'ok'; linhas: string; previa: QueryResult; valores: Record<string, string> };

/** Linhas da prévia: só as primeiras; o aviso e os valores distintos evitam concluir que um valor "não existe". */
const LINHAS_PREVIA = 6;

/** Explorador das tabelas do banco de treinamento (semente 1): colunas, dicionário, contagem e prévia. */
export function Arquivos({ params, abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const [tabela, setTabela] = useState(params.tabela && DICIONARIO[params.tabela] ? params.tabela : 'clientes');
  useEffect(() => { if (params.tabela && DICIONARIO[params.tabela]) setTabela(params.tabela); }, [params.tabela]);

  const andares = Object.keys(TABELAS_POR_ANDAR).map(Number).sort((a, b) => a - b);
  const aberto = (andar: number) => isDistrictUnlocked(andar, progress, cases);
  const andar = andarDaTabela(tabela);
  const trancada = !aberto(andar);
  const esquema = auroraSchema().find((t) => t.name === tabela);
  const dic = DICIONARIO[tabela];
  const citam = useMemo(() => casosQueCitam(tabela, cases), [tabela, cases]);

  const [previa, setPrevia] = useState<Previa>({ estado: 'carregando' });
  useEffect(() => {
    if (trancada) return;
    let vivo = true;
    setPrevia({ estado: 'carregando' });
    void (async () => {
      try {
        const run = await (await import('../../engine/duckBrowser')).getBrowserRunner(1);
        const n = await run(`SELECT count(*) AS linhas FROM ${tabela}`);
        const p = await run(`SELECT * FROM ${tabela} LIMIT ${LINHAS_PREVIA}`);
        const linhas = String(n.rows[0]?.[0] ?? '?');
        const cols = auroraSchema().find((t) => t.name === tabela)?.columns ?? [];
        const valores = await valoresDaTabela(tabela, cols, Number(linhas), run);
        if (vivo) setPrevia({ estado: 'ok', linhas, previa: p, valores });
      } catch (e) {
        if (vivo) setPrevia({ estado: 'erro', msg: (e as Error).message });
      }
    })();
    return () => { vivo = false; };
  }, [tabela, trancada]);

  return (
    <div className="os-arquivos">
      <nav className="os-arquivos-arvore" aria-label="Tabelas por andar">
        {andares.map((n) => (
          <div key={n} className="os-arquivos-andar">
            <p className="os-arquivos-andar-titulo">{aberto(n) ? '📂' : '🔒'} {rotuloDoAndar(n)}</p>
            <ul>
              {TABELAS_POR_ANDAR[n].map((t) => (
                <li key={t}>
                  <button className={t === tabela ? 'os-arquivos-item os-arquivos-item-atual' : 'os-arquivos-item'}
                    aria-current={t === tabela ? 'true' : undefined} onClick={() => setTabela(t)}>
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="os-arquivos-detalhe">
        <header className="os-arquivos-cabecalho">
          <div>
            <h2>{tabela}</h2>
            <p className="muted">{dic.descricao}</p>
            <p className="muted">
              {rotuloDoAndar(andar)}
              {!trancada && previa.estado === 'ok' && <> · {previa.linhas} linhas</>}
              {' · '}citada em {citam} {citam === 1 ? 'caso' : 'casos'}
            </p>
          </div>
          {!trancada && <button className="primary" onClick={() => abrir('terminal')}>Abrir no Terminal</button>}
        </header>

        {trancada ? (
          <p className="os-arquivos-trancada" role="status">
            {andar === 4 ? '🔒 Esta tabela abre com o Portal de Dados.' : `🔒 Esta tabela abre com o andar ${andar}. Resolva o andar anterior para ver os dados.`}
          </p>
        ) : previa.estado === 'carregando' ? (
          <p className="muted" aria-live="polite">Carregando a prévia…</p>
        ) : previa.estado === 'erro' ? (
          <p className="error" role="alert">{previa.msg}</p>
        ) : (
          <section className="os-arquivos-previa" aria-label="Prévia das primeiras linhas">
            <h3>Prévia</h3>
            <p className="muted os-arquivos-aviso-previa">{textoDaPrevia(previa.previa.rows.length, Number(previa.linhas))}</p>
            <ResultTable result={previa.previa} />
          </section>
        )}

        <section className="os-arquivos-dicionario" aria-label="Dicionário de dados">
          <h3>Dicionário de dados</h3>
          <table>
            <thead><tr><th>Coluna</th><th>Tipo</th><th>Chave</th><th>O que é</th></tr></thead>
            <tbody>
              {(esquema?.columns ?? []).map((c) => (
                <tr key={c.name}>
                  <td><code>{c.name}</code></td>
                  <td className="muted">{c.type}</td>
                  <td>{dic.colunas[c.name]?.chave && <span className="os-arquivos-chave">{dic.colunas[c.name].chave}</span>}</td>
                  <td>
                    {dic.colunas[c.name]?.oQueE ?? ''}
                    {!trancada && previa.estado === 'ok' && previa.valores[c.name] && (
                      <span className="os-arquivos-valores muted">{previa.valores[c.name]}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
