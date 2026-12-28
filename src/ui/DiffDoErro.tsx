import type { AmostraDiferenca } from '../engine/compare';
import { ResultTable } from './ResultTable';

const linhaEmTexto = (r: (string | null)[]) => r.map((v) => (v === null ? 'NULL' : v)).join(', ');

/**
 * Amostra da diferença sob a mensagem de erro (base de treino; amostraNoErro decide quando): até 3 linhas que só a
 * resposta de quem joga tem e até 3 que só a oficial tem; na ordem importante, a primeira posição fora do lugar.
 */
export function DiffDoErro({ amostra, colunas, destaque }: { amostra: AmostraDiferenca; colunas: string[]; destaque?: number }) {
  const { sobrando, faltando, totalSobrando, totalFaltando, foraDeOrdem } = amostra;
  return (
    <div className="diff-erro" aria-label="Amostra da diferença">
      {sobrando.length > 0 && (
        <>
          <p className="muted diff-erro-titulo">Linhas que sobram na sua resposta</p>
          <ResultTable result={{ columns: colunas, rows: sobrando }} total={totalSobrando} destaque={destaque} />
        </>
      )}
      {faltando.length > 0 && (
        <>
          <p className="muted diff-erro-titulo">Linhas que faltam</p>
          <ResultTable result={{ columns: colunas, rows: faltando }} total={totalFaltando} destaque={destaque} />
        </>
      )}
      {foraDeOrdem && (
        <p className="muted diff-erro-titulo">
          A ordem muda na linha {foraDeOrdem.linha}: na sua resposta vem <code>{linhaEmTexto(foraDeOrdem.sua)}</code>;
          {' '}na oficial, <code>{linhaEmTexto(foraDeOrdem.oficial)}</code>.
        </p>
      )}
    </div>
  );
}
