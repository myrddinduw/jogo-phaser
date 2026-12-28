/**
 * #/caderno no site. No computador abre o Caderno completo (carregado sob demanda, com o editor e o DuckDB); no modo
 * leve mostra só o aviso de 📌 para o computador, sem baixar nada pesado.
 */
import { lazy, Suspense } from 'react';
import { CADERNOS_GUIADOS } from '../../caderno/guiados';

const Caderno = lazy(() => import('./Caderno'));

export const TEXTO_DO_CADERNO = 'Um caderno de análise como os da vida real: texto explicando o raciocínio e células SQL que rodam no Banco Aurora, com tabela e gráfico. Exporte em .md para o portfólio.';

export default function CadernoScreen({ light }: { light: boolean }) {
  if (light) {
    return (
      <section className="district caderno-leve">
        <p>📌 O Caderno é para o computador: cada célula roda uma consulta SQL no Banco Aurora, e isso pede o editor e o
          banco completos. Abra o jogo no computador (ou o AuroraOS no app instalado) para usar.</p>
        <p className="muted">{TEXTO_DO_CADERNO}</p>
        <p className="muted">Caderno guiado: {CADERNOS_GUIADOS.map((g) => `${g.titulo} (${g.resumo})`).join(' · ')}</p>
        <a className="button" href="#/">Voltar ao início</a>
      </section>
    );
  }
  return (
    <Suspense fallback={<p className="muted">Abrindo o Caderno…</p>}>
      <Caderno />
    </Suspense>
  );
}
