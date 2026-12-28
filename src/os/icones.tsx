import { createContext, useContext } from 'react';
import type { TipoJanela } from './janelas/tipos';
import type { Tema } from './temas';

/** Ícones de traço do AuroraOS (Corporativo e Retrô; desenhos próprios do jogo, 24×24, cor do texto). */
const TRACOS = {
  logo: '<path d="M3 17a9 9 0 0 1 18 0"/><path d="M6.5 17a5.5 5.5 0 0 1 11 0"/><path d="M10 17a2 2 0 0 1 4 0"/><path d="M2 20.5h20"/>',
  correio: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12.5 15h4.5"/>',
  arquivos: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  manual: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20V5M8 7h7M8 11h5"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
  rh: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8.5 17.5a3.5 3.5 0 0 1 7 0M10 3v2h4V3"/>',
  predio: '<path d="M5 21V4h10v17M15 9h4v12M3 21h18"/><path d="M8 7h4M8 11h4M8 15h4"/>',
  relatorio: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9.5 17v-3M12.5 17v-5M15.5 17v-2"/>',
  perfil: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16a3.2 3.2 0 0 1 6.4 0M14 10h4M14 13.5h3"/>',
  nivelamento: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  promocao: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12.5h18"/>',
  portal: '<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
  pipeline: '<circle cx="5" cy="12" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M7.3 11 16.7 7M7.3 13l9.4 4"/>',
  servidor: '<rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/><path d="M5.5 8h3M15.5 8h3M5.5 11h3M15.5 11h3"/><circle cx="7" cy="16.5" r="0.8"/><circle cx="17" cy="16.5" r="0.8"/>',
  modelos: '<path d="M4 4v16h16"/><path d="M4 20C9 9 13 6 20 4"/><path d="M4 20 20 4" stroke-dasharray="2 2"/>',
  observatorio: '<path d="m3 13 12-6 2.5 4.5-12 6z"/><path d="m15 7 3-1.5 2.5 4.5-3 1.5"/><path d="M10.5 15.5 7.5 21M10.5 15.5l3 5.5"/>',
  caderno: '<rect x="5" y="3" width="15" height="18" rx="1.5"/><path d="M3 7h4M3 12h4M3 17h4"/><path d="M10 8h6M10 12h6M10 16h3"/>',
  paineis: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 17v-4M10 17v-7M13 17v-2"/><circle cx="17" cy="10" r="2.5"/><path d="M17 7.5V10h2.5"/>',
  sessao: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h9M7.5 17.5h6"/>',
  pessoa: '<circle cx="12" cy="9" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  mesa: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4M6.5 7.5h2M6.5 10.5h2"/>',
  sair: '<path d="M14 4H6v16h8"/><path d="M10 12h10M17 9l3 3-3 3"/>',
} as const satisfies Record<TipoJanela | 'logo' | 'sessao' | 'pessoa' | 'mesa' | 'sair', string>;

export type NomeIcone = keyof typeof TRACOS;

/**
 * Tintas dos ícones de pixel: cada letra da grade vira uma variável do tema (variaveisDoTema). `.` = transparente.
 * k contorno · w claro · c sombra cinza · y amarelo · b azul · g verde · r vermelho.
 */
export const TINTAS_DO_PIXEL = {
  k: '--os-px-contorno', w: '--os-px-claro', c: '--os-relevo-escuro', y: '--os-px-amarelo', b: '--os-px-azul', g: '--os-px-verde', r: '--os-px-vermelho',
} as const;
type Tinta = keyof typeof TINTAS_DO_PIXEL;

