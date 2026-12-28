import { useEffect, useMemo, useRef, useState } from 'react';
import { allCases, allConceptCards } from '../../content';
import { isDistrictUnlocked } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { ConceptCard } from '../../ui/ConceptCard';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { buscarVerbetes } from './glossario';
import { buscarCartoes, cartoesPorAndar } from './indice';
import './manual.css';

/** Manual do Analista: índice dos cartões de conceito por andar e glossário do banco, com a mesma busca; abre o cartão como no caso. */
export function Manual({ params }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const cards = allConceptCards();
  const aberto = (andar: number) => isDistrictUnlocked(andar, progress, cases);
  const podeAbrir = (id: string | undefined) => {
    const c = id ? cards.find((x) => x.id === id) : undefined;
    return c && aberto(c.distrito) ? c.id : null;
  };
  const [atual, setAtual] = useState<string | null>(() => podeAbrir(params.conceito));
  useEffect(() => { if (params.conceito) setAtual(podeAbrir(params.conceito)); }, [params.conceito]);
  const [termo, setTermo] = useState('');
  const grupos = useMemo(() => cartoesPorAndar(buscarCartoes(cards, termo)), [cards, termo]);
  const verbetes = useMemo(() => buscarVerbetes(termo), [termo]);
  const topo = useRef<HTMLDivElement>(null);
  const glossario = useRef<HTMLElement>(null);
  useEffect(() => { topo.current?.scrollIntoView?.({ block: 'start' }); }, [atual]);

  const cartao = atual ? cards.find((c) => c.id === atual) : undefined;
  return (
    <div className="os-manual" ref={topo}>
      {cartao ? (
        <ConceptCard key={cartao.id} card={cartao} fechar="Voltar ao índice" onClose={() => setAtual(null)} />
      ) : (
        <>
          <label className="os-manual-busca">
            <span>Buscar no manual</span>
            <input type="search" value={termo} placeholder="Ex.: left join, NULL, safra" onChange={(e) => setTermo(e.target.value)} />
          </label>
          {verbetes.length > 0 && (
            <p><button type="button" className="os-manual-ir-glossario" onClick={() => glossario.current?.scrollIntoView?.({ block: 'start' })}>
              📖 Glossário do banco ({verbetes.length})
            </button></p>
          )}
          {grupos.length === 0 && <p className="muted" role="status">Nenhum cartão com “{termo}”.</p>}
          {grupos.map((g) => (
            <section key={g.andar} className="os-manual-andar" aria-label={`Andar ${g.andar}`}>
              <h3>{aberto(g.andar) ? '📘' : '🔒'} Andar {g.andar}</h3>
              <ul>
                {g.cartoes.map((c) => (
                  <li key={c.id}>
                    {aberto(g.andar) ? (
                      <button className="os-manual-item" onClick={() => setAtual(c.id)}>
                        <strong>{c.titulo}</strong>
                        <span className="muted">{c.resumo}</span>
                      </button>
                    ) : (
                      <div className="os-manual-item os-manual-trancado" aria-disabled="true">
                        <strong>{c.titulo}</strong>
                        <span className="muted">🔒 abre com o andar {g.andar}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {verbetes.length > 0 && (
            <section className="os-manual-glossario" aria-label="Glossário do banco" ref={glossario}>
              <h3>📖 Glossário do banco</h3>
              <dl>
                {verbetes.map((v) => (
                  <div key={v.termo} className="os-manual-verbete">
                    <dt>{v.termo}</dt>
                    <dd>{v.definicao}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      )}
    </div>
  );
}
