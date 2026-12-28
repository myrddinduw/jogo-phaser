import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CORES_FIXAS, OPCOES_DE_TEMA, TEMAS, TEMA_PADRAO, contraste, cssDasCoresFixas, variaveisDoTema, type Paleta, type Tema } from '../../src/os/temas';

const HEX = /^#[0-9a-f]{6}$/;
const TEMAS_TODOS: Tema[] = ['classico', 'corporativo', 'retro'];

function cssDe(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? cssDe(p) : p.endsWith('.css') ? [p] : [];
  });
}

/** Propriedade abreviada vira a longa da cor: a regra do tema só troca a cor, sem zerar largura nem estilo. */
function longa(prop: string): string {
  if (prop === 'background') return 'background-color';
  if (/^(border(-(top|right|bottom|left))?|outline)$/.test(prop)) return `${prop}-color`;
  return prop;
}

/** (arquivo, seletor, propriedade, cor) de toda declaração com cor fixa (#rgb/#rrggbb), fora das variáveis --x. */
function inventario(): { arquivo: string; seletor: string; propriedade: string; cor: string }[] {
  const achados: { arquivo: string; seletor: string; propriedade: string; cor: string }[] = [];
  for (const arquivo of cssDe('src/ui').sort()) {
    const css = readFileSync(arquivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const seletor = m[1].trim().replace(/\s+/g, ' ');
      for (const decl of m[2].split(';')) {
        const i = decl.indexOf(':');
        if (i < 0) continue;
        const prop = decl.slice(0, i).trim();
        if (prop.startsWith('--')) continue;
        for (const c of decl.slice(i + 1).matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
          achados.push({ arquivo: arquivo.replace(/\\/g, '/'), seletor, propriedade: longa(prop), cor: c[0].toLowerCase() });
        }
      }
    }
  }
  return achados;
}

