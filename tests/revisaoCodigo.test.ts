// Revisão de código de colega (content/revisao, ids r-NN, tipo "revisar"): formato e mensagens de erro, regras de
// correção (marcar linhas e escolher o comentário), texto, progresso, rota, ponte do AuroraOS e Correio.
// O SQL de cada caso (sementes 1 e 2, trocas de linha e números do texto) fica em tests/revisaoCodigo-sql.test.ts.
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allCases, allExpressa, allMissoes, allRevisaoCodigo, caseById, conceptCard, revisaoCodigoById } from '../src/content/index';
import { aplicarTrocas, ehIdDeRevisaoCodigo, parseRevisaoCodigo } from '../src/content/revisaoCodigo';
import { isMobileFriendly, parseCase, type Case } from '../src/content/schema';
import { emptyProgress, isDistrictUnlocked, masteredConcepts, migrarRevisoes, recordResult, stars } from '../src/progress/model';
import { parseRoute, routeToHash } from '../src/app/router';
import { tituloDaTela } from '../src/app/tituloTela';
import { acaoDaPonte, pedidoDaRota } from '../src/os/ponteDeRotas';
import { emailsDaRevisaoCodigo } from '../src/os/correio/revisaoDeCodigo';
import { errosToleradosDoDesafio } from '../src/ui/logic';
import { conferirComentario, conferirMarcacao, textoDaMarcacao } from '../src/ui/revisaoCodigo/correcao';
import { cabecalhoDaRevisaoCodigo, resumoDaRevisaoCodigo } from '../src/ui/revisaoCodigo/telaDaRevisaoCodigo';
import { listaDoCaso } from '../src/ui/expressa/telaDaExpressa';
import { sementesParaPreaquecer } from '../src/engine/preaquecerBanco';

const PASTA = resolve(dirname(fileURLToPath(import.meta.url)), '../content/revisao');
const casos = allRevisaoCodigo();
const agora = new Date('2027-01-10T12:00:00Z');

/** Todo texto que aparece na tela, inclusive os comentários e os "por que". */
const textos = (c: Case): string[] => [
  c.titulo, c.historia, c.pergunta, c.explicacao, c.reflexao ?? '', ...c.pistas, ...c.dicas, c.revisao!.colega,
  ...c.revisao!.linhas.flatMap((l) => [...l.opcoes, ...Object.values(l.porQue)]),
];

const BASE = `id: r-09
distrito: 0
ordem: 9
titulo: T
tipo: revisar
conceitos: [group-by]
area: cadastro
colega: colega do Cadastro
historia: H
pergunta: P
dicas: [a, b, c]
explicacao: E
consulta_colega: |
  SELECT c.uf, COUNT(*) AS n
  FROM clientes c
  GROUP BY c.uf, c.segmento
consulta_corrigida: |
  SELECT c.uf, COUNT(*) AS n
  FROM clientes c
  GROUP BY c.uf
linhas_com_problema:
  - linha: 3
    troca: GROUP BY c.uf
    opcoes: [certo, errado um, errado dois]
    resposta: 0
    por_que:
      1: porque um
      2: porque dois
`;
const ler = (yaml: string) => parseRevisaoCodigo(yaml, 'r.yaml');

