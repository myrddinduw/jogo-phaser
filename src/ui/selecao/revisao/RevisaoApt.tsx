import { useState } from 'react';
import { ROTULOS } from '../../../aptidao';
import { categoriaDeAptId, questaoDaRevisao, registrarRevisaoApt } from '../../../aptidao/simulado';
import type { Confianca } from '../../../progress/model';
import { useProgress } from '../../../progress/useProgress';
import { Confidence } from '../../Confidence';
import { QuestaoView } from '../testes/QuestaoView';
import '../testes/testes.css';

/** Revisão `apt:<categoria>` na fila de revisão: uma questão nova da categoria (sem editor, serve no celular). */
export default function RevisaoApt({ itemId, onDone }: { itemId: string; onDone: () => void }) {
  const { progress, update } = useProgress();
  // A questão é fixada ao abrir: responder muda o histórico, e com ele a semente sorteada.
  const [q] = useState(() => questaoDaRevisao(progress, itemId));
  const [inicio] = useState(() => Date.now());
  const [sel, setSel] = useState<number | null>(null);
  const [conf, setConf] = useState<Confianca | undefined>(undefined);
  const [correto, setCorreto] = useState<boolean | null>(null);
  const cat = categoriaDeAptId(itemId);

  if (!q || !cat) {
    return (
      <section className="today">
        <p>Esta revisão da Sala de Testes não existe mais.</p>
        <button type="button" className="primary" onClick={onDone}>Próxima revisão</button>
      </section>
    );
  }
  const confirmar = () => {
    if (sel === null || correto !== null) return;
    const agora = new Date();
    update((p) => registrarRevisaoApt(p, itemId, q, sel, (agora.getTime() - inicio) / 1000, agora, conf));
    setCorreto(sel === q.resposta);
  };
  return (
    <section className="apt-treino apt-revisao">
      <h2>Revisão da Sala de Testes: {ROTULOS[cat]}</h2>
      <p className="muted">Uma questão nova da categoria em que você errou. Acertando, ela volta cada vez mais espaçada.</p>
      <QuestaoView key={q.id} q={q} escolha={sel} revelar={correto !== null} onEscolher={(i) => { if (correto === null) setSel(i); }} />
      {correto === null ? (
        <>
          {sel !== null && <Confidence value={conf} onChange={setConf} />}
          <button type="button" className="primary" onClick={confirmar} disabled={sel === null}>Confirmar resposta</button>
        </>
      ) : (
        <div className={correto ? 'verdict right' : 'verdict wrong'} role="status">
          <h3>{correto ? 'Certo!' : `Não é essa. A certa é a ${String.fromCharCode(65 + q.resposta)}.`}</h3>
          <p>{q.explicacao}</p>
          <button type="button" className="primary" onClick={onDone}>Próxima revisão</button>
        </div>
      )}
    </section>
  );
}
