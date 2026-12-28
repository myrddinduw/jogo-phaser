import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import {
  apagarCelula, duplicarCelula, editarCelula, moverCelula, novaCelula, novoCaderno, type Caderno, type CelulaCodigo,
} from '../src/caderno/modelo';
import { cadernoParaJson, cadernoParaMarkdown, importarCaderno, lerCaderno, nomeDoArquivo } from '../src/caderno/serializacao';
import { lerMarkdown } from '../src/caderno/markdown';
import { escolherGrafico, descricaoDoGrafico, MAX_PONTOS } from '../src/caderno/grafico';
import { CHAVE_CADERNOS, guardarCadernos, lerCadernos } from '../src/caderno/guardados';
import { CADERNOS_GUIADOS, cadernoDoGuiado, validarGuiado } from '../src/caderno/guiados';
import { Markdown } from '../src/ui/caderno/Markdown';

const AGORA = '2026-12-28T10:00:00.000Z';
const base = (): Caderno => {
  let c = novoCaderno('cad-1', 'Meu caderno', AGORA);
  c = novaCelula(c, 'texto');
  c = editarCelula(c, c.celulas[1].id, { texto: '# Título' });
  return c;
};

describe('modelo do caderno', () => {
  it('novo caderno começa com uma célula SQL vazia, com o campo linguagem', () => {
    const c = novoCaderno('cad-1', 'Meu caderno', AGORA);
    expect(c).toMatchObject({ id: 'cad-1', titulo: 'Meu caderno', criadoEm: AGORA });
    expect(c.celulas).toEqual([{ id: 'c1', tipo: 'codigo', linguagem: 'sql', codigo: '', grafico: false }]);
  });

  it('nova célula entra no fim ou depois de uma posição, com id novo', () => {
    const c = base();
    expect(c.celulas.map((x) => [x.id, x.tipo])).toEqual([['c1', 'codigo'], ['c2', 'texto']]);
    const d = novaCelula(c, 'codigo', 0);
    expect(d.celulas.map((x) => x.id)).toEqual(['c1', 'c3', 'c2']);
    expect(c.celulas).toHaveLength(2); // não muda o original
  });

  it('mover sobe e desce; nas pontas não muda nada', () => {
    const c = base();
    expect(moverCelula(c, 'c2', -1).celulas.map((x) => x.id)).toEqual(['c2', 'c1']);
    expect(moverCelula(c, 'c1', 1).celulas.map((x) => x.id)).toEqual(['c2', 'c1']);
    expect(moverCelula(c, 'c1', -1)).toBe(c);
    expect(moverCelula(c, 'c2', 1)).toBe(c);
    expect(moverCelula(c, 'nao-existe', 1)).toBe(c);
  });

  it('apagar tira a célula; duplicar põe a cópia logo depois, com id novo', () => {
    const c = base();
    expect(apagarCelula(c, 'c1').celulas.map((x) => x.id)).toEqual(['c2']);
    const d = duplicarCelula(editarCelula(c, 'c1', { codigo: 'SELECT 1' }), 'c1');
    expect(d.celulas.map((x) => x.id)).toEqual(['c1', 'c3', 'c2']);
    expect((d.celulas[1] as CelulaCodigo).codigo).toBe('SELECT 1');
    expect(duplicarCelula(c, 'x')).toBe(c);
  });

  it('editar muda só o campo do tipo certo', () => {
    const c = base();
    const d = editarCelula(c, 'c1', { codigo: 'SELECT 2', grafico: true });
    expect(d.celulas[0]).toMatchObject({ codigo: 'SELECT 2', grafico: true });
    expect(editarCelula(c, 'c2', { codigo: 'SELECT 3' }).celulas[1]).toEqual(c.celulas[1]);
  });
});

