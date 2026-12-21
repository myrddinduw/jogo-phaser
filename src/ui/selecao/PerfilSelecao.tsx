import { CATEGORIAS, ROTULOS } from '../../aptidao';
import { estatisticaSemanal } from '../../aptidao/simulado';
import { localDay } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { allSelecaoCases } from '../../selecao/cases';
import { resumoSelecao } from '../../selecao/centro';
import './centro.css';

const SEMANAS = 4;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const rotuloSemana = (segunda: string) => { const [, m, d] = segunda.split('-'); return `${d}/${m}`; };

/** Perfil: evolução por categoria de raciocínio (acerto e tempo médio por semana) e resumo de cases e entrevista. */
export default function PerfilSelecao() {
  const { progress } = useProgress();
  const porCategoria = estatisticaSemanal(progress);
  const semanas = [...new Set(CATEGORIAS.flatMap((c) => porCategoria[c].map((s) => s.semana)))].sort().slice(-SEMANAS);
  const r = resumoSelecao(progress, localDay(new Date()), allSelecaoCases());

  return (
    <section className="evolucao perfil-selecao">
      <h2>Trilha de Seleção</h2>
      <h3>Raciocínio por semana</h3>
      {semanas.length === 0 ? <p className="muted">Faça um simulado ou um treino na <a href="#/selecao/testes">Sala de Testes</a> para ver aqui a sua evolução por categoria.</p> : (
        <>
          <p className="muted">Acerto, tempo médio por questão (s) e número de questões (q), semana a semana (a semana começa na segunda).</p>
          <div className="semanas" style={{ ['--semanas' as string]: semanas.length }}>
            <div className="semanas-linha semanas-cabeca" aria-hidden="true">
              <span className="semanas-cat" />
              {semanas.map((s) => <span key={s} className="muted">sem. {rotuloSemana(s)}</span>)}
            </div>
            {CATEGORIAS.map((c) => (
              <div key={c} className="semanas-linha">
                <span className="semanas-cat">{ROTULOS[c]}</span>
                {semanas.map((s) => {
                  const v = porCategoria[c].find((x) => x.semana === s);
                  const rot = `${ROTULOS[c]}, semana de ${rotuloSemana(s)}`;
                  return v ? (
                    <span key={s} className="semana-celula" aria-label={`${rot}: ${pct(v.taxa)} de acerto, ${Math.round(v.tempoMedio)} segundos por questão, ${v.respostas} questões`}>
                      <span className="semana-taxa">{pct(v.taxa)}</span>
                      <span className="bar" aria-hidden="true"><span style={{ width: pct(v.taxa) }} /></span>
                      <span className="muted">{Math.round(v.tempoMedio)} s · {v.respostas} q</span>
                    </span>
                  ) : <span key={s} className="semana-celula muted" aria-label={`${rot}: sem respostas`}>—</span>;
                })}
              </div>
            ))}
          </div>
        </>
      )}
      <h3>Cases e entrevista</h3>
      <ul className="stat-list perfil-selecao-resumo">
        <li>
          <span>Cases resolvidos</span>
          <span className="bar" role="img" aria-label={`${r.casesResolvidos} de ${r.casesTotal}`}><span style={{ width: `${(100 * r.casesResolvidos) / Math.max(1, r.casesTotal)}%` }} /></span>
          <span className="muted">{r.casesResolvidos}/{r.casesTotal}</span>
        </li>
      </ul>
      <p>Histórias STAR salvas: <strong>{r.historias}</strong> · Cartões técnicos estudados: <strong>{r.cartoesVistos}</strong>
        {r.cartoesVencidos > 0 && <> · <a href="#/revisao">{r.cartoesVencidos} para revisar hoje</a></>}</p>
    </section>
  );
}
