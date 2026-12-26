/**
 * Temas do AuroraOS. As variáveis de `variaveisDoTema` sobrescrevem as do styles.css (--bg … --line) dentro de `.os`
 * e acrescentam as do casco (--os-*). As telas reaproveitadas ainda têm algumas cores fixas no CSS do site: o
 * inventário CORES_FIXAS dá a substituta de cada uma em cada tema (`cssDasCoresFixas`), e um teste confere que o
 * inventário é exatamente o que está em src/ui (cor fixa nova no site falha o teste até ganhar a substituta).
 */
export type Tema = 'corporativo' | 'retro';

export interface Paleta {
  bg: string; panel: string; panel2: string; text: string; muted: string; accent: string; ok: string; bad: string; line: string;
  link: string; textoDestaque: string; mesa: string; barra: string; textoBarra: string; titulo: string; textoTitulo: string; selo: string; textoSelo: string;
}

export const TEMAS: Record<Tema, Paleta> = {
  /** Janelas claras das fotos 03–13: painel branco, texto escuro, barra e títulos azul-petróleo. */
  corporativo: {
    bg: '#e6ecf2', panel: '#ffffff', panel2: '#f3f6f9', text: '#17212b', muted: '#4f5d6c', accent: '#0b5f8a', ok: '#1d7446', bad: '#b3261e', line: '#cfd8e1',
    link: '#0b5f8a', textoDestaque: '#ffffff', mesa: '#0c2433', barra: '#0a1923', textoBarra: '#e6edf3', titulo: '#0e4b6b', textoTitulo: '#ffffff',
    selo: '#fff4d6', textoSelo: '#6b4600',
  },
  /** Terminal âmbar sobre azul-noite, com verde para o que deu certo. */
  retro: {
    bg: '#05090d', panel: '#0b121a', panel2: '#101a25', text: '#ffd58a', muted: '#c9a76a', accent: '#ffb000', ok: '#6fd08c', bad: '#ff7a6b', line: '#3a3020',
    link: '#ffb000', textoDestaque: '#0b121a', mesa: '#05090d', barra: '#000000', textoBarra: '#ffcc66', titulo: '#ffb000', textoTitulo: '#0b121a',
    selo: '#2a1d00', textoSelo: '#ffb000',
  },
};

function luminancia(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Cor fora do formato #rrggbb: ${hex}`);
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste da WCAG 2.x entre duas cores #rrggbb (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export function variaveisDoTema(t: Tema): Record<string, string> {
  const p = TEMAS[t];
  return {
    '--bg': p.bg, '--panel': p.panel, '--panel2': p.panel2, '--text': p.text, '--muted': p.muted, '--accent': p.accent, '--ok': p.ok, '--bad': p.bad,
    '--line': p.line, '--os-link': p.link, '--os-texto-destaque': p.textoDestaque, '--os-mesa': p.mesa, '--os-barra': p.barra,
    '--os-texto-barra': p.textoBarra, '--os-titulo': p.titulo, '--os-texto-titulo': p.textoTitulo, '--os-selo': p.selo, '--os-texto-selo': p.textoSelo,
  };
}

/**
 * Uma cor fixa do CSS do site e a substituta em cada tema. `propriedade` é a longa da cor (`border` vira
 * `border-color`, `background` vira `background-color`), para a regra do tema não zerar largura nem estilo.
 * `texto`: cor do texto na mesma regra, quando o fundo trocado pede (código escuro continua escuro com texto claro).
 */
export interface CorFixa {
  arquivo: string; seletor: string; propriedade: string; cor: string; corporativo: string; retro: string;
  texto?: Partial<Record<Tema, string>>;
}