describe('serialização e importação', () => {
  it('JSON de ida e volta dá o mesmo caderno', () => {
    const c = editarCelula(base(), 'c1', { codigo: 'SELECT 1 AS um', grafico: true });
    const r = importarCaderno(cadernoParaJson(c));
    expect(r).toEqual({ ok: true, caderno: c, descartadas: 0 });
  });

  it('descarta células malformadas e conta quantas', () => {
    const dados = {
      formato: 'detetive-caderno', versao: 1,
      caderno: {
        id: 'cad-9', titulo: 'Importado', criadoEm: AGORA,
        celulas: [
          { id: 'a', tipo: 'texto', texto: 'oi' },
          { id: 'b', tipo: 'codigo', linguagem: 'sql', codigo: 'SELECT 1' },
          { id: 'c', tipo: 'codigo', linguagem: 'python', codigo: 'print(1)' },
          { id: 'd', tipo: 'codigo', linguagem: 'sql', codigo: 42 },
          { id: 'e', tipo: 'html', texto: '<b>x</b>' },
          null, 'texto solto',
          { id: 'a', tipo: 'texto', texto: 'id repetido' },
          { id: '<script>', tipo: 'texto', texto: 'id estranho' },
        ],
      },
    };
    const r = lerCaderno(dados);
    expect(r?.descartadas).toBe(5);
    expect(r?.caderno.celulas.map((x) => x.tipo)).toEqual(['texto', 'codigo', 'texto', 'texto']);
    const ids = r!.caderno.celulas.map((x) => x.id);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(r?.caderno.celulas[1]).toEqual({ id: 'b', tipo: 'codigo', linguagem: 'sql', codigo: 'SELECT 1', grafico: false });
  });

  it('recusa o que não é caderno, com mensagem', () => {
    expect(importarCaderno('não é json')).toEqual({ ok: false, erro: 'O arquivo não é um JSON válido.' });
    for (const d of [null, [], { formato: 'outro', versao: 1, caderno: {} }, { formato: 'detetive-caderno', versao: 1, caderno: { titulo: 'x' } }]) {
      expect(importarCaderno(JSON.stringify(d))).toEqual({ ok: false, erro: 'O arquivo não é um caderno do Detetive de Dados.' });
    }
    expect(importarCaderno(JSON.stringify({ formato: 'detetive-caderno', versao: 2, caderno: { celulas: [] } })))
      .toEqual({ ok: false, erro: 'O caderno foi salvo por uma versão mais nova do jogo.' });
  });

  it('título e textos longos demais são cortados ou descartados; mais de 200 células, o resto fica de fora', () => {
    const celulas = Array.from({ length: 205 }, (_, i) => ({ id: `x${i}`, tipo: 'texto', texto: String(i) }));
    celulas.push({ id: 'grande', tipo: 'texto', texto: 'a'.repeat(20_001) });
    const r = lerCaderno({ formato: 'detetive-caderno', versao: 1, caderno: { id: 'k', titulo: 't'.repeat(300), criadoEm: AGORA, celulas } });
    expect(r?.caderno.celulas).toHaveLength(200);
    expect(r?.descartadas).toBe(6);
    expect(r?.caderno.titulo).toHaveLength(120);
    const semTitulo = lerCaderno({ formato: 'detetive-caderno', versao: 1, caderno: { celulas: [] } });
    expect(semTitulo?.caderno.titulo).toBe('Caderno sem título');
  });

  it('Markdown leva o texto, as consultas e os resultados em tabela; | e quebras de linha escapadas', () => {
    const c = editarCelula(base(), 'c1', { codigo: 'SELECT 1' });
    const c2 = novaCelula(c, 'codigo');
    const md = cadernoParaMarkdown(c2, {
      c1: { tipo: 'ok', result: { columns: ['nome', 'n'], types: ['VARCHAR', 'BIGINT'], rows: [['a|b', '1'], [null, '2'], ['x\ny', '3']] } },
      c3: { tipo: 'erro', mensagem: 'Erro na consulta: x' },
    });
    expect(md).toContain('# Meu caderno');
    expect(md).toContain('dados 100% sintéticos');
    expect(md).toContain('```sql\nSELECT 1\n```');
    expect(md).toContain('| nome | n |\n| --- | --- |\n| a\\|b | 1 |\n| NULL | 2 |\n| x y | 3 |');
    expect(md).toContain('3 linhas');
    expect(md).toContain('> Erro na consulta: x');
    expect(md.indexOf('```sql\nSELECT 1')).toBeLessThan(md.indexOf('# Título'));
  });

  it('Markdown corta o resultado em 50 linhas e marca célula não executada', () => {
    const rows = Array.from({ length: 70 }, (_, i) => [String(i)]);
    const md = cadernoParaMarkdown(novoCaderno('k', 'T', AGORA), { c1: { tipo: 'ok', result: { columns: ['i'], types: ['INTEGER'], rows } } });
    expect(md).toContain('Mostrando 50 de 70 linhas.');
    expect(md).not.toContain('| 50 |');
    expect(cadernoParaMarkdown(novoCaderno('k', 'T', AGORA), {})).toContain('_Célula não executada._');
  });

  it('nome do arquivo sem acento nem espaço', () => {
    expect(nomeDoArquivo({ ...novoCaderno('k', 'Fechamento do D3: revisão', AGORA) }, 'md')).toBe('caderno-fechamento-do-d3-revisao.md');
    expect(nomeDoArquivo(novoCaderno('k', '???', AGORA), 'json')).toBe('caderno.json');
  });
});

