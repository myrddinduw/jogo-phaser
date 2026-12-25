import { useMemo, useState } from 'react';
import type { ConceptCard as Card } from '../content/concepts';
import { ordemDasOpcoes } from './logic';
import { MiniTables } from './MiniTable';

interface Props {
  card: Card; onClose: () => void; fechar: string;
  /** Antes do caso: "Tentar sem o cartão" (o cartão fica adiado e abre sozinho se você tropeçar). */
  onTentar?: () => void;
}

/** Cartão de conceito (PRIMM): exemplo resolvido, depois um exemplo com lacuna para você prever. */
export function ConceptCard({ card, onClose, fechar, onTentar }: Props) {
  const [escolha, setEscolha] = useState<number | null>(null);
  const [erradas, setErradas] = useState<number[]>([]);
  const { exemploResolvido: er, exemploLacuna: el } = card;
  const acertou = escolha === el.resposta;
  const ordem = useMemo(() => ordemDasOpcoes(card.id, el.opcoes), [card.id, el.opcoes]);
  const [antes, depois] = el.consultaComLacuna.split('___');
  return (
    <section className="concept" aria-label={`Conceito: ${card.titulo}`}>
      <p className="muted">Conceito</p>
      <h3>{card.titulo}</h3>
      {onTentar && (
        <div className="tentar-primeiro">
          <p className="muted">Já conhece este conceito? Vá direto ao caso: o cartão abre sozinho se você errar ou pedir a dica 2.</p>
          <button className="ghost" onClick={onTentar}>Tentar sem o cartão →</button>
        </div>
      )}
      <p className="story">{card.resumo}</p>
      <h4>Exemplo resolvido</h4>
      <MiniTables tabelas={[er.tabelaMini, er.tabelaMini2]} />
      <pre className="code">{er.consulta}</pre>
      <p><strong>Resultado:</strong> <code>{er.resultado}</code></p>
      <p className="story">{er.comentario}</p>
      <h4>Agora você: o que completa a lacuna para dar o mesmo resultado?</h4>
      <pre className="code">{antes}<mark>{acertou ? el.opcoes[el.resposta] : '___'}</mark>{depois}</pre>
      <div className="options">
        {ordem.map((i) => [el.opcoes[i], i] as const).map(([o, i]) => (
          <button key={i} className={erradas.includes(i) ? 'option crossed' : 'option'} disabled={erradas.includes(i) || acertou}
            onClick={() => { setEscolha(i); if (i !== el.resposta) setErradas((w) => [...w, i]); }}>{o}</button>
        ))}
      </div>
      {escolha !== null && !acertou && <p className="error" role="alert">Não é essa. Compare com o exemplo resolvido.</p>}
      {acertou && <p className="ok" role="status">Isso! Essa completa a consulta.</p>}
      <p className="trap"><strong>Armadilha:</strong> {card.armadilha}</p>
      <button className="primary" onClick={onClose}>{fechar}</button>
    </section>
  );
}
