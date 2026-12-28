/**
 * Temas do AuroraOS. As variáveis de `variaveisDoTema` sobrescrevem as do styles.css (--bg … --line) dentro de `.os`
 * e acrescentam as do casco (--os-*). As telas reaproveitadas ainda têm algumas cores fixas no CSS do site: o
 * inventário CORES_FIXAS dá a substituta de cada uma em cada tema (`cssDasCoresFixas`), e um teste confere que o
 * inventário é exatamente o que está em src/ui (cor fixa nova no site falha o teste até ganhar a substituta).
 */
export type Tema = 'classico' | 'corporativo' | 'retro';

/** Tema de quem ainda não escolheu (perfil novo, ou perfil antigo que só tinha o Corporativo de fábrica). */
export const TEMA_PADRAO: Tema = 'classico';

/** As opções do Meu crachá, na ordem da tela. */
export const OPCOES_DE_TEMA: readonly { tema: Tema; rotulo: string; descricao: string }[] = [
  { tema: 'classico', rotulo: 'Clássico', descricao: 'janelas cinza em relevo e mesa azul-petróleo, como o computador do escritório' },
  { tema: 'corporativo', rotulo: 'Corporativo', descricao: 'janelas claras, barra azul-petróleo' },
  { tema: 'retro', rotulo: 'Retrô', descricao: 'terminal âmbar sobre fundo escuro' },
];

export interface Paleta {
  bg: string; panel: string; panel2: string; text: string; muted: string; accent: string; ok: string; bad: string; line: string;
  link: string; textoDestaque: string; mesa: string; barra: string; textoBarra: string; titulo: string; textoTitulo: string; selo: string; textoSelo: string;
  /** Texto direto sobre a mesa (nomes dos ícones, rodapé do login). */
  textoMesa: string;
  /** Fim do degradê da barra de título ativa (igual a `titulo` = cor sólida) e a barra da janela de trás. */
  tituloFim: string; tituloInativo: string; tituloInativoFim: string; textoTituloInativo: string;
  /** Relevo das bordas chanfradas: luz em cima e à esquerda, sombra embaixo e à direita (a sombra é o contorno de fora). */
  relevoClaro: string; relevoEscuro: string; relevoSombra: string;
  /** Tintas dos ícones de pixel: contorno, parte clara e as quatro cores de destaque. */
  pxContorno: string; pxClaro: string; pxAmarelo: string; pxAzul: string; pxVerde: string; pxVermelho: string;
}