describe('temas do AuroraOS', () => {
  it('contraste: preto no branco 21, cor igual 1', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contraste('#0b5f8a', '#0b5f8a')).toBeCloseTo(1, 5);
    expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('todas as cores das paletas são #rrggbb', () => {
    for (const t of TEMAS_TODOS) for (const [k, v] of Object.entries(TEMAS[t])) expect(v, `${t}.${k}`).toMatch(HEX);
  });

  it('pares de texto com contraste ≥ 4,5 nos três temas', () => {
    const pares: [keyof Paleta, keyof Paleta][] = [
      ['text', 'panel'], ['text', 'panel2'], ['text', 'bg'], ['muted', 'panel'], ['muted', 'panel2'], ['link', 'panel'], ['link', 'panel2'],
      ['textoDestaque', 'accent'], ['ok', 'panel'], ['bad', 'panel'], ['textoBarra', 'barra'], ['textoTitulo', 'titulo'],
      ['textoTitulo', 'tituloFim'], ['textoTituloInativo', 'tituloInativo'], ['textoTituloInativo', 'tituloInativoFim'], ['textoSelo', 'selo'],
      ['textoMesa', 'mesa'],
    ];
    const baixos: string[] = [];
    for (const t of TEMAS_TODOS) for (const [a, b] of pares) {
      const c = contraste(TEMAS[t][a], TEMAS[t][b]);
      if (c < 4.5) baixos.push(`${t}: ${a}/${b} = ${c.toFixed(2)}`);
    }
    expect(baixos).toEqual([]);
  });

  it('o Corporativo usa as cores escolhidas nos protótipos', () => {
    expect(TEMAS.corporativo).toMatchObject({ accent: '#0b5f8a', link: '#0b5f8a', ok: '#1d7446', bad: '#b3261e', panel: '#ffffff' });
    expect(TEMAS.retro.accent).toBe('#ffb000');
  });

  it('variaveisDoTema sobrescreve as do styles.css e acrescenta as do AuroraOS', () => {
    const v = variaveisDoTema('corporativo');
    expect(Object.keys(v).sort()).toEqual([
      '--accent', '--bad', '--bg', '--line', '--muted', '--ok', '--os-barra', '--os-link', '--os-mesa', '--os-selo', '--os-texto-barra',
      '--os-texto-destaque', '--os-texto-selo', '--os-texto-titulo', '--os-titulo', '--panel', '--panel2', '--text',
      '--os-texto-mesa', '--os-titulo-fim', '--os-titulo-inativo', '--os-titulo-inativo-fim', '--os-texto-titulo-inativo',
      '--os-relevo-claro', '--os-relevo-escuro', '--os-relevo-sombra',
      '--os-px-contorno', '--os-px-claro', '--os-px-amarelo', '--os-px-azul', '--os-px-verde', '--os-px-vermelho',
    ].sort());
    expect(v['--panel']).toBe('#ffffff');
    expect(v['--os-texto-destaque']).toBe(TEMAS.corporativo.textoDestaque);
    expect(variaveisDoTema('retro')['--accent']).toBe('#ffb000');
  });

  it('CORES_FIXAS é exatamente o inventário das cores fixas de src/ui', () => {
    const doInventario = CORES_FIXAS.map(({ arquivo, seletor, propriedade, cor }) => ({ arquivo, seletor, propriedade, cor }));
    expect(doInventario).toEqual(inventario());
  });

  it('cada cor fixa tem substituta #rrggbb nos três temas', () => {
    for (const c of CORES_FIXAS) for (const t of TEMAS_TODOS) expect(c[t], `${t}: ${c.seletor} ${c.propriedade}`).toMatch(HEX);
  });

  it('o Clássico é o padrão e vem primeiro na escolha; Corporativo e Retrô continuam', () => {
    expect(TEMA_PADRAO).toBe('classico');
    expect(OPCOES_DE_TEMA.map((o) => o.tema)).toEqual(['classico', 'corporativo', 'retro']);
    expect(OPCOES_DE_TEMA.map((o) => o.rotulo)).toEqual(['Clássico', 'Corporativo', 'Retrô']);
    for (const o of OPCOES_DE_TEMA) expect(o.descricao.length).toBeGreaterThan(10);
  });

  it('Clássico: janela cinza em relevo (claro em cima e à esquerda, escuro embaixo e à direita) sobre mesa azul-petróleo', () => {
    const c = TEMAS.classico;
    const lum = (h: string) => contraste(h, '#000000');
    // Relevo: o claro é mais claro que a face da janela; o escuro e a sombra, mais escuros, nessa ordem.
    expect(lum(c.relevoClaro)).toBeGreaterThan(lum(c.panel));
    expect(lum(c.relevoEscuro)).toBeLessThan(lum(c.panel));
    expect(lum(c.relevoSombra)).toBeLessThan(lum(c.relevoEscuro));
    // Face da janela cinza (sem saturação forte), mesa verde-azulada e barra de tarefas da cor da face.
    const [r, g, b] = c.panel.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(24);
    const [mr, mg, mb] = c.mesa.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
    expect(mg).toBeGreaterThan(mr);
    expect(mb).toBeGreaterThan(mr);
    expect(c.barra).toBe(c.panel);
    // Barra de título ativa escura e a inativa cinza, as duas com texto legível (o par de contraste já confere).
    expect(lum(c.titulo)).toBeLessThan(lum(c.tituloInativo) + 1);
  });

  it('código escuro continua escuro com texto claro no Corporativo', () => {
    const code = CORES_FIXAS.find((c) => c.seletor === 'pre.code, ol.code');
    expect(code?.texto?.corporativo).toBeDefined();
    expect(contraste(code!.texto!.corporativo!, code!.corporativo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(code!.corporativo, '#000000')).toBeLessThan(2);
    // texto do botão principal sobre o destaque
    const prim = CORES_FIXAS.find((c) => c.seletor === 'button.primary, .button.primary' && c.propriedade === 'color');
    for (const t of TEMAS_TODOS) expect(contraste(prim![t], TEMAS[t].accent)).toBeGreaterThanOrEqual(4.5);
    // No Clássico o código também fica escuro, com texto claro.
    expect(code?.texto?.classico).toBeDefined();
    expect(contraste(code!.texto!.classico!, code!.classico)).toBeGreaterThanOrEqual(4.5);
  });

  it('cssDasCoresFixas gera uma regra por cor fixa, com o prefixo do tema', () => {
    for (const t of TEMAS_TODOS) {
      const linhas = cssDasCoresFixas(t).split('\n').filter(Boolean);
      expect(linhas).toHaveLength(CORES_FIXAS.length);
      linhas.forEach((l, i) => {
        const c = CORES_FIXAS[i];
        const seletores = l.slice(0, l.indexOf('{')).split(',').map((s) => s.trim());
        expect(seletores).toEqual(c.seletor.split(',').map((s) => `.os[data-tema="${t}"] ${s.trim()}`));
        expect(l).toContain(`${c.propriedade}: ${c[t]}`);
      });
    }
    expect(cssDasCoresFixas('corporativo')).toContain('.os[data-tema="corporativo"] pre.code, .os[data-tema="corporativo"] ol.code { background-color: ');
  });
});
