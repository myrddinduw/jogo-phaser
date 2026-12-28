import type { ReactNode } from 'react';
import { APPS } from './apps';
import { Icone } from './icones';
import type { TipoJanela } from './janelas/tipos';

/**
 * Área de trabalho: ícones dos apps (um clique ou Enter abre) e, por cima, as janelas e o widget. `tipos`: os ícones,
 * na ordem (appsDaMesa).
 */
export function Mesa({ tipos, abrir, children }: { tipos: TipoJanela[]; abrir: (t: TipoJanela) => void; children?: ReactNode }) {
  return (
    <div className="os-mesa">
      <div className="os-marca" aria-hidden="true"><Icone nome="logo" /><span>BANCO AURORA</span><small>AuroraOS · rede corporativa</small></div>
      <nav className="os-icones" aria-label="Ícones da área de trabalho">
        {tipos.map((t) => (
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
