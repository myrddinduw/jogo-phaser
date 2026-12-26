import { allCases } from '../../content';
import { comoAbrirMissoes } from '../../progress/carreira';
import type { Progress } from '../../progress/model';

/** Portal de Dados ainda fechado (Portal e Servidor): o que falta, com a barra do caminho. */
export function PortalTrancado({ progress }: { progress: Progress }) {
  const info = comoAbrirMissoes(progress, allCases());
  return (
    <div className="os-janela-aviso" role="status">
      <p><strong>🔒 {info.texto}</strong></p>
      <progress max={1} value={info.fracao} aria-label={`${Math.round(info.fracao * 100)}% do caminho até o Portal de Dados`} />
    </div>
  );
}
