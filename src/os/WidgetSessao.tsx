import type { Case } from '../content/schema';
import type { Progress } from '../progress/model';
import { SessaoDeHoje } from '../ui/SessaoDeHoje';
import { Icone } from './icones';

/**
 * Widget fixo "Sessão de hoje" por cima das janelas: a mesma Sessão de hoje do site (sempre a versão completa), com
 * barra de título como as janelas. Os links dos itens são `#/…` e a ponte de rotas os transforma em janelas.
 */
export function WidgetSessao({ progress, cases, fechar }: { progress: Progress; cases: Case[]; fechar: () => void }) {
  return (
    <aside className="os-sessao" aria-labelledby="os-sessao-titulo" id="os-sessao" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } }}>
      <header className="os-sessao-titulo">
        <Icone nome="sessao" />
        <h2 id="os-sessao-titulo">Sessão de hoje <span>· 20 a 30 minutos</span></h2>
        <button type="button" className="os-sessao-fechar" aria-label="Fechar a Sessão de hoje" title="Fechar (reabre pela barra de tarefas)" onClick={fechar}>✕</button>
      </header>
      <div className="os-sessao-corpo">
        <SessaoDeHoje light={false} progress={progress} cases={cases} />
      </div>
    </aside>
  );
}
