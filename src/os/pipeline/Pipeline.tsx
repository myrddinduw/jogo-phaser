/**
 * Pipeline (foto 15 do design): a esteira das etapas da missão em cima e a tela da missão (CaseScreen) embaixo. A
 * missão é jogada só aqui no AuroraOS; Correio e Portal levam até ela. A esteira lê a etapa guardada no aparelho e
 * se redesenha quando ela muda (ouvirEtapas) ou quando o progresso muda (missão resolvida).
 */
import { useEffect, useReducer } from 'react';
import { allCases, allMissoes } from '../../content/index';
import { ROTULO_AMBIENTE } from '../../content/schema';
import { comoAbrirMissoes, missoesAbertas } from '../../progress/carreira';
import { resumoDasMissoes } from '../../progress/missoes';
import { useProgress } from '../../progress/useProgress';
import { CaseScreen } from '../../ui/CaseScreen';
import { etapaGuardada, ouvirEtapas } from '../../ui/etapas';
import { Stars } from '../../ui/Stars';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { estadoDaTelaDeMissao } from '../../ui/missoes/telaDeMissao';
import { esteiraDaMissao } from './esteira';
import './pipeline.css';

const SIMBOLO = { feita: '✓', atual: '●', pendente: '○' } as const;
const ROTULO_ESTADO = { feita: 'feita', atual: 'etapa atual', pendente: 'pendente' } as const;

function Trancado({ texto, fracao }: { texto: string; fracao: number }) {
  return (
    <div className="os-janela-aviso os-pipeline-trancado">
      <p><strong>🔒 {texto}</strong></p>
      <span className="bar" role="img" aria-label={`${Math.round(fracao * 100)}% do caminho`}><span style={{ width: `${fracao * 100}%` }} /></span>
    </div>
  );
}

export function Pipeline({ params, abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const missoes = allMissoes();
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);
  const id = params.missao;

  useEffect(() => (id ? ouvirEtapas(id, redesenhar) : undefined), [id]);

  if (!id) {
    if (!missoesAbertas(progress, cases)) {
      const info = comoAbrirMissoes(progress, cases);
      return <Trancado texto={info.texto} fracao={info.fracao} />;
    }
    const lista = resumoDasMissoes(progress, missoes, false);
    return (
      <div className="os-pipeline os-pipeline-lista" data-rolagem-principal="">
        <h2>Chamados do Portal</h2>
        <p className="muted">Escolha um chamado para abrir a esteira da missão.</p>
        {lista.length === 0
          ? <p className="muted">Nenhum chamado por enquanto.</p>
          : (
            <ul>
              {lista.map((r) => (
                <li key={r.id}>
                  <button type="button" className="os-pipeline-chamado" onClick={() => abrir('pipeline', { missao: r.id })}>
                    <span className="os-pipeline-linha">
                      <strong>{r.chamado} · {r.titulo}</strong>
                      {r.estrelas > 0 ? <Stars n={r.estrelas} /> : <span className="os-pipeline-tag">novo</span>}
                    </span>
                    <span className="muted">{r.remetente} · {ROTULO_AMBIENTE[r.ambiente]} · {r.etapas} etapas</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
    );
  }

  const estado = estadoDaTelaDeMissao(id, progress, cases, missoes);
  if (estado.tipo === 'desconhecida') {
    return (
      <div className="os-janela-aviso">
        <p><strong>Missão não encontrada.</strong></p>
        <button type="button" onClick={() => abrir('pipeline', {})}>Ver os chamados</button>
      </div>
    );
  }
  if (estado.tipo === 'trancada') return <Trancado texto={estado.texto} fracao={estado.fracao} />;

  const m = estado.missao;
  const info = m.missao!;
  const resolvida = !!progress.records[m.id]?.solved;
  const cartoes = esteiraDaMissao(m, etapaGuardada(m.id) ?? 0, resolvida);

  return (
    <div className="os-pipeline">
      <header className="os-pipeline-topo">
        <p className="os-pipeline-titulo"><strong>{m.titulo}</strong> · {info.chamado} · {info.remetente}</p>
        <span className="os-pipeline-selo">{ROTULO_AMBIENTE[info.ambiente]}</span>
        {resolvida && <span className="os-pipeline-tag">já resolvida: você pode jogar de novo</span>}
      </header>
      <ol className="os-pipeline-esteira" aria-label="Etapas da missão">
        {cartoes.map((c) => (
          <li key={c.n} className={'os-pipeline-cartao os-pipeline-' + c.estado} aria-current={c.estado === 'atual' ? 'step' : undefined}>
            <span className="os-pipeline-linha">
              <strong>{c.n} · {c.titulo}</strong>
              <span aria-label={ROTULO_ESTADO[c.estado]} title={ROTULO_ESTADO[c.estado]}>{SIMBOLO[c.estado]}</span>
            </span>
            <span className="muted">{c.especie}</span>
          </li>
        ))}
      </ol>
      <div className="os-pipeline-corpo" data-rolagem-principal="">
        <CaseScreen key={m.id} id={m.id} light={false} />
      </div>
    </div>
  );
}