describe('revisão de código: formato (src/content/schema.ts)', () => {
  it('lê o caso: colega, as duas consultas e as linhas com problema', () => {
    const c = ler(BASE);
    expect(c.tipo).toBe('revisar');
    expect(c.pedirConfianca).toBe(false);
    expect(c.revisao).toEqual({
      colega: 'colega do Cadastro',
      consultaColega: 'SELECT c.uf, COUNT(*) AS n\nFROM clientes c\nGROUP BY c.uf, c.segmento',
      consultaCorrigida: 'SELECT c.uf, COUNT(*) AS n\nFROM clientes c\nGROUP BY c.uf',
      linhas: [{ linha: 3, troca: 'GROUP BY c.uf', opcoes: ['certo', 'errado um', 'errado dois'], resposta: 0, porQue: { 1: 'porque um', 2: 'porque dois' } }],
    });
    expect(isMobileFriendly(c)).toBe(true);
  });

  it.each([
    ['sem colega', BASE.replace('colega: colega do Cadastro\n', ''), /exige "colega"/],
    ['colega com nome de pessoa', BASE.replace('colega: colega do Cadastro', 'colega: Ana do Cadastro'), /"colega" deve ser "colega do\/da\/de <área>"/],
    ['sem consulta do colega', BASE.replace(/consulta_colega: \|\n(  .*\n)+/, ''), /exige "consulta_colega"/],
    ['sem consulta corrigida', BASE.replace(/consulta_corrigida: \|\n(  .*\n)+/, ''), /exige "consulta_corrigida"/],
    ['corrigida igual à do colega', BASE.replace('  GROUP BY c.uf\nlinhas', '  GROUP BY c.uf, c.segmento\nlinhas'), /"consulta_corrigida" igual/],
    ['linha em branco na consulta', BASE.replace('  FROM clientes c\n  GROUP BY c.uf, c.segmento', '  FROM clientes c\n\n  GROUP BY c.uf, c.segmento'), /linha em branco/],
    ['sem linhas com problema', BASE.replace(/linhas_com_problema:[\s\S]*$/, 'linhas_com_problema: []\n'), /1 a 3 linhas/],
    ['linha fora da consulta', BASE.replace('linha: 3', 'linha: 4'), /linha 1: "linha" deve apontar para uma linha da consulta_colega \(1 a 3\)/],
    ['sem troca', BASE.replace('    troca: GROUP BY c.uf\n', ''), /linha 1: campo obrigatório "troca"/],
    ['troca igual à linha', BASE.replace('troca: GROUP BY c.uf', 'troca: GROUP BY c.uf, c.segmento'), /"troca" igual à linha/],
    ['duas opções só', BASE.replace('[certo, errado um, errado dois]', '[certo, errado um]').replace('      2: porque dois\n', ''), /3 ou 4 comentários/],
    ['opção repetida', BASE.replace('[certo, errado um, errado dois]', '[certo, errado um, errado um]'), /opções repetidas/],
    ['falta por_que de uma opção errada', BASE.replace('      2: porque dois\n', ''), /linha 1: falta "por_que" da opção 2/],
    ['por_que na certa', BASE.replace('      1: porque um\n', '      0: x\n      1: porque um\n'), /só para opções erradas/],
  ])('recusa: %s', (_nome, yaml, erro) => {
    expect(() => ler(yaml)).toThrow(erro);
  });

  it('campo de revisar em outro tipo é recusado', () => {
    const logica = BASE.replace('tipo: revisar', 'tipo: logica\nopcoes: [a, b]\nresposta: 0').replace(/colega: .*\n/, '');
    expect(() => parseCase(logica, 'd.yaml')).toThrow(/"consulta_colega" só vale no tipo revisar/);
  });

  it('linhas repetidas ou fora de ordem são recusadas; troca vazia apaga a linha', () => {
    const duas = BASE.replace(/linhas_com_problema:[\s\S]*$/, `linhas_com_problema:
  - { linha: 3, troca: GROUP BY c.uf, opcoes: [a, b, c], resposta: 0, por_que: { 1: x, 2: y } }
  - { linha: 1, troca: "SELECT c.uf, 1 AS n", opcoes: [a, b, c], resposta: 0, por_que: { 1: x, 2: y } }
`);
    expect(() => ler(duas)).toThrow(/em ordem/);
    expect(() => ler(duas.replace('linha: 1,', 'linha: 3,'))).toThrow(/em ordem|repetida/);
    expect(aplicarTrocas('a\nb\nc', [{ linha: 2, troca: '' }])).toBe('a\nc');
    expect(aplicarTrocas('a\nb\nc', [{ linha: 1, troca: 'x' }, { linha: 3, troca: 'z' }])).toBe('x\nb\nz');
  });

  it('parseRevisaoCodigo recusa id fora de r-NN, distrito diferente de 0, outro tipo e falta de área', () => {
    expect(ler(BASE).id).toBe('r-09');
    expect(() => ler(BASE.replace('r-09', 'x-09'))).toThrow(/r-NN/);
    expect(() => ler(BASE.replace('distrito: 0', 'distrito: 3'))).toThrow(/distrito: 0/);
    expect(() => ler(BASE.replace('area: cadastro\n', ''))).toThrow(/area/);
    expect(() => parseRevisaoCodigo('id: r-01\ndistrito: 0\nordem: 1\ntitulo: T\ntipo: logica\nconceitos: [a]\narea: cadastro\nhistoria: H\npergunta: P\ndicas: [a, b, c]\nexplicacao: E\nopcoes: [a, b]\nresposta: 0\n', 'r.yaml')).toThrow(/tipo: revisar/);
    // Nos distritos o tipo novo também é lido (parseCase), mas os testes de conteúdo não têm nenhum.
    expect(parseCase(BASE, 'r.yaml').tipo).toBe('revisar');
    expect(ehIdDeRevisaoCodigo('r-01')).toBe(true);
    expect(ehIdDeRevisaoCodigo('r-1')).toBe(false);
    expect(ehIdDeRevisaoCodigo('x-01')).toBe(false);
  });
});

