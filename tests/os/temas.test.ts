import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CORES_FIXAS, TEMAS, contraste, cssDasCoresFixas, variaveisDoTema, type Paleta, type Tema } from '../../src/os/temas';

const HEX = /^#[0-9a-f]{6}$/;
const TEMAS_TODOS: Tema[] = ['corporativo', 'retro'];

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

  it('pares de texto com contraste ≥ 4,5 nos dois temas', () => {
    const pares: [keyof Paleta, keyof Paleta][] = [
      ['text', 'panel'], ['text', 'panel2'], ['text', 'bg'], ['muted', 'panel'], ['link', 'panel'], ['textoDestaque', 'accent'],
      ['ok', 'panel'], ['bad', 'panel'], ['textoBarra', 'barra'], ['textoTitulo', 'titulo'], ['textoSelo', 'selo'],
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
    ].sort());
    expect(v['--panel']).toBe('#ffffff');
    expect(v['--os-texto-destaque']).toBe(TEMAS.corporativo.textoDestaque);
    expect(variaveisDoTema('retro')['--accent']).toBe('#ffb000');
  });

  it('CORES_FIXAS é exatamente o inventário das cores fixas de src/ui', () => {
    const doInventario = CORES_FIXAS.map(({ arquivo, seletor, propriedade, cor }) => ({ arquivo, seletor, propriedade, cor }));
    expect(doInventario).toEqual(inventario());
  });

  it('cada cor fixa tem substituta #rrggbb nos dois temas', () => {
    for (const c of CORES_FIXAS) {
      expect(c.corporativo, `${c.seletor} ${c.propriedade}`).toMatch(HEX);
      expect(c.retro, `${c.seletor} ${c.propriedade}`).toMatch(HEX);
    }
  });

  it('código escuro continua escuro com texto claro no Corporativo', () => {
    const code = CORES_FIXAS.find((c) => c.seletor === 'pre.code, ol.code');
    expect(code?.texto?.corporativo).toBeDefined();
    expect(contraste(code!.texto!.corporativo!, code!.corporativo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(code!.corporativo, '#000000')).toBeLessThan(2);
    // texto do botão principal sobre o destaque
    const prim = CORES_FIXAS.find((c) => c.seletor === 'button.primary, .button.primary' && c.propriedade === 'color');
    for (const t of TEMAS_TODOS) expect(contraste(prim![t], TEMAS[t].accent)).toBeGreaterThanOrEqual(4.5);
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
