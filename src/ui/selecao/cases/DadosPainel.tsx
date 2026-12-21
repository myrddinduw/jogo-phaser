import { useEffect, useState } from 'react';
import type { QueryResult } from '../../../engine/types';
import type { Setor } from '../../../selecao/cases';
import { ResultTable } from '../../ResultTable';

/** Roda a consulta de apoio de um case (os dados do painel, no BI) na base de treino do setor. Só no computador. */
export default function DadosPainel({ sql, base }: { sql: string; base?: Setor }) {
  const [r, setR] = useState<QueryResult | string | null>(null);
  useEffect(() => {
    let vivo = true;
    void import('../../../engine/duckBrowser')
      .then(async (m) => (await m.getBrowserRunner(1, base))(sql))
      .then((x) => { if (vivo) setR(x); }, (e: Error) => { if (vivo) setR(e.message); });
    return () => { vivo = false; };
  }, [sql, base]);
  if (r === null) return <p className="muted">Carregando os dados…</p>;
  if (typeof r === 'string') return <p className="error">{r}</p>;
  return <ResultTable result={r} />;
}