/** Ícones de pixel do tema Clássico: desenhos próprios do jogo numa grade de 16×16 (mostrados a 16 ou 32 px). */
export const PIXELS: Record<NomeIcone, readonly string[]> = {
  logo: [
    '................', '................', '......yyyy......', '....yyyyyyyy....', '...yyyyyyyyyy...', '..yyyyyyyyyyyy..', '..yyyyyyyyyyyy..', '.yyyyyyyyyyyyyy.',
    'kkkkkkkkkkkkkkkk', '................', '.bbbbbbbbbbbbbb.', '................', '...bbbbbbbbbb...', '................', '.....bbbbbb.....', '................',
  ],
  correio: [
    '................', '................', 'kkkkkkkkkkkkkkkk', 'kwwwwwwwwwwwwwwk', 'kkwwwwwwwwwwwwkk', 'kwkwwwwwwwwwwkwk', 'kwwkwwwwwwwwkwwk', 'kwwwkwwwwwwkwwwk',
    'kwwwwkkwwkkwwwwk', 'kwwwkwwkkwwkwwwk', 'kwwkwwwwwwwwkwwk', 'kwkwwwwwwwwwwkwk', 'kkwwwwwwwwwwwwkk', 'kkkkkkkkkkkkkkkk', '................', '................',
  ],
  terminal: [
    '................', 'kkkkkkkkkkkkkkkk', 'kcccccccccccccck', 'kckkkkkkkkkkkkck', 'kckgkkkkkkkkkkck', 'kckkgkkkkkkkkkck', 'kckgkkggggkkkkck', 'kckkkkkkkkkkkkck',
    'kckggggkgggkkkck', 'kckkkkkkkkkkkkck', 'kcccccccccccccck', 'kkkkkkkkkkkkkkkk', '......kccck.....', '....kkkkkkkk....', '...kcccccccck...', '...kkkkkkkkkk...',
  ],
  arquivos: [
    '................', '................', '.kkkkk..........', 'kyyyyyk.........', 'kyyyyyykkkkkkkk.', 'kyyyyyyyyyyyyyyk', 'kywwwwwwwwwwwwyk', 'kkkkkkkkkkkkkkkk',
    'kyyyyyyyyyyyyyyk', 'kyyyyyyyyyyyyyyk', 'kyyyyyyyyyyyyyyk', 'kyyyyyyyyyyyyyyk', 'kyyyyyyyyyyyyyck', 'kkkkkkkkkkkkkkkk', '................', '................',
  ],
  manual: [
    '................', '..kkkkkkkkkkk...', '..kbbbbbbbbbbk..', '..kbwwwwwwwwbk..', '..kbwkkkkkwwbk..', '..kbwwwwwwwwbk..', '..kbwkkkkwwwbk..', '..kbwwwwwwwwbk..',
    '..kbbbbbbbbbbk..', '..kbbbbbbbbbbk..', '..kbbbbbbbbbbk..', '..kbbbbbbbbbbk..', '..kkkkkkkkkkkk..', '..kwwwwwwwwwwk..', '...kkkkkkkkkkk..', '................',
  ],
  agenda: [
    '................', '...kk..kk..kk...', '.kkkkkkkkkkkkkk.', '.krrrrrrrrrrrrk.', '.krrrrrrrrrrrrk.', '.kkkkkkkkkkkkkk.', '.kwwwwwwwwwwwwk.', '.kwkwkwkwkwkwwk.',
    '.kwwwwwwwwwwwwk.', '.kwkwkwbbwkwwwk.', '.kwwwwwbbwwwwwk.', '.kwkwkwkwkwkwwk.', '.kwwwwwwwwwwwwk.', '.kkkkkkkkkkkkkk.', '................', '................',
  ],
  rh: [
    '................', '......kkkk......', '......kggk......', '......kggk......', '......kkkk......', '.......kk.......', '..kkkkkkkkkkkk..', '..kk........kk..',
    '..kk........kk..', 'kkkkkk....kkkkkk', 'kbbbbk....kyyyyk', 'kbbbbk....kyyyyk', 'kkkkkk....kkkkkk', '................', '................', '................',
  ],
  predio: [
    '................', '....kkkkkkkk....', '....kcccccck....', '....kcbccbck....', '....kcccccck....', '....kcbccbck....', '....kcccccck....', 'kkkkkcbccbckkkkk',
    'kcccccccccccccck', 'kcbcbccbccbcbcck', 'kcccccccccccccck', 'kcbcbccbccbcbcck', 'kccccckkkkccccck', 'kccccckwwkccccck', 'kkkkkkkkkkkkkkkk', '................',
  ],
  relatorio: [
    '................', '..kkkkkkkkk.....', '..kwwwwwwwkk....', '..kwwwwwwwkwk...', '..kwwwwwwwkkkk..', '..kwwwwwwwwwwk..', '..kwwwwwwwwrwk..', '..kwwwwwwwwrwk..',
    '..kwwwwwgwwrwk..', '..kwwbwwgwwrwk..', '..kwwbwwgwwrwk..', '..kwwbwwgwwrwk..', '..kwkkkkkkkkwk..', '..kwwwwwwwwwwk..', '..kkkkkkkkkkkk..', '................',
  ],
  perfil: [
    '................', '......kkkk......', '......kcck......', '.kkkkkkkkkkkkkk.', '.kbbbbbbbbbbbbk.', '.kwwwwwwwwwwwwk.', '.kwkkkkwwwwwwwk.', '.kwkyykwkkkkwwk.',
    '.kwkyykwwwwwwwk.', '.kwkkkkwkkkwwwk.', '.kwkbbkwwwwwwwk.', '.kwkkkkwwwwwwwk.', '.kwwwwwwwwwwwwk.', '.kkkkkkkkkkkkkk.', '................', '................',
  ],
  nivelamento: [
    '................', '.....kkkkkk.....', '...kkrrrrrrkk...', '..krrwwwwwwrrk..', '.krwwwwwwwwwwrk.', '.krwwrrrrrrwwrk.', 'krwwrrwwwwrrwwrk', 'krwwrwwrrwwrwwrk',
    'krwwrwwrrwwrwwrk', 'krwwrrwwwwrrwwrk', '.krwwrrrrrrwwrk.', '.krwwwwwwwwwwrk.', '..krrwwwwwwrrk..', '...kkrrrrrrkk...', '.....kkkkkk.....', '................',
  ],
  promocao: [
    '................', '................', '......kkkk......', '.....k....k.....', '.kkkkkkkkkkkkkk.', '.kyyyyyyyyyyyyk.', '.kyyyyyyyyyyyyk.', '.kyyyyyyyyyyyyk.',
    '.kkkkkkwwkkkkkk.', '.kyyyyykkyyyyyk.', '.kyyyyyyyyyyyyk.', '.kyyyyyyyyyyyyk.', '.kyyyyyyyyyyyyk.', '.kkkkkkkkkkkkkk.', '................', '................',
  ],
  portal: [
    '................', '....kkkkkkkk....', '..kkbbbbbbbbkk..', '.kbbwwwwwwwwbbk.', '.kbbbbbbbbbbbbk.', '.kbbbbbbbbbbbbk.', '.kkkbbbbbbbbkkk.', '.kbbkkkkkkkkbbk.',
    '.kbbbbbbbbbbbbk.', '.kbbbbbbbbbbbbk.', '.kkkbbbbbbbbkkk.', '.kbbkkkkkkkkbbk.', '.kbbbbbbbbbbbbk.', '..kkbbbbbbbbkk..', '....kkkkkkkk....', '................',
  ],
  pipeline: [
    '................', '................', '................', '................', 'kkkk..kkkk..kkkk', 'kbbk..kyyk..kggk', 'kbbk..kyyk..kggk', 'kbbkkkkyykkkkggk',
    'kbbkkkkyykkkkggk', 'kbbk..kyyk..kggk', 'kbbk..kyyk..kggk', 'kkkk..kkkk..kkkk', '................', '................', '................', '................',
  ],
  servidor: [
    '....kkkkkkkk....', '....kcccccck....', '....kckkkkck....', '....kcccccck....', '....kckkkkck....', '....kcccccck....', '....kckkkkck....', '....kcccccck....',
    '....kccccgck....', '....kccccrck....', '....kcccccck....', '....kcccccck....', '....kcccccck....', '....kkkkkkkk....', '...kkkkkkkkkk...', '................',
  ],
  modelos: [
    '................', '.kk.............', '.kk..........rr.', '.kk........rrr..', '.kk.......rr....', '.kk.....rrr.....', '.kk....rr.......', '.kk...rr........',
    '.kk..rr.........', '.kk..r..........', '.kk.rr..........', '.kkrr...........', '.kkr............', '.kkkkkkkkkkkkkk.', '.kkkkkkkkkkkkkk.', '................',
  ],
  observatorio: [
    '.y..........kk..', '...........kbbk.', '.........kkbbbbk', '.......kkbbbbbk.', '.....kkbbbbbbk..', '...kkbbbbbbkk...', '..kwbbbbbkk.....', '..kwwbbkk.......',
    '...kkkk.........', '......kk........', '.....kcck.......', '....kc..ck......', '...kc....ck.....', '..kc......ck....', '.kk........kk...', '................',
  ],
  caderno: [
    '................', '..kkkkkkkkkkkk..', '.kkbwwwwwwwwwk..', '..kbwkkkkkkwwk..', '.kkbwwwwwwwwwk..', '..kbwkkkkkwwwk..', '.kkbwwwwwwwwwk..', '..kbwgggwwwwwk..',
    '.kkbwgggwwyywk..', '..kbwgggwwyywk..', '.kkbwwwwwwwwwk..', '..kbwkkkkkkwwk..', '.kkbwwwwwwwwwk..', '..kkkkkkkkkkkk..', '................', '................',
  ],
  paineis: [
    '................', 'kkkkkkkkkkkkkkkk', 'kbbbbbbbbbbbbbbk', 'kkkkkkkkkkkkkkkk', 'kwwwwwwwwwwwwwwk', 'kwwwwwyywwwwwwwk', 'kwwwwwyywwwwbbwk', 'kwwwwwyywwwwbbwk',
    'kwwggwyywwwwbbwk', 'kwwggwyywrrwbbwk', 'kwwggwyywrrwbbwk', 'kwwggwyywrrwbbwk', 'kwwggwyywrrwbbwk', 'kwkkkkkkkkkkkkwk', 'kkkkkkkkkkkkkkkk', '................',
  ],
  sessao: [
    '......kkkk......', '..kkkkkcckkkkk..', '..kyyyykkyyyyk..', '..kywwwwwwwwyk..', '..kywgwkkkkwyk..', '..kyggwwwwwwyk..', '..kywwwwwwwwyk..', '..kywgwkkkkwyk..',
    '..kyggwwwwwwyk..', '..kywwwwwwwwyk..', '..kywkwkkkkwyk..', '..kywwwwwwwwyk..', '..kyyyyyyyyyyk..', '..kkkkkkkkkkkk..', '................', '................',
  ],
  pessoa: [
    '................', '......kkkk......', '.....kcccck.....', '....kcccccck....', '....kcccccck....', '....kcccccck....', '.....kcccck.....', '......kkkk......',
    '....kkkkkkkk....', '..kkcccccccckk..', '.kcccccccccccck.', 'kcccccccccccccck', 'kcccccccccccccck', 'kkkkkkkkkkkkkkkk', '................', '................',
  ],
  mesa: [
    '................', '................', '................', 'kkkkkkkkkkkkkkkk', 'kbbbbbbbbbbbbbbk', 'kbwbbbbbbbbbbbbk', 'kbbbbbbbbbbbbbbk', 'kbwbbbbbbbbbbbbk',
    'kbbbbbbbbbbbbbbk', 'kbbbbbbbbbbbbbbk', 'kkkkkkkkkkkkkkkk', 'kcccccccccccccck', 'kkkkkkkkkkkkkkkk', '................', '................', '................',
  ],
  sair: [
    '................', '..kkkkkkkk......', '..kyyyyyyk......', '..kyyyyyyk......', '..kyyyyyyk......', '..kyyyyyyk..k...', '..kyyyyyyk..kk..', '..kyyyykyrrrrrk.',
    '..kyyyykyrrrrrk.', '..kyyyyyyk..kk..', '..kyyyyyyk..k...', '..kyyyyyyk......', '..kyyyyyyk......', '..kkkkkkkk......', '................', '................',
  ],
};