export const TEMAS: Record<Tema, Paleta> = {
  /**
   * Computador de escritório de época: face cinza-quente em relevo, campos claros, barra de título azul-marinho em
   * degradê, mesa azul-petróleo. Paleta própria do jogo (nenhuma cor copiada de um sistema real).
   */
  classico: {
    bg: '#bdb9ae', panel: '#d9d5cb', panel2: '#ece9e1', text: '#121212', muted: '#47433b', accent: '#1b3a78', ok: '#185f2e', bad: '#9a1b12', line: '#7d796f',
    link: '#123f9a', textoDestaque: '#ffffff', mesa: '#21646a', barra: '#d9d5cb', textoBarra: '#121212', titulo: '#1b3a78', textoTitulo: '#ffffff',
    selo: '#fff1bf', textoSelo: '#583e00', textoMesa: '#ffffff',
    tituloFim: '#3f64a3', tituloInativo: '#5e5a53', tituloInativoFim: '#6c6860', textoTituloInativo: '#f1eee8',
    relevoClaro: '#fbfaf6', relevoEscuro: '#85817a', relevoSombra: '#262421',
    pxContorno: '#1c1a17', pxClaro: '#fbfaf6', pxAmarelo: '#e8b923', pxAzul: '#3a6fc4', pxVerde: '#3c9a52', pxVermelho: '#c8402e',
  },
  /** Janelas claras das fotos 03–13: painel branco, texto escuro, barra e títulos azul-petróleo. */
  corporativo: {
    bg: '#e6ecf2', panel: '#ffffff', panel2: '#f3f6f9', text: '#17212b', muted: '#4f5d6c', accent: '#0b5f8a', ok: '#1d7446', bad: '#b3261e', line: '#cfd8e1',
    link: '#0b5f8a', textoDestaque: '#ffffff', mesa: '#0c2433', barra: '#0a1923', textoBarra: '#e6edf3', titulo: '#0e4b6b', textoTitulo: '#ffffff',
    selo: '#fff4d6', textoSelo: '#6b4600', textoMesa: '#e6edf3',
    tituloFim: '#0e4b6b', tituloInativo: '#f3f6f9', tituloInativoFim: '#f3f6f9', textoTituloInativo: '#17212b',
    relevoClaro: '#ffffff', relevoEscuro: '#cfd8e1', relevoSombra: '#4f5d6c',
    pxContorno: '#0a1923', pxClaro: '#ffffff', pxAmarelo: '#ffd27a', pxAzul: '#9fd0ff', pxVerde: '#a8f0c6', pxVermelho: '#ffb3d0',
  },
  /** Terminal âmbar sobre azul-noite, com verde para o que deu certo. */
  retro: {
    bg: '#05090d', panel: '#0b121a', panel2: '#101a25', text: '#ffd58a', muted: '#c9a76a', accent: '#ffb000', ok: '#6fd08c', bad: '#ff7a6b', line: '#3a3020',
    link: '#ffb000', textoDestaque: '#0b121a', mesa: '#05090d', barra: '#000000', textoBarra: '#ffcc66', titulo: '#ffb000', textoTitulo: '#0b121a',
    selo: '#2a1d00', textoSelo: '#ffb000', textoMesa: '#ffcc66',
    tituloFim: '#ffb000', tituloInativo: '#101a25', tituloInativoFim: '#101a25', textoTituloInativo: '#ffd58a',
    relevoClaro: '#ffb000', relevoEscuro: '#3a3020', relevoSombra: '#000000',
    pxContorno: '#000000', pxClaro: '#ffd58a', pxAmarelo: '#ffb000', pxAzul: '#c9a76a', pxVerde: '#6fd08c', pxVermelho: '#ff7a6b',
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
    '--os-texto-mesa': p.textoMesa, '--os-titulo-fim': p.tituloFim, '--os-titulo-inativo': p.tituloInativo, '--os-titulo-inativo-fim': p.tituloInativoFim,
    '--os-texto-titulo-inativo': p.textoTituloInativo, '--os-relevo-claro': p.relevoClaro, '--os-relevo-escuro': p.relevoEscuro, '--os-relevo-sombra': p.relevoSombra,
    '--os-px-contorno': p.pxContorno, '--os-px-claro': p.pxClaro, '--os-px-amarelo': p.pxAmarelo, '--os-px-azul': p.pxAzul, '--os-px-verde': p.pxVerde,
    '--os-px-vermelho': p.pxVermelho,
  };
}

/**
 * Uma cor fixa do CSS do site e a substituta em cada tema. `propriedade` é a longa da cor (`border` vira
 * `border-color`, `background` vira `background-color`), para a regra do tema não zerar largura nem estilo.
 * `texto`: cor do texto na mesma regra, quando o fundo trocado pede (código escuro continua escuro com texto claro).
 */
export interface CorFixa {
  arquivo: string; seletor: string; propriedade: string; cor: string; classico: string; corporativo: string; retro: string;
  texto?: Partial<Record<Tema, string>>;
}

const ST = 'src/ui/styles.css';
const TESTES = 'src/ui/selecao/testes/testes.css';
const ENTREVISTA = 'src/ui/selecao/entrevista/entrevista.css';
// Fundos do Corporativo: âmbar claro para destaque/dica, azul claro para seleção, vermelho claro para suspeita/aviso.
const AMBAR_CLARO = '#fff4d6', AMBAR_BORDA = '#d9a21f', AZUL_CLARO = '#e3f0f7', VERMELHO_CLARO = '#fbe7e5', CODIGO = '#10222e', TEXTO_CODIGO = '#e6edf3';
// Fundos do Clássico: papel amarelado para destaque/dica, azul de seleção, rosado para suspeita/aviso.
const C_AMBAR = '#f6ecc4', C_BORDA = '#a07a1a', C_AZUL = '#c9d6ea', C_VERMELHO = '#f2d3cf', C_CODIGO = '#101814', C_TEXTO_CODIGO = '#e8efe9';
// Fundos do Retrô.
const R_AMBAR = '#2a1d00', R_BORDA = '#6b5426', R_VERMELHO = '#2a0f0c';

