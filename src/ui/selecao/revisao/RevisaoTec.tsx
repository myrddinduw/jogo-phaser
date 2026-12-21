import { cartaoTecnico } from '../../../selecao/entrevista';
import { lerIdioma, marcarCartao } from '../../../selecao/entrevistaUi';
import { useProgress } from '../../../progress/useProgress';
import { Cartao } from '../entrevista/Cartoes';
import '../entrevista/entrevista.css';

/**
 * Revisão `tec:<cartão>` na fila de revisão: pergunta → mostrar resposta → "Eu sabia"/"Não sabia".
 * marcarCartao grava o evento e avança a revisão espaçada (registrarCartaoTecnico).
 */
export default function RevisaoTec({ itemId, n, total, onDone }: { itemId: string; n: number; total: number; onDone: () => void }) {
  const { update } = useProgress();
  const id = itemId.slice('tec:'.length);
  const c = cartaoTecnico(id);
  if (!c) {
    return (
      <section className="today">
        <p>Este cartão técnico não existe mais.</p>
        <button type="button" className="primary" onClick={onDone}>Próxima revisão</button>
      </section>
    );
  }
  return (
    <div className="entrevista">
      <h2>Revisão: cartão técnico</h2>
      <Cartao c={c} idioma={lerIdioma()} n={n} total={total} novo={false}
        onMarcar={(sabia, segundos) => { update((p) => marcarCartao(p, id, sabia, segundos, new Date())); onDone(); }} />
    </div>
  );
}