describe('markdown seguro', () => {
  it('lê títulos, parágrafos, listas, código e ênfase', () => {
    const b = lerMarkdown('# Um\n\nTexto **forte** e *leve* com `código`.\n\n- a\n- b\n\n1. x\n2. y\n\n```\nSELECT 1\n```\n\n> nota');
    expect(b.map((x) => x.t)).toEqual(['titulo', 'paragrafo', 'lista', 'lista', 'codigo', 'citacao']);
    expect(b[1]).toEqual({ t: 'paragrafo', linhas: [[
      { t: 'texto', v: 'Texto ' }, { t: 'negrito', filhos: [{ t: 'texto', v: 'forte' }] }, { t: 'texto', v: ' e ' },
      { t: 'italico', filhos: [{ t: 'texto', v: 'leve' }] }, { t: 'texto', v: ' com ' }, { t: 'codigo', v: 'código' }, { t: 'texto', v: '.' },
    ]] });
    expect(b[3]).toMatchObject({ t: 'lista', ordenada: true });
    expect(b[4]).toEqual({ t: 'codigo', v: 'SELECT 1' });
  });

  it('HTML cru vira texto: <script> não executa nem vira elemento', () => {
    const html = renderToStaticMarkup(createElement(Markdown, { texto: '<script>alert(1)</script>\n\n**<img src=x onerror=alert(1)>** [link](javascript:alert(1))' }));
    expect(html).not.toMatch(/<script|<img|href=/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('<strong>&lt;img src=x onerror=alert(1)&gt;</strong>');
  });

  it('asterisco sem par fica como texto', () => {
    expect(lerMarkdown('2 * 3 = 6')).toEqual([{ t: 'paragrafo', linhas: [[{ t: 'texto', v: '2 * 3 = 6' }]] }]);
  });
});

describe('escolha do gráfico', () => {
  const r = (columns: string[], types: string[], rows: (string | null)[][]) => ({ columns, types, rows });

  it('2 colunas com uma numérica e rótulo de texto: barras', () => {
    const g = escolherGrafico(r(['categoria', 'total'], ['VARCHAR', 'DECIMAL(38,2)'], [['viagem', '10.5'], ['posto', '3']]));
    expect(g).toEqual({ tipo: 'barras', rotuloX: 'categoria', rotuloY: 'total', pontos: [{ rotulo: 'viagem', valor: 10.5 }, { rotulo: 'posto', valor: 3 }] });
  });

  it('a coluna numérica pode vir primeiro', () => {
    expect(escolherGrafico(r(['n', 'uf'], ['BIGINT', 'VARCHAR'], [['4', 'SP']]))).toMatchObject({ tipo: 'barras', rotuloX: 'uf', rotuloY: 'n', pontos: [{ rotulo: 'SP', valor: 4 }] });
  });

  it('rótulo de data, de mês (AAAA-MM) ou numérico: linhas', () => {
    expect(escolherGrafico(r(['dia', 'v'], ['DATE', 'INTEGER'], [['2024-01-01', '1'], ['2024-01-02', '2']]))?.tipo).toBe('linhas');
    expect(escolherGrafico(r(['mes', 'v'], ['VARCHAR', 'DOUBLE'], [['2024-01', '1'], ['2024-02', '2']]))?.tipo).toBe('linhas');
    expect(escolherGrafico(r(['ano', 'v'], ['INTEGER', 'HUGEINT'], [['2023', '1'], ['2024', '2']]))?.tipo).toBe('linhas');
    expect(escolherGrafico(r(['mes', 'v'], ['VARCHAR', 'DOUBLE'], [['2024-01', '1']]))?.tipo).toBe('barras');
  });

  it('sem gráfico: 1 ou 3 colunas, nenhuma numérica, vazio, só NULL ou linhas demais', () => {
    expect(escolherGrafico(r(['a'], ['INTEGER'], [['1']]))).toBeNull();
    expect(escolherGrafico(r(['a', 'b', 'c'], ['VARCHAR', 'INTEGER', 'INTEGER'], [['x', '1', '2']]))).toBeNull();
    expect(escolherGrafico(r(['a', 'b'], ['VARCHAR', 'VARCHAR'], [['x', 'y']]))).toBeNull();
    expect(escolherGrafico(r(['a', 'b'], ['VARCHAR', 'INTEGER'], []))).toBeNull();
    expect(escolherGrafico(r(['a', 'b'], ['VARCHAR', 'INTEGER'], [['x', null]]))).toBeNull();
    const muitas = Array.from({ length: MAX_PONTOS + 1 }, (_, i) => [`x${i}`, String(i)]);
    expect(escolherGrafico(r(['a', 'b'], ['VARCHAR', 'INTEGER'], muitas))).toBeNull();
  });

  it('linha com valor NULL fica fora; rótulo NULL vira "NULL"', () => {
    expect(escolherGrafico(r(['a', 'b'], ['VARCHAR', 'INTEGER'], [['x', null], [null, '2']]))?.pontos).toEqual([{ rotulo: 'NULL', valor: 2 }]);
  });

  it('a descrição acessível traz cada ponto com vírgula decimal', () => {
    const g = escolherGrafico(r(['categoria', 'total'], ['VARCHAR', 'DECIMAL(38,2)'], [['viagem', '1234.5'], ['posto', '3']]))!;
    expect(descricaoDoGrafico(g)).toBe('Gráfico de barras de total por categoria. viagem: 1.234,5; posto: 3.');
  });
});

describe('cadernos guardados no aparelho', () => {
  const kv = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

  it('guarda e lê na chave própria, fora do progresso', () => {
    const s = kv();
    const c = base();
    expect(guardarCadernos(s, { cadernos: [c], aberto: 'cad-1' })).toBe(true);
    expect([...s.m.keys()]).toEqual([CHAVE_CADERNOS]);
    expect(CHAVE_CADERNOS).toBe('detetive.cadernos.v1');
    expect(lerCadernos(s)).toEqual({ cadernos: [c], aberto: 'cad-1' });
  });

  it('descarta o caderno malformado e o aberto que não existe; lixo vira vazio', () => {
    const s = kv();
    s.setItem(CHAVE_CADERNOS, JSON.stringify({ cadernos: [cadernoParaJsonObj(base()), { titulo: 1 }, 'x'], aberto: 'sumiu' }));
    const e = lerCadernos(s);
    expect(e.cadernos.map((c) => c.id)).toEqual(['cad-1']);
    expect(e.aberto).toBeNull();
    s.setItem(CHAVE_CADERNOS, '{quebrado');
    expect(lerCadernos(s)).toEqual({ cadernos: [], aberto: null });
  });

  it('dois cadernos com o mesmo id: fica o primeiro', () => {
    const s = kv();
    s.setItem(CHAVE_CADERNOS, JSON.stringify({ cadernos: [cadernoParaJsonObj(base()), cadernoParaJsonObj({ ...base(), titulo: 'Outro' })], aberto: 'cad-1' }));
    expect(lerCadernos(s).cadernos.map((c) => c.titulo)).toEqual(['Meu caderno']);
  });

  it('sem espaço no aparelho, guardar devolve false', () => {
    expect(guardarCadernos({ getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } }, { cadernos: [], aberto: null })).toBe(false);
  });
});