const ST = 'src/ui/styles.css';
const TESTES = 'src/ui/selecao/testes/testes.css';
const ENTREVISTA = 'src/ui/selecao/entrevista/entrevista.css';
// Fundos do Corporativo: âmbar claro para destaque/dica, azul claro para seleção, vermelho claro para suspeita/aviso.
const AMBAR_CLARO = '#fff4d6', AMBAR_BORDA = '#d9a21f', AZUL_CLARO = '#e3f0f7', VERMELHO_CLARO = '#fbe7e5', CODIGO = '#10222e', TEXTO_CODIGO = '#e6edf3';
// Fundos do Retrô.
const R_AMBAR = '#2a1d00', R_BORDA = '#6b5426', R_VERMELHO = '#2a0f0c';

/** Inventário das cores fixas de src/ui/**\/*.css, na ordem dos arquivos (ordem alfabética) e das linhas. */
export const CORES_FIXAS: readonly CorFixa[] = [
  { arquivo: ENTREVISTA, seletor: '.ent-falta', propriedade: 'border-color', cor: '#5c5320', corporativo: AMBAR_BORDA, retro: R_BORDA },
  { arquivo: TESTES, seletor: '.apt-figura', propriedade: 'background-color', cor: '#0f1118', corporativo: CODIGO, retro: '#000000' },
  { arquivo: TESTES, seletor: '.sim-num.respondida', propriedade: 'background-color', cor: '#3b4262', corporativo: AZUL_CLARO, retro: '#17222f' },
  { arquivo: TESTES, seletor: '.sim-num.respondida', propriedade: 'border-color', cor: '#7d84a0', corporativo: '#0b5f8a', retro: '#c9a76a' },
  { arquivo: TESTES, seletor: '.sim-num.pulada', propriedade: 'background-color', cor: '#3d3520', corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: TESTES, seletor: '.sim-aviso', propriedade: 'background-color', cor: '#3a2420', corporativo: VERMELHO_CLARO, retro: R_VERMELHO },
  { arquivo: ST, seletor: 'pre.code, ol.code', propriedade: 'background-color', cor: '#0f1118', corporativo: CODIGO, retro: '#000000', texto: { corporativo: TEXTO_CODIGO } },
  { arquivo: ST, seletor: 'button.primary, .button.primary', propriedade: 'color', cor: '#14161f', corporativo: '#ffffff', retro: '#0b121a' },
  { arquivo: ST, seletor: '.hint', propriedade: 'background-color', cor: '#2b2a1d', corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: '.hint', propriedade: 'border-color', cor: '#5c5320', corporativo: AMBAR_BORDA, retro: R_BORDA },
  { arquivo: ST, seletor: '.piece.placed', propriedade: 'background-color', cor: '#2b2a1d', corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: 'th.suspect, td.suspect', propriedade: 'background-color', cor: '#3a2420', corporativo: VERMELHO_CLARO, retro: R_VERMELHO },
  { arquivo: ST, seletor: '.option.selected', propriedade: 'background-color', cor: '#2b2a1d', corporativo: AZUL_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: '.chip.on', propriedade: 'color', cor: '#14161f', corporativo: '#ffffff', retro: '#0b121a' },
  { arquivo: ST, seletor: '.concept mark', propriedade: 'background-color', cor: '#2b2a1d', corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: 'a:focus-visible, button:focus-visible, .button:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, [role="radio"]:focus-visible, [role="tab"]:focus-visible, [tabindex]:focus-visible', propriedade: 'outline-color', cor: '#fff', corporativo: '#0b5f8a', retro: '#6fd08c' },
];

/** Regras '.os[data-tema="<t>"] <seletor> { <propriedade>: <cor> }', uma por cor fixa e uma por linha. */
export function cssDasCoresFixas(t: Tema): string {
  return CORES_FIXAS.map((c) => {
    const seletores = c.seletor.split(',').map((s) => `.os[data-tema="${t}"] ${s.trim()}`).join(', ');
    const texto = c.texto?.[t] ? ` color: ${c.texto[t]};` : '';
    return `${seletores} { ${c.propriedade}: ${c[t]};${texto} }`;
  }).join('\n') + '\n';
}
