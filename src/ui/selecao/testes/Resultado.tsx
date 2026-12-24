import { CATEGORIAS, ROTULOS } from '../../../aptidao';
import { aptId, corrigir, type EstadoSimulado } from '../../../aptidao/simulado';
import { localDay } from '../../../progress/model';
import { revisaoDosItens, rotuloDia } from '../../../progress/proximaRevisao';
import { useProgress } from '../../../progress/useProgress';
import { QuestaoView } from './QuestaoView';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmtSeg = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);

/** Resultado do simulado: nota geral, por categoria, tempo médio e cada errada com a explicação. */
export function Resultado({ estado, onNovo }: { estado: EstadoSimulado; onNovo: () => void }) {
  const r = corrigir(estado);
  const catsComErro = CATEGORIAS.filter((c) => r.erradas.some((x) => x.escolha !== null && x.questao.categoria === c));
  const { progress } = useProgress();
  const diaRevisao = revisaoDosItens(progress.reviews, catsComErro.map(aptId));
  return (
    <section className="apt-resultado">
      <p><a href="#/selecao/testes">← Sala de Testes</a></p>
      <h2>Resultado do simulado de {estado.tipo} min</h2>
      {estado.motivo === 'tempo' && <p className="muted">O tempo acabou e o simulado foi entregue automaticamente.</p>}
      <div className="apt-nota">
        <p><strong className="grande">{r.acertos} de {r.total}</strong> ({pct(r.nota)})</p>
        <p>Tempo médio por questão: <strong>{fmtSeg(r.tempoMedio)}</strong> · {r.respondidas} respondidas</p>
      </div>

      <h3>Por categoria</h3>
      <ul className="stat-list">
        {CATEGORIAS.filter((c) => r.porCategoria[c]).map((c) => {
          const p = r.porCategoria[c]!;
          return (
            <li key={c}>
              <span>{ROTULOS[c]}</span>
              <span className="bar" role="img" aria-label={`${pct(p.acertos / p.total)} de acerto`}>
                <span style={{ width: pct(p.acertos / p.total) }} />
              </span>
              <span>{p.acertos}/{p.total}</span>
            </li>
          );
        })}
      </ul>

      {catsComErro.length > 0 && (
        <p className="apt-revisao">
          As categorias que você errou entraram na revisão{diaRevisao ? ` de ${rotuloDia(diaRevisao, localDay(new Date()))}` : ''}:{' '}
          {catsComErro.map((c) => ROTULOS[c]).join(', ')}.
          Na revisão vem sempre uma questão nova da categoria.
        </p>
      )}

      {r.erradas.length > 0 ? (
        <>
          <h3>Questões para rever ({r.erradas.length})</h3>
          <ol className="apt-erradas">
            {r.erradas.map(({ indice, questao, escolha }) => (
              <li key={indice}>
                <p className="muted">
                  Questão {indice + 1} · {ROTULOS[questao.categoria]} ·{' '}
                  {escolha === null ? 'em branco' : <>sua resposta: {String.fromCharCode(65 + escolha)}</>} · certa:{' '}
                  {String.fromCharCode(65 + questao.resposta)}
                </p>
                <details>
                  <summary>Ver a questão</summary>
                  <QuestaoView q={questao} escolha={escolha} onEscolher={() => undefined} revelar />
                </details>
                <p className="apt-explicacao">{questao.explicacao}</p>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="ok">Nenhum erro. Tente o simulado de 20 min ou suba a dificuldade no treino.</p>
      )}

      <div className="actions">
        <button type="button" className="primary" onClick={onNovo}>Fazer outro simulado</button>
        <a className="button" href="#/selecao/testes">Voltar à Sala de Testes</a>
      </div>
    </section>
  );
}