/** O que vai dentro do arquivo .json, como objeto. */
const cadernoParaJsonObj = (c: Caderno) => JSON.parse(cadernoParaJson(c)).caderno;

describe('cadernos guiados', () => {
  it('o "Fechamento do D3" tem 5 células SQL sobre cartoes_transacoes, cada uma depois de um texto', () => {
    const g = CADERNOS_GUIADOS.find((x) => x.id === 'fechamento-d3')!;
    expect(g.titulo).toBe('Fechamento do D3');
    const sql = g.celulas.filter((c) => c.tipo === 'codigo') as CelulaCodigo[];
    expect(sql).toHaveLength(5);
    for (const c of sql) {
      expect(c.codigo).toMatch(/cartoes_transacoes/);
      expect(c.codigo).toMatch(/\bJOIN\b/);
      const i = g.celulas.indexOf(c);
      expect(g.celulas[i - 1].tipo).toBe('texto');
    }
  });

  it('abrir o guiado cria uma cópia com id próprio e a marca do guiado', () => {
    const g = CADERNOS_GUIADOS[0];
    const c = cadernoDoGuiado(g, 'cad-x', AGORA);
    expect(c).toMatchObject({ id: 'cad-x', titulo: g.titulo, guiado: g.id, criadoEm: AGORA });
    expect(c.celulas).toEqual(g.celulas);
  });

  it('formato do guiado: recusa célula malformada (não descarta em silêncio) e aceita a missão de origem', () => {
    const ok = { id: 'final-fase-3', titulo: 'T', resumo: 'R', missao: 'm-05', celulas: [{ tipo: 'texto', texto: 'oi' }, { tipo: 'codigo', linguagem: 'sql', codigo: 'SELECT 1' }] };
    expect(validarGuiado(ok, 'x.yaml')).toMatchObject({ id: 'final-fase-3', missao: 'm-05' });
    expect(validarGuiado(ok, 'x.yaml').celulas.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(() => validarGuiado({ ...ok, celulas: [{ tipo: 'codigo', linguagem: 'python', codigo: 'x' }] }, 'x.yaml')).toThrow(/x\.yaml: célula 1/);
    expect(() => validarGuiado({ ...ok, missao: 'd3-01' }, 'x.yaml')).toThrow(/missao/);
    expect(() => validarGuiado({ ...ok, id: 'Com Espaço' }, 'x.yaml')).toThrow(/id/);
  });
});

describe('Caderno: rota, janela e mesa', () => {
  it('#/caderno vai e volta, com título', async () => {
    const { parseRoute, routeToHash } = await import('../src/app/router');
    const { tituloDaTela } = await import('../src/app/tituloTela');
    expect(parseRoute('#/caderno')).toEqual({ name: 'caderno' });
    expect(routeToHash({ name: 'caderno' })).toBe('#/caderno');
    expect(tituloDaTela({ name: 'caderno' })).toBe('Caderno');
  });
  it('no AuroraOS o link abre a janela do Caderno, na mesa desde o começo', async () => {
    const { pedidoDaRota } = await import('../src/os/ponteDeRotas');
    const { APPS, appsDaMesa } = await import('../src/os/apps');
    expect(pedidoDaRota({ name: 'caderno' })).toEqual({ janela: 'caderno', params: {} });
    expect(APPS.caderno).toMatchObject({ titulo: 'Caderno', naMesa: true, encaixe: 'max' });
    expect(appsDaMesa(false)).toContain('caderno');
  });
});