/** Uma faixa horizontal de pixels vizinhos com a mesma tinta (um <rect> só). */
export interface Faixa { x: number; y: number; w: number; tinta: Tinta }

export function retangulosDoPixel(linhas: readonly string[]): Faixa[] {
  const faixas: Faixa[] = [];
  linhas.forEach((linha, y) => {
    for (let x = 0; x < linha.length;) {
      const ch = linha[x];
      let fim = x + 1;
      while (fim < linha.length && linha[fim] === ch) fim++;
      if (ch !== '.') faixas.push({ x, y, w: fim - x, tinta: ch as Tinta });
      x = fim;
    }
  });
  return faixas;
}

const SVG_DOS_PIXELS = new Map<NomeIcone, string>();
function svgDosPixels(nome: NomeIcone): string {
  let s = SVG_DOS_PIXELS.get(nome);
  if (!s) {
    s = retangulosDoPixel(PIXELS[nome]).map((f) => `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="1" style="fill:var(${TINTAS_DO_PIXEL[f.tinta]})"/>`).join('');
    SVG_DOS_PIXELS.set(nome, s);
  }
  return s;
}

export type EstiloIcone = 'traco' | 'pixel';
/** Os ícones de pixel são do Clássico; Corporativo e Retrô continuam com os de traço. */
export function estiloDosIcones(tema: Tema): EstiloIcone { return tema === 'classico' ? 'pixel' : 'traco'; }

/** A casca informa o estilo dos ícones do tema em uso (sem provedor: traço). */
export const EstiloDosIcones = createContext<EstiloIcone>('traco');

export function Icone({ nome, className }: { nome: NomeIcone; className?: string }) {
  const estilo = useContext(EstiloDosIcones);
  if (estilo === 'pixel') {
    return (
      <svg className={(className ?? 'os-icone') + ' os-icone-pixel'} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true" focusable="false"
        dangerouslySetInnerHTML={{ __html: svgDosPixels(nome) }} />
    );
  }
  return (
    <svg className={className ?? 'os-icone'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: TRACOS[nome] }} />
  );
}