/** Inventário das cores fixas de src/ui/**\/*.css, na ordem dos arquivos (ordem alfabética) e das linhas. */
export const CORES_FIXAS: readonly CorFixa[] = [
  { arquivo: ENTREVISTA, seletor: '.ent-falta', propriedade: 'border-color', cor: '#5c5320', classico: C_BORDA, corporativo: AMBAR_BORDA, retro: R_BORDA },
  { arquivo: TESTES, seletor: '.apt-figura', propriedade: 'background-color', cor: '#0f1118', classico: CODIGO, corporativo: CODIGO, retro: '#000000' },
  { arquivo: TESTES, seletor: '.sim-num.respondida', propriedade: 'background-color', cor: '#3b4262', classico: C_AZUL, corporativo: AZUL_CLARO, retro: '#17222f' },
  { arquivo: TESTES, seletor: '.sim-num.respondida', propriedade: 'border-color', cor: '#7d84a0', classico: '#1b3a78', corporativo: '#0b5f8a', retro: '#c9a76a' },
  { arquivo: TESTES, seletor: '.sim-num.pulada', propriedade: 'background-color', cor: '#3d3520', classico: C_AMBAR, corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: TESTES, seletor: '.sim-aviso', propriedade: 'background-color', cor: '#3a2420', classico: C_VERMELHO, corporativo: VERMELHO_CLARO, retro: R_VERMELHO },
  { arquivo: ST, seletor: 'pre.code, ol.code', propriedade: 'background-color', cor: '#0f1118', classico: C_CODIGO, corporativo: CODIGO, retro: '#000000', texto: { classico: C_TEXTO_CODIGO, corporativo: TEXTO_CODIGO } },
  { arquivo: ST, seletor: 'button.primary, .button.primary', propriedade: 'color', cor: '#14161f', classico: '#ffffff', corporativo: '#ffffff', retro: '#0b121a' },
  { arquivo: ST, seletor: '.hint', propriedade: 'background-color', cor: '#2b2a1d', classico: C_AMBAR, corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: '.hint', propriedade: 'border-color', cor: '#5c5320', classico: C_BORDA, corporativo: AMBAR_BORDA, retro: R_BORDA },
  { arquivo: ST, seletor: '.piece.placed', propriedade: 'background-color', cor: '#2b2a1d', classico: C_AMBAR, corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: 'th.suspect, td.suspect', propriedade: 'background-color', cor: '#3a2420', classico: C_VERMELHO, corporativo: VERMELHO_CLARO, retro: R_VERMELHO },
  { arquivo: ST, seletor: '.option.selected', propriedade: 'background-color', cor: '#2b2a1d', classico: C_AZUL, corporativo: AZUL_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: '.chip.on', propriedade: 'color', cor: '#14161f', classico: '#ffffff', corporativo: '#ffffff', retro: '#0b121a' },
  { arquivo: ST, seletor: '.concept mark', propriedade: 'background-color', cor: '#2b2a1d', classico: C_AMBAR, corporativo: AMBAR_CLARO, retro: R_AMBAR },
  { arquivo: ST, seletor: 'a:focus-visible, button:focus-visible, .button:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, [role="radio"]:focus-visible, [role="tab"]:focus-visible, [tabindex]:focus-visible', propriedade: 'outline-color', cor: '#fff', classico: '#121212', corporativo: '#0b5f8a', retro: '#6fd08c' },
];

/** Regras '.os[data-tema="<t>"] <seletor> { <propriedade>: <cor> }', uma por cor fixa e uma por linha. */
export function cssDasCoresFixas(t: Tema): string {
  return CORES_FIXAS.map((c) => {
    const seletores = c.seletor.split(',').map((s) => `.os[data-tema="${t}"] ${s.trim()}`).join(', ');
    const texto = c.texto?.[t] ? ` color: ${c.texto[t]};` : '';
    return `${seletores} { ${c.propriedade}: ${c[t]};${texto} }`;
  }).join('\n') + '\n';
}
