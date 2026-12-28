import { ondeRevisar, relatorioTecnico, rotuloDoTipo, type EstadoTecnico } from '../../../selecao/simuladoTecnico';
import { useProgress } from '../../../progress/useProgress';
import { tituloDoItem } from './itens';

const fmtSeg = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);
const ROTULO_RESULTADO = { certo: '✅ Certo', errado: '❌ Errado', 'sem-resposta': '⏳ Não respondido' } as const;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Relatório do simulado de entrevista técnica: o que acertou, o tempo por item e o que revisar. */
export function RelatorioTecnicoView({ estado, onNovo }: { estado: EstadoTecnico; onNovo: () => void }) {
  const r = relatorioTecnico(estado);
  const { progress } = useProgress();
  return (
    <section className="apt-resultado tec-relatorio">
      <p><a href="#/selecao">← Centro de Seleção</a></p>
      <h2>Relatório do simulado de entrevista técnica</h2>
      {r.motivo === 'tempo' && (
        <p className="muted">O tempo acabou e o simulado foi entregue do jeito que estava.
          {r.semResposta > 0 ? ` ${plural(r.semResposta, 'item ficou', 'itens ficaram')} sem resposta: não respondido não conta como erro.` : ''}</p>
      )}
      {r.houvePausa && <p className="muted tec-houve-pausa">Houve pausa: você pausou {plural(r.pausas, 'vez', 'vezes')}. O tempo parado não contou.</p>}
      <div className="apt-nota">
        <p><strong className="grande">{r.acertos} de {r.total}</strong> certos · {r.erros} {r.erros === 1 ? 'errado' : 'errados'} · {r.semResposta} não {r.semResposta === 1 ? 'respondido' : 'respondidos'}</p>
        <p>Tempo usado: <strong>{fmtSeg(r.tempoUsado)}</strong> de {estado.duracao / 60} min</p>
      </div>

      <h3>Item por item</h3>
      <div className="table-wrap">
        <table className="tec-tabela">
          <thead><tr><th>Item</th><th>Tipo</th><th>Resultado</th><th>Tempo</th></tr></thead>
          <tbody>
            {r.itens.map((l) => (
              <tr key={l.indice}>
                <td>{l.indice + 1}. {tituloDoItem(l.item)}</td>
                <td>{rotuloDoTipo(l.item)}</td>
                <td>{ROTULO_RESULTADO[l.resultado]}</td>
                <td className="num">{fmtSeg(l.segundos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {r.revisar.length > 0 ? (<>
        <h3>O que revisar ({r.revisar.length})</h3>
        <ul className="tec-revisar">
          {r.revisar.map((l) => {
            const resolvido = l.item.tipo === 'sql' || l.item.tipo === 'escolha' ? !!progress.records[l.item.caseId]?.solved : true;
            const o = ondeRevisar(l.item, l.resultado, resolvido);
            return (
              <li key={l.indice}>
                <strong>{tituloDoItem(l.item)}</strong> ({rotuloDoTipo(l.item)}, {ROTULO_RESULTADO[l.resultado].slice(2).toLowerCase()}). {o.texto}{' '}
                <a href={o.href}>Abrir</a>
              </li>
            );
          })}
        </ul>
      </>) : <p className="ok">Tudo certo. Faça outro simulado em alguns dias para ver se continua firme.</p>}

      <div className="actions">
        <button type="button" className="primary" onClick={onNovo}>Fazer outro simulado</button>
        <a className="button" href="#/selecao">Voltar ao Centro de Seleção</a>
      </div>
    </section>
  );
}
