import { Component, Suspense, lazy, useEffect, useId, useRef, type ComponentType, type KeyboardEvent, type LazyExoticComponent, type MouseEvent, type ReactNode } from 'react';
import { APPS } from './apps';
import { proximoFoco } from './janelas/atalhos';
import type { Encaixe, Janela, PropsConteudoJanela, TipoJanela } from './janelas/tipos';
import { ehLinkDoInicio } from './ponteDeRotas';
import { carregadorDoApp } from './registro';
import { Icone } from './icones';

/** Um React.lazy por tipo, criado uma vez: reabrir a janela não baixa o pedaço de novo. */
const CONTEUDOS = new Map<TipoJanela, LazyExoticComponent<ComponentType<PropsConteudoJanela>> | null>();
function conteudoDe(tipo: TipoJanela) {
  if (!CONTEUDOS.has(tipo)) {
    const carregar = carregadorDoApp(tipo);
    CONTEUDOS.set(tipo, carregar ? lazy(carregar) : null);
  }
  return CONTEUDOS.get(tipo) ?? null;
}

/**
 * Limite de erro: uma janela com problema (ou pedaço de código que não carrega) não derruba a mesa. O React.lazy
 * guarda a falha para sempre; `aoFalhar` apaga o do tipo para "Feche e abra de novo" baixar o pedaço outra vez.
 */
class LimiteDeErro extends Component<{ children: ReactNode; aoFalhar: () => void }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() { return { erro: true }; }
  componentDidCatch(e: unknown) { this.props.aoFalhar(); console.error('Janela do AuroraOS com erro:', e); }
  render() {
    return this.state.erro
      ? <div className="os-janela-aviso" role="alert">Esta janela teve um problema. Feche e abra de novo; o resto do AuroraOS continua funcionando.</div>
      : this.props.children;
  }
}

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

interface Props {
  janela: Janela;
  ativa: boolean;
  camada: number;
  abrir: PropsConteudoJanela['abrir'];
  focar: () => void;
  fechar: () => void;
  minimizar: () => void;
  encaixar: (e: Encaixe) => void;
  /** Toque ou clique dentro da janela (fecha o widget da Sessão de hoje, que fica por cima). */
  tocada: () => void;
  /** Link para o início do site (`#/`) clicado dentro da janela: ela fecha e a Sessão de hoje aparece. */
  voltarAoInicio: () => void;
}

export function Moldura({ janela, ativa, camada, abrir, focar, fechar, minimizar, encaixar, tocada, voltarAoInicio }: Props) {
  const { tipo, encaixe, minimizada, params } = janela;
  const app = APPS[tipo];
  const idTitulo = useId();
  const ref = useRef<HTMLElement>(null);
  const Conteudo = conteudoDe(tipo);

  // Ao ganhar o foco (abrir, alternar, restaurar), a janela leva o foco do teclado para dentro de si.
  useEffect(() => {
    const el = ref.current;
    if (ativa && !minimizada && el && !el.contains(document.activeElement)) el.focus();
  }, [ativa, minimizada]);

  // Tab preso na janela ativa; quem já tratou a tecla (o editor) vence.
  const aoTeclar = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
    const el = ref.current;
    if (!el) return;
    const lista = [...el.querySelectorAll<HTMLElement>(FOCAVEIS)].filter((f) => f.offsetParent !== null || f === document.activeElement);
    const i = proximoFoco(lista.indexOf(document.activeElement as HTMLElement), lista.length, e.shiftKey);
    if (i < 0) return;
    e.preventDefault();
    lista[i].focus();
  };

  // "Voltar ao início" e "← Sessão de hoje" das telas do site: no AuroraOS o início é a mesa com a Sessão de hoje.
  const aoClicar = (e: MouseEvent<HTMLElement>) => {
    const a = (e.target as Element).closest?.('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!ehLinkDoInicio(a.getAttribute('href') ?? '')) return;
    e.preventDefault();
    voltarAoInicio();
  };

  return (
    <section ref={ref} role="dialog" aria-modal="false" aria-labelledby={idTitulo} data-janela={tipo} tabIndex={-1} hidden={minimizada}
      className={`os-janela os-encaixe-${encaixe}${ativa ? ' os-ativa' : ''}`} style={{ zIndex: camada }}
      onMouseDownCapture={() => { tocada(); if (!ativa) focar(); }} onClick={aoClicar} onFocusCapture={() => { if (!ativa) focar(); }} onKeyDown={aoTeclar}>
      <header className="os-janela-titulo">
        <Icone nome={tipo} />
        <h2 id={idTitulo} className="os-janela-nome">{app.titulo}</h2>
        <span className="os-janela-controles">
          <button type="button" aria-label="Minimizar" title="Minimizar" onClick={minimizar}>–</button>
          <button type="button" aria-label="Encaixar à esquerda (Ctrl+F7)" title="Encaixar à esquerda (Ctrl+F7)" aria-pressed={encaixe === 'esquerda'} onClick={() => encaixar('esquerda')}>◧</button>
          <button type="button" aria-label="Encaixar à direita (Ctrl+F8)" title="Encaixar à direita (Ctrl+F8)" aria-pressed={encaixe === 'direita'} onClick={() => encaixar('direita')}>◨</button>
          <button type="button" aria-label="Maximizar (Ctrl+F10)" title="Maximizar (Ctrl+F10)" aria-pressed={encaixe === 'max'} onClick={() => encaixar('max')}>□</button>
          <button type="button" aria-label="Fechar (Ctrl+F4)" title="Fechar (Ctrl+F4)" className="os-fechar" onClick={fechar}>✕</button>
        </span>
      </header>
      <div className="os-janela-corpo" data-rolagem-principal="">
        <LimiteDeErro aoFalhar={() => CONTEUDOS.delete(tipo)}>
          {Conteudo
            ? <Suspense fallback={<p className="os-janela-aviso muted">Abrindo {app.titulo}…</p>}>
                <Conteudo params={params} abrir={abrir} fechar={fechar} ativa={ativa} />
              </Suspense>
            : <div className="os-janela-aviso"><p><strong>Esta janela chega em breve.</strong></p><p className="muted">Enquanto isso, as outras janelas da mesa seguem abertas para você.</p></div>}
        </LimiteDeErro>
      </div>
    </section>
  );
}
