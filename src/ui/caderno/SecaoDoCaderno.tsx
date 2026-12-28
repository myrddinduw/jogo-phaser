/** Seção do Caderno na Home. Arquivo leve: o editor e o DuckDB só carregam ao abrir #/caderno no computador. */
import { routeToHash } from '../../app/router';

export function SecaoDoCaderno({ light }: { light: boolean }) {
  return (
    <section className="district caderno-secao" id="caderno">
      <h2>📓 Caderno</h2>
      <p className="muted">Texto e consultas SQL lado a lado, com tabela e gráfico, como num notebook de análise. Comece pelo
        caderno guiado "Fechamento do D3" e exporte em .md para o portfólio.{light ? ' · 📌 para o computador' : ''}</p>
      <a className="button" href={routeToHash({ name: 'caderno' })}>Abrir o Caderno</a>
    </section>
  );
}
