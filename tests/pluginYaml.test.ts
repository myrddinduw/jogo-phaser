import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { moduloDeYaml } from '../src/content/pluginYaml';
import { allCases, allConceptCards, allMissoes, placementOf } from '../src/content/index';
import { parseCase, parseMissao, parsePlacement } from '../src/content/schema';
import { parseConcepts } from '../src/content/concepts';
import { allSelecaoCases, parseSelecaoCase } from '../src/selecao/cases';
import { cartoesTecnicos, modelosStar, perguntasComportamentais, parseTecnicas, parseModelosStar, parseComportamentais } from '../src/selecao/entrevista';

/** Avalia o módulo gerado (`export default …`) e devolve o valor exportado. */
const avaliar = (codigo: string): unknown => new Function(codigo.replace(/^export default /, 'return '))();

const RAIZ = join(__dirname, '..', 'content');
const arquivos = (pasta: string): [string, string][] =>
  readdirSync(join(RAIZ, pasta)).filter((f) => f.endsWith('.yaml')).sort()
    .map((f) => [`/content/${pasta}/${f}`, readFileSync(join(RAIZ, pasta, f), 'utf8')]);
const PASTAS = readdirSync(RAIZ).filter((p) => readdirSync(join(RAIZ, p)).some((f) => f.endsWith('.yaml')));

describe('conteúdo YAML lido no build (pluginYaml)', () => {
  it('o módulo gerado devolve exatamente o que o YAML diz, em todo arquivo de content/', () => {
    expect(PASTAS.length).toBeGreaterThan(5);
    for (const pasta of PASTAS) {
      for (const [file, texto] of arquivos(pasta)) {
        // toStrictEqual: nada de Date, undefined ou NaN que o JSON perderia.
        expect(avaliar(moduloDeYaml(texto, file)), file).toStrictEqual(parse(texto));
      }
    }
  });
  it('YAML inválido para o build com o nome do arquivo', () => {
    expect(() => moduloDeYaml('a: [1, 2', '/content/d1/x.yaml')).toThrow(/\/content\/d1\/x\.yaml: YAML inválido/);
  });
  it('valor que o JSON não guarda (NaN) para o build em vez de mudar no caminho', () => {
    expect(() => moduloDeYaml('a: .nan', '/content/d1/x.yaml')).toThrow(/x\.yaml/);
  });
  it('casos, missões, nivelamento e cartões carregados pelo build são os mesmos que o YAML lido em texto', () => {
    const casos = PASTAS.filter((p) => /^d\d+$/.test(p)).flatMap(arquivos).map(([f, t]) => parseCase(t, f))
      .sort((a, b) => a.distrito - b.distrito || a.ordem - b.ordem);
    expect(allCases()).toStrictEqual(casos);
    expect(allMissoes()).toStrictEqual(arquivos('missoes').map(([f, t]) => parseMissao(t, f)).sort((a, b) => a.ordem - b.ordem));
    for (const [f, t] of arquivos('nivelamento')) {
      const p = parsePlacement(t, f);
      expect(placementOf(p.distrito), f).toStrictEqual(p);
    }
    expect(allConceptCards()).toStrictEqual(arquivos('conceitos').flatMap(([f, t]) => parseConcepts(t, f)));
  });
  it('Sala de Cases e Sala de Entrevista também', () => {
    expect(allSelecaoCases()).toStrictEqual(arquivos('cases').map(([f, t]) => parseSelecaoCase(t, f)));
    const ent = Object.fromEntries(arquivos('entrevista').map(([f, t]) => [f.split('/').pop(), [f, t]]));
    const [ft, tt] = ent['tecnicas.yaml']!;
    expect(cartoesTecnicos()).toStrictEqual(parseTecnicas(tt, ft));
    const [fm, tm] = ent['modelos-star.yaml']!;
    expect(modelosStar()).toStrictEqual(parseModelosStar(tm, fm));
    const [fc, tc] = ent['comportamentais.yaml']!;
    expect(perguntasComportamentais()).toStrictEqual(parseComportamentais(tc, fc));
  });
});
