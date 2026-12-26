import type { ReactNode } from 'react';
import { APPS } from './apps';
import { Icone } from './icones';
import { TIPOS_JANELA, type TipoJanela } from './janelas/tipos';

const DA_MESA = TIPOS_JANELA.filter((t) => APPS[t].naMesa);

/** Área de trabalho: ícones dos apps (um clique ou Enter abre) e, por cima, as janelas e o widget. */
export function Mesa({ abrir, children }: { abrir: (t: TipoJanela) => void; children?: ReactNode }) {
  return (
    <div className="os-mesa">
      <div className="os-marca" aria-hidden="true"><Icone nome="logo" /><span>BANCO AURORA</span></div>
      <nav className="os-icones" aria-label="Ícones da área de trabalho">
        {DA_MESA.map((t) => (
          <button key={t} type="button" className="os-icone-mesa" data-app={t} onClick={() => abrir(t)}>
            <span className="os-chip"><Icone nome={t} /></span>
            <span className="os-icone-nome">{APPS[t].titulo}</span>
          </button>
        ))}
      </nav>
      {children}
    </div>
  );
}