describe('revisão de código: os 6 casos (content/revisao)', () => {
  it('são r-01 a r-06, um arquivo NN-titulo.yaml cada, em ordem', () => {
    const arquivos = readdirSync(PASTA).filter((f) => f.endsWith('.yaml')).sort();
    expect(casos.map((c) => c.id)).toEqual(['r-01', 'r-02', 'r-03', 'r-04', 'r-05', 'r-06']);
    expect(arquivos).toHaveLength(6);
    casos.forEach((c, k) => {
      expect(c.ordem, c.id).toBe(k + 1);
      expect(arquivos[k], c.id).toMatch(new RegExp(`^0${k + 1}-[a-z0-9-]+\\.yaml$`));
      expect(c.tipo, c.id).toBe('revisar');
      expect(c.dicas, c.id).toHaveLength(3);
      expect(c.reflexao, c.id).toBeTruthy();
      expect(c.explicacao.length, `${c.id}: a explicação ensina`).toBeGreaterThan(250);
      expect(c.revisao!.linhas.length, c.id).toBeGreaterThanOrEqual(1);
      expect(c.revisao!.linhas.length, c.id).toBeLessThanOrEqual(3);
      for (const k2 of c.conceitos) expect(conceptCard(k2), `${c.id}: cartão de ${k2}`).toBeDefined();
    });
  });

  it('fora de allCases(), das missões e da trilha expressa: não abre andar nem conta domínio', () => {
    const ids = new Set(casos.map((c) => c.id));
    for (const lista of [allCases(), allMissoes(), allExpressa()]) expect(lista.some((c) => ids.has(c.id))).toBe(false);
    expect(caseById('r-01')).toBeUndefined();
    expect(revisaoCodigoById('r-01')?.titulo).toBe(casos[0].titulo);
    let p = emptyProgress();
    for (const c of casos) p = recordResult(p, c.id, { correct: true, hintsUsed: 0, errosTolerados: 0 }, agora);
    expect(isDistrictUnlocked(2, p, allCases())).toBe(false);
    expect(masteredConcepts(p, allCases()).size).toBe(0);
  });

  it('os 7 erros do plano aparecem: JOIN que duplica, WHERE no LEFT JOIN, média das médias, COUNT(coluna), GROUP BY a mais, BETWEEN com data e hora, divisão inteira', () => {
    const linha = (id: string, n: number) => revisaoCodigoById(id)!.revisao!.consultaColega.split('\n')[n - 1];
    const marcadas = (id: string) => revisaoCodigoById(id)!.revisao!.linhas.map((l) => l.linha);
    expect(marcadas('r-01')).toEqual([3]);
    expect(linha('r-01', 3)).toMatch(/^JOIN contas/);
    expect(marcadas('r-02')).toEqual([7]);
    expect(linha('r-02', 7)).toMatch(/^WHERE ct\.tipo/);
    expect(marcadas('r-03')).toEqual([11]);
    expect(linha('r-03', 11)).toContain('AVG(p.saldo_medio)');
    expect(marcadas('r-04')).toEqual([2, 6]);
    expect(linha('r-04', 2)).toContain('COUNT(ct.estabelecimento_id)');
    expect(linha('r-04', 6)).toContain('ct.parcelas');
    expect(marcadas('r-05')).toEqual([3]);
    expect(linha('r-05', 3)).toContain('//');
    expect(marcadas('r-06')).toEqual([1, 3]);
    expect(linha('r-06', 3)).toContain('BETWEEN');
    expect(revisaoCodigoById('r-06')!.tabela?.nome).toBe('acessos_app_mini');
  });

  it('remetente é colega de uma área, sem nome de pessoa', () => {
    for (const c of casos) expect(c.revisao!.colega, c.id).toMatch(/^colega (do|da|de) [A-ZÁÉÍÓÚ]/);
  });

  it('nenhum texto cita norma, artigo ou prazo', () => {
    const norma = /\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n)/i;
    for (const c of casos) for (const t of textos(c)) expect(t.match(norma)?.[0] ?? '', c.id).toBe('');
  });

  it('texto sem flexão de gênero (nem para quem joga, nem para colega)', () => {
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad|chamad)[ao]s?\b|\w\(a\)|\bcandidat[ao]s?\b|\b(?:o|a|do|da|ao|à|pelo|pela|um|uma)\s+(?:analista|colega)\b/i;
    for (const c of casos) expect(textos(c).join('\n').match(flexao)?.[0] ?? '', c.id).toBe('');
  });
});

