import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { EstadoCarreira } from '../progress/carreira';
import { APPS } from './apps';
import type { Expediente } from './expediente';
import { Icone } from './icones';
import type { EstadoJanelas, TipoJanela } from './janelas/tipos';
import { itensDoMenuIniciar, proximoItemDoMenu, type ItemMenu } from './menuIniciar';
import { relogio, tituloDoSelo } from './textosDaCasca';

interface Props {
  estado: EstadoJanelas;
  /** Ícones da mesa (appsDaMesa): também são os apps do menu Iniciar. */
  tipos: TipoJanela[];
  nome: string;
  clicarApp: (t: TipoJanela) => void;
  abrirApp: (t: TipoJanela) => void;
  mostrarMesa: () => void;
  sessaoAberta: boolean;
  alternarSessao: () => void;
  mostrarSessao: () => void;
  encerrar: () => void;
  carreira: EstadoCarreira;
  expediente: Expediente;
  agora: Date;
}

function iconeDoItem(i: ItemMenu) {
  return i.tipo === 'app' ? i.app : i.tipo === 'sessao' ? 'sessao' : i.tipo === 'mesa' ? 'mesa' : 'sair';
}

/** Menu Iniciar: abre acima do botão, setas andam pelos itens, Esc fecha e devolve o foco ao botão. */
function MenuIniciar({ tipos, nome, aoEscolher, fechar }: { tipos: TipoJanela[]; nome: string; aoEscolher: (i: ItemMenu) => void; fechar: (devolverFoco: boolean) => void }) {
  const itens = itensDoMenuIniciar(tipos);
  const ref = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  const botoes = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];

  useEffect(() => { botoes()[0]?.focus(); }, []);
  // Toque ou clique fora do menu (e fora do botão Iniciar, que alterna sozinho) fecha.
  useEffect(() => {
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      if (ref.current?.contains(alvo) || alvo?.closest?.('.os-barra-iniciar')) return;
      fechar(false);
    };
    document.addEventListener('pointerdown', fora, true);
    return () => document.removeEventListener('pointerdown', fora, true);
  }, [fechar]);

  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(true); return; }
    if (e.key === 'Tab') { fechar(false); return; }
    const lista = botoes();
    const i = proximoItemDoMenu(lista.indexOf(document.activeElement as HTMLButtonElement), lista.length, e.key);
    if (i === null) return;
    e.preventDefault();
    lista[i].focus();
  };

  const apps = itens.filter((i) => i.tipo === 'app');
  const acoes = itens.filter((i) => i.tipo !== 'app');
  const item = (i: ItemMenu) => (
    <button key={i.tipo === 'app' ? i.app : i.tipo} type="button" role="menuitem" className="os-menu-item" data-item={i.tipo === 'app' ? i.app : i.tipo}
      onClick={() => aoEscolher(i)}>
      <Icone nome={iconeDoItem(i)} className="os-icone os-menu-icone" /><span>{i.rotulo}</span>
    </button>
  );
  return (
    <div ref={ref} className="os-menu" id="os-menu-iniciar" role="menu" aria-labelledby={idTitulo} onKeyDown={aoTeclar}>
      <div className="os-menu-topo" id={idTitulo}>
        <Icone nome="logo" className="os-icone os-menu-logo" />
        <span><b>AuroraOS</b><small>{nome} · Diretoria de Dados</small></span>
      </div>
      <div className="os-menu-lista" role="group" aria-label="Apps">{apps.map(item)}</div>
      <div className="os-menu-sep" role="separator" />
      <div className="os-menu-lista" role="group" aria-label="Expediente">{acoes.map(item)}</div>
    </div>
  );
}

/**
 * Barra de tarefas: botão Iniciar (menu com os apps da mesa), apps abertos, Sessão de hoje e a bandeja (mostrar a
 * mesa, selo do ambiente, expediente e relógio). F6 traz o foco para cá.
 */
export function BarraDeTarefas({ estado, tipos, nome, clicarApp, abrirApp, mostrarMesa, sessaoAberta, alternarSessao, mostrarSessao, encerrar, carreira, expediente, agora }: Props) {
  const r = relogio(agora);
  const [menu, setMenu] = useState(false);
  const botaoIniciar = useRef<HTMLButtonElement>(null);
  const fecharMenu = useRef((devolverFoco: boolean) => { setMenu(false); if (devolverFoco) botaoIniciar.current?.focus(); }).current;
  const escolher = (i: ItemMenu) => {
    setMenu(false);
    if (i.tipo === 'app') abrirApp(i.app);
    else if (i.tipo === 'sessao') mostrarSessao();
    else if (i.tipo === 'mesa') mostrarMesa();
    else encerrar();
  };
  return (
    <nav className="os-barra" aria-label="Barra de tarefas">
      <button ref={botaoIniciar} type="button" className={'os-barra-iniciar' + (menu ? ' os-ativo' : '')} aria-haspopup="menu" aria-expanded={menu}
        aria-controls={menu ? 'os-menu-iniciar' : undefined} title="Menu Iniciar: os apps do AuroraOS" onClick={() => setMenu((v) => !v)}>
        <Icone nome="logo" /><span>Iniciar</span>
      </button>
      {menu && <MenuIniciar tipos={tipos} nome={nome} aoEscolher={escolher} fechar={fecharMenu} />}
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
      <button type="button" className="os-barra-mesa" onClick={mostrarMesa} title="Mostrar a área de trabalho" aria-label="Mostrar a área de trabalho">
        <Icone nome="mesa" />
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
