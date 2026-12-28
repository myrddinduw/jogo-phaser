import { useState, type KeyboardEvent } from 'react';
import { guardarIdioma, lerIdioma, type Idioma } from '../../../selecao/entrevistaUi';
import { Cartoes } from './Cartoes';
import { Historias } from './Historias';
import { Treinar } from './Treinar';
import { abaPelaTecla } from '../../tabsTeclado';
import './entrevista.css';

type Aba = 'historias' | 'treinar' | 'cartoes';
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'historias', rotulo: 'Minhas histórias' },
  { id: 'treinar', rotulo: 'Treinar resposta' },
  { id: 'cartoes', rotulo: 'Cartões técnicos' },
];

/** Sala de Entrevista (Trilha de Seleção): banco de histórias STAR, treino de resposta e cartões técnicos. */
export default function EntrevistaScreen({ pergunta }: { pergunta?: string } = {}) {
  // Começa em "Minhas histórias": é onde um rascunho guardado (a página recarregou no meio da escrita) reabre. Aberta
  // pelo modo Seleção da Sessão de hoje (`pergunta`), começa no treino dessa pergunta.
  const [aba, setAba] = useState<Aba>(pergunta ? 'treinar' : 'historias');
  const [idioma, setIdioma] = useState<Idioma>(() => lerIdioma());
  const trocarIdioma = (i: Idioma) => { setIdioma(i); guardarIdioma(i); };
  // Setas ←/→, Home e End trocam de aba e levam o foco junto (só a aba ativa entra no Tab).
  const teclaNaAba = (e: KeyboardEvent<HTMLButtonElement>) => {
    const nova = abaPelaTecla(ABAS.map((a) => a.id), aba, e.key);
    if (!nova) return;
    e.preventDefault();
    setAba(nova);
    document.getElementById(`aba-${nova}`)?.focus();
  };

  return (
    <div className="entrevista">
      <header className="ent-head">
        <div>
          <h2>🎤 Sala de Entrevista</h2>
          <p className="muted">Prepare suas histórias, treine respostas de 2 minutos e revise perguntas técnicas.</p>
        </div>
        <div className="ent-idioma" role="group" aria-label="Idioma das perguntas">
          {(['pt', 'en'] as const).map((i) => (
            <button key={i} type="button" className={idioma === i ? 'chip on' : 'chip'} aria-pressed={idioma === i}
              onClick={() => trocarIdioma(i)}>{i === 'pt' ? 'Português' : 'English'}</button>
          ))}
        </div>
      </header>
      <div className="ent-abas" role="tablist" aria-label="Partes da Sala de Entrevista">
        {ABAS.map((a) => (
          <button key={a.id} type="button" role="tab" id={`aba-${a.id}`} aria-selected={aba === a.id}
            tabIndex={aba === a.id ? 0 : -1} onKeyDown={teclaNaAba}
            aria-controls={`painel-${a.id}`} className={aba === a.id ? 'on' : ''} onClick={() => setAba(a.id)}>{a.rotulo}</button>
        ))}
      </div>
      <section className="ent-painel" role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`}>
        {aba === 'historias' && <Historias />}
        {aba === 'treinar' && <Treinar idioma={idioma} irParaHistorias={() => setAba('historias')} perguntaInicial={pergunta} />}
        {aba === 'cartoes' && <Cartoes idioma={idioma} />}
      </section>
    </div>
  );
}