describe('revisão de código: correção', () => {
  it('marcar: linha com problema marcada vale; linha certa marcada é erro; diz quantas faltam', () => {
    expect(conferirMarcacao([2, 6], [2])).toEqual({ achadas: [2], enganos: [], faltam: 1 });
    expect(conferirMarcacao([2, 6], [1, 2, 6])).toEqual({ achadas: [2, 6], enganos: [1], faltam: 0 });
    expect(conferirMarcacao([3], [4, 5])).toEqual({ achadas: [], enganos: [4, 5], faltam: 1 });
    // Linha já achada numa entrega anterior não volta a contar.
    expect(conferirMarcacao([2, 6], [6], [2])).toEqual({ achadas: [6], enganos: [], faltam: 0 });
  });

  it('textos da marcação', () => {
    expect(textoDaMarcacao({ achadas: [2, 6], enganos: [], faltam: 0 })).toBe('As linhas 2 e 6 têm problema. Você achou todas as linhas com problema. Agora escolha o comentário de revisão de cada uma.');
    expect(textoDaMarcacao({ achadas: [2], enganos: [], faltam: 1 })).toBe('A linha 2 tem problema. Ainda falta 1 linha com problema.');
    expect(textoDaMarcacao({ achadas: [], enganos: [4, 5], faltam: 2 })).toBe('As linhas 4 e 5 estão certas: marcar linha certa conta como erro. Ainda faltam 2 linhas com problema.');
    expect(textoDaMarcacao({ achadas: [1, 3], enganos: [2], faltam: 0 })).toBe('As linhas 1 e 3 têm problema. A linha 2 está certa: marcar linha certa conta como erro. Você achou todas as linhas com problema. Agora escolha o comentário de revisão de cada uma.');
  });

  it('comentário: errar mostra o "por que"; na 2ª escolha errada da mesma linha a certa aparece (como nas outras escolhas)', () => {
    const l = { linha: 3, troca: 'x', opcoes: ['a', 'b', 'c'], resposta: 1, porQue: { 0: 'pa', 2: 'pc' } };
    expect(conferirComentario(l, 1, 0)).toEqual({ certo: true, revelar: false, porQue: null });
    expect(conferirComentario(l, 0, 0)).toEqual({ certo: false, revelar: false, porQue: 'pa' });
    expect(conferirComentario(l, 2, 1)).toEqual({ certo: false, revelar: true, porQue: 'pc' });
  });

  it('tolerância como nas escolhas: nenhum erro tolerado; cada erro tira estrela como nos outros tipos', () => {
    expect(errosToleradosDoDesafio(casos[0], false)).toBe(0);
    expect(errosToleradosDoDesafio(casos[0], true)).toBe(0);
    let p = recordResult(emptyProgress(), 'r-04', { correct: false, hintsUsed: 0, errosTolerados: 0 }, agora);
    p = recordResult(p, 'r-04', { correct: true, hintsUsed: 0, errosTolerados: 0 }, agora);
    expect(stars(p.records['r-04'])).toBe(2);
    expect(stars(recordResult(emptyProgress(), 'r-01', { correct: true, hintsUsed: 0, errosTolerados: 0 }, agora).records['r-01'])).toBe(3);
  });

  it('não pré-aquece o banco (a tela não roda SQL)', () => {
    expect(sementesParaPreaquecer('revisar', false, false, 1)).toEqual([]);
  });
});

