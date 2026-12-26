import type { EstadoCarreira } from '../progress/carreira';
import { APPS } from './apps';
import type { Expediente } from './expediente';
import { Icone } from './icones';
import type { EstadoJanelas, TipoJanela } from './janelas/tipos';
import { relogio, tituloDoSelo } from './textosDaCasca';

interface Props {
  estado: EstadoJanelas;
  clicarApp: (t: TipoJanela) => void;
  mostrarMesa: () => void;
  sessaoAberta: boolean;
  alternarSessao: () => void;
  carreira: EstadoCarreira;
  expediente: Expediente;
  agora: Date;
}

/** Barra de tarefas: apps abertos, Sessão de hoje, selo do ambiente, expediente e relógio. F6 traz o foco para cá. */
export function BarraDeTarefas({ estado, clicarApp, mostrarMesa, sessaoAberta, alternarSessao, carreira, expediente, agora }: Props) {
  const r = relogio(agora);
  return (
    <nav className="os-barra" aria-label="Barra de tarefas">
      <button type="button" className="os-barra-inicio" onClick={mostrarMesa} title="Mostrar a área de trabalho" aria-label="Aurora: mostrar a área de trabalho">
        <Icone nome="logo" /><span>Aurora</span>
      </button>
      <span className="os-barra-sep" aria-hidden="true" />
      <div className="os-barra-apps">
        {estado.janelas.map((j) => (
          <button key={j.tipo} type="button" className={'os-barra-app' + (estado.focada === j.tipo ? ' os-ativo' : '') + (j.minimizada ? ' os-minimizado' : '')}
            data-app={j.tipo} aria-pressed={estado.focada === j.tipo} title={APPS[j.tipo].titulo} onClick={() => clicarApp(j.tipo)}>
            <Icone nome={j.tipo} /><span className="os-barra-app-nome">{APPS[j.tipo].titulo}</span>
          </button>
        ))}
      </div>
      <button type="button" className={'os-barra-sessao' + (sessaoAberta ? ' os-ativo' : '')} aria-pressed={sessaoAberta} aria-controls="os-sessao" onClick={alternarSessao}>
        <Icone nome="sessao" /><span>Sessão de hoje</span>
      </button>
      <div className="os-bandeja">
        <span className="os-selo" title={tituloDoSelo(carreira)}>{carreira.selo}</span>
        <div className="os-expediente" title="Expediente de hoje: a Sessão de hoje, de 20 a 30 minutos">
          <span className="os-expediente-texto">{expediente.texto}</span>
          <span className="os-trilho" aria-hidden="true"><i style={{ width: `${Math.round(expediente.fracao * 100)}%` }} /></span>
        </div>
        <time className="os-relogio" dateTime={r.iso}><b>{r.hora}</b><span>{r.data}</span></time>
      </div>
    </nav>
  );
}