describe('revisão de código: progresso', () => {
  it('grava registro e estrelas, mas não entra na revisão espaçada (nem pela migração)', () => {
    let p = recordResult(emptyProgress(), 'r-02', { correct: false, hintsUsed: 0, confianca: 2, errosTolerados: 0 }, agora);
    expect(p.reviews['r-02']).toBeUndefined();
    p = recordResult(p, 'r-02', { correct: true, hintsUsed: 1, errosTolerados: 0 }, agora);
    expect(p.records['r-02'].solved).toBe(true);
    expect(p.reviews['r-02']).toBeUndefined();
    expect(migrarRevisoes(p, agora)).toBe(p);
  });
});

describe('revisão de código: rota, telas e AuroraOS', () => {
  it('#/revisao-codigo não colide com #/revisao (revisão espaçada)', () => {
    expect(parseRoute('#/revisao-codigo')).toEqual({ name: 'revisao-codigo' });
    expect(routeToHash({ name: 'revisao-codigo' })).toBe('#/revisao-codigo');
    expect(parseRoute('#/revisao')).toEqual({ name: 'revisao' });
    expect(parseRoute('#/revisao/r-01')).toEqual({ name: 'revisao', item: 'r-01' });
    expect(parseRoute('#/revisao-codigo/r-01')).toEqual({ name: 'inicio' });
    expect(tituloDaTela({ name: 'revisao-codigo' })).toBe('Revisão de código');
    expect(parseRoute('#/caso/r-03')).toEqual({ name: 'caso', id: 'r-03' });
  });

  it('ponte: #/revisao-codigo e #/caso/r-NN abrem o Correio; #/revisao continua na Agenda', () => {
    expect(pedidoDaRota(parseRoute('#/revisao-codigo'))).toEqual({ janela: 'correio', params: { pasta: 'revisao-codigo' } });
    expect(pedidoDaRota(parseRoute('#/caso/r-02'))).toEqual({ janela: 'correio', params: { caso: 'r-02' } });
    expect(pedidoDaRota(parseRoute('#/revisao'))).toEqual({ janela: 'agenda', params: {} });
    expect(acaoDaPonte('#/revisao-codigo', false)).toEqual({ tipo: 'janela', janela: 'correio', params: { pasta: 'revisao-codigo' } });
  });

  it('resumo da tela: em ordem, com estrelas e colega; tudo joga no celular', () => {
    const p = recordResult(emptyProgress(), 'r-02', { correct: true, hintsUsed: 0, errosTolerados: 0 }, agora);
    const r = resumoDaRevisaoCodigo(p, casos);
    expect(r.itens.map((i) => i.id)).toEqual(casos.map((c) => c.id));
    expect(r.itens[1]).toMatchObject({ id: 'r-02', estrelas: 3, colega: 'colega de Produtos', linhas: 1 });
    expect(r.resolvidos).toBe(1);
    expect(r.total).toBe(6);
    expect(casos.every(isMobileFriendly)).toBe(true);
    expect(cabecalhoDaRevisaoCodigo(casos[2])).toBe('📝 Revisão de código · colega de Risco · Caso 3 de 6');
    expect(listaDoCaso(casos[2])).toBe(casos);
  });

  it('Correio: um e-mail por caso, de colega da área, com estado e estrelas', () => {
    const p = recordResult(emptyProgress(), 'r-01', { correct: true, hintsUsed: 1, errosTolerados: 0 }, agora);
    const emails = emailsDaRevisaoCodigo(p, casos);
    expect(emails.map((e) => e.caseId)).toEqual(casos.map((c) => c.id));
    expect(emails[0]).toMatchObject({ caseId: 'r-01', remetente: 'Colega do Cadastro', estado: 'resolvido', estrelas: 2, assunto: 'Revisão: Renda somada por segmento' });
    expect(emails[1]).toMatchObject({ estado: 'novo', estrelas: 0 });
  });
});
