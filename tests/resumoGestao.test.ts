// E4. Resumo para a gestão: lógica pura do texto (frases, número com unidade, dicas — nunca nota) e o campo novo
// do progresso (`resumos`): gravar, mesclar (mais recente vence por item), validar, sincronizar e transferir.
import { describe, expect, it } from 'vitest';
import {
  contarFrases, dicasDoResumo, ITENS_CONFERENCIA, LIMITE_RESUMO, numerosDoTexto, temNumeroComUnidade,
} from '../src/ui/resumoGestao';
import { emptyProgress, type Progress } from '../src/progress/model';
import { marcarConferencia, mergeResumo, resumosEscritos, salvarResumo, type ResumoGestao } from '../src/progress/resumos';
import { fromRows, mergeProgress, toRows } from '../src/progress/sync';
import { resumoValido, sanearProgresso } from '../src/progress/validacao';
import { arquivoDeProgresso, lerProgresso } from '../src/progress/transferencia';
import { gravarComMescla, STORAGE_KEY } from '../src/progress/store';

const T1 = new Date('2026-12-28T10:00:00Z');
const T2 = new Date('2026-12-28T11:00:00Z');

describe('contarFrases', () => {
  it('conta frases terminadas por ponto, exclamação, interrogação ou reticências', () => {
    expect(contarFrases('')).toBe(0);
    expect(contarFrases('   ')).toBe(0);
    expect(contarFrases('Uma frase.')).toBe(1);
    expect(contarFrases('Uma. Duas! Três?')).toBe(3);
    expect(contarFrases('Uma… Duas')).toBe(2);
  });
  it('números com ponto de milhar e vírgula decimal não quebram a frase', () => {
    expect(contarFrases('Faltam R$ 5.227,16 a receber. Recomendo cobrar.')).toBe(2);
    expect(contarFrases('A média foi 9.965,6 e o dia teve 5.849')).toBe(1);
  });
  it('texto sem ponto final conta como uma frase', () => {
    expect(contarFrases('Achei 6 contas suspeitas')).toBe(1);
  });
});

describe('numerosDoTexto', () => {
  it('pega números no formato pt-BR, com milhar e decimal', () => {
    expect(numerosDoTexto('R$ 6.179,28 = R$ 0,15 + R$ 6.179,13, em 23 compras e 2 estornos.')).toEqual(['6.179,28', '0,15', '6.179,13', '23', '2']);
    expect(numerosDoTexto('sem números')).toEqual([]);
  });
});

describe('temNumeroComUnidade (dica, nunca nota)', () => {
  it('aceita moeda, porcentagem e número seguido de uma palavra que diz o quê', () => {
    expect(temNumeroComUnidade('Faltam R$ 5.227,16.')).toBe(true);
    expect(temNumeroComUnidade('A queda foi de 41%.')).toBe(true);
    expect(temNumeroComUnidade('São 17 cadastros para revisar.')).toBe(true);
    expect(temNumeroComUnidade('Achei 6 contas.')).toBe(true);
    expect(temNumeroComUnidade('Somam 12 mil reais.')).toBe(true);
  });
  it('número solto ou seguido de conectivo não conta', () => {
    expect(temNumeroComUnidade('O total foi 17.')).toBe(false);
    expect(temNumeroComUnidade('Aconteceu em 16 de dezembro.')).toBe(false);
    expect(temNumeroComUnidade('Recomendo revisar tudo.')).toBe(false);
    expect(temNumeroComUnidade('')).toBe(false);
  });
});

describe('lista de conferência e dicas', () => {
  it('são 4 itens fixos, na ordem: número com unidade, impacto, ação, 3 frases', () => {
    expect(ITENS_CONFERENCIA).toHaveLength(4);
    expect(ITENS_CONFERENCIA[0]).toMatch(/número com unidade/);
    expect(ITENS_CONFERENCIA[1]).toMatch(/impacto/);
    expect(ITENS_CONFERENCIA[2]).toMatch(/ação/);
    expect(ITENS_CONFERENCIA[3]).toMatch(/3 frases/);
  });
  it('as dicas descrevem o texto, sem nota nem "certo/errado"', () => {
    const d = dicasDoResumo('Achei 6 contas suspeitas. Elas somam R$ 12.630,00. Recomendo bloquear os cartões.');
    expect(d.frases).toBe(3);
    expect(d.cabeEm3).toBe(true);
    expect(d.numeroComUnidade).toBe(true);
    for (const t of d.textos) expect(t).not.toMatch(/nota|pontos|errad|cert[oa]\b/i);
    expect(d.textos.join(' ')).toMatch(/3 frases/);
  });
  it('mais de 3 frases ou sem número com unidade aparecem como dica', () => {
    const d = dicasDoResumo('Um. Dois. Três. Quatro.');
    expect(d.cabeEm3).toBe(false);
    expect(d.numeroComUnidade).toBe(false);
    expect(d.textos.join(' ')).toMatch(/4 frases/);
    expect(d.textos.join(' ')).toMatch(/não achei um número com unidade/i);
  });
  it('limite de tamanho do texto', () => {
    expect(LIMITE_RESUMO).toBeGreaterThanOrEqual(400);
  });
});

describe('progresso: resumos escritos', () => {
  it('salvarResumo grava o texto (sem espaços nas pontas) com a data; texto vazio não grava', () => {
    const p = salvarResumo(emptyProgress(), 'd3-18', '  Faltam R$ 5.227,16.  ', T1);
    expect(p.resumos?.['d3-18']).toEqual({ caseId: 'd3-18', texto: 'Faltam R$ 5.227,16.', updatedAt: T1.toISOString(), conferencia: [false, false, false, false] });
    expect(salvarResumo(emptyProgress(), 'd3-18', '   ', T1)).toEqual(emptyProgress());
  });
  it('salvarResumo corta no limite de tamanho', () => {
    const p = salvarResumo(emptyProgress(), 'm-02', 'a'.repeat(LIMITE_RESUMO + 50), T1);
    expect(p.resumos!['m-02'].texto).toHaveLength(LIMITE_RESUMO);
  });
  it('reescrever mantém as marcas; marcarConferencia muda só o item e a data', () => {
    let p = salvarResumo(emptyProgress(), 'm-05', 'Primeira versão.', T1);
    p = marcarConferencia(p, 'm-05', 2, true, T2);
    expect(p.resumos!['m-05'].conferencia).toEqual([false, false, true, false]);
    expect(p.resumos!['m-05'].updatedAt).toBe(T2.toISOString());
    p = salvarResumo(p, 'm-05', 'Segunda versão.', T2);
    expect(p.resumos!['m-05'].texto).toBe('Segunda versão.');
    expect(p.resumos!['m-05'].conferencia).toEqual([false, false, true, false]);
    expect(marcarConferencia(emptyProgress(), 'm-05', 0, true, T2)).toEqual(emptyProgress());
  });
  it('salvar resumo não mexe em registros nem estrelas', () => {
    const base: Progress = { ...emptyProgress(), records: { 'd1-15': { caseId: 'd1-15', solved: true, hintsUsed: 0, wrongAttempts: 0, updatedAt: T1.toISOString(), errosTolerados: 2, versaoRegra: 2 } } };
    const p = salvarResumo(base, 'd1-15', 'Achei 17 cadastros.', T2);
    expect(p.records).toBe(base.records);
  });
  it('resumosEscritos: lista para o portfólio, o mais recente primeiro', () => {
    let p = salvarResumo(emptyProgress(), 'd1-15', 'Achei 17 cadastros.', T1);
    p = salvarResumo(p, 'm-02', 'A queda não é real.', T2);
    expect(resumosEscritos(p).map((r) => r.caseId)).toEqual(['m-02', 'd1-15']);
    expect(resumosEscritos(p)[0]).toMatchObject({ caseId: 'm-02', texto: 'A queda não é real.', updatedAt: T2.toISOString() });
    expect(resumosEscritos(emptyProgress())).toEqual([]);
  });
});

describe('mescla dos resumos (mais recente vence por item)', () => {
  const a: ResumoGestao = { caseId: 'd2-18', texto: 'Antigo.', updatedAt: T1.toISOString(), conferencia: [true, false, false, false] };
  const b: ResumoGestao = { caseId: 'd2-18', texto: 'Novo.', updatedAt: T2.toISOString(), conferencia: [false, false, false, false] };
  it('vence o mais recente, nos dois sentidos; empate decide igual nos dois sentidos', () => {
    expect(mergeResumo(a, b)).toBe(b);
    expect(mergeResumo(b, a)).toBe(b);
    expect(mergeResumo(undefined, a)).toBe(a);
    const c = { ...a, texto: 'Outro do mesmo instante.' };
    expect(mergeResumo(a, c)).toEqual(mergeResumo(c, a));
  });
  it('mergeProgress junta por item e só cria o campo quando um lado o tem', () => {
    const pa: Progress = { ...emptyProgress(), resumos: { 'd2-18': a, 'd1-15': { ...a, caseId: 'd1-15' } } };
    const pb: Progress = { ...emptyProgress(), resumos: { 'd2-18': b } };
    const m = mergeProgress(pa, pb);
    expect(m.resumos!['d2-18'].texto).toBe('Novo.');
    expect(m.resumos!['d1-15'].texto).toBe('Antigo.');
    expect(mergeProgress(pb, pa)).toEqual(m);
    expect('resumos' in mergeProgress(emptyProgress(), emptyProgress())).toBe(false);
  });
  it('duas abas: gravarComMescla não perde o resumo da outra aba', () => {
    const mem = new Map<string, string>();
    const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const aba1 = gravarComMescla(kv, salvarResumo(emptyProgress(), 'd1-15', 'Da aba 1.', T1), null);
    gravarComMescla(kv, salvarResumo(emptyProgress(), 'm-02', 'Da aba 2.', T2), null);
    const final = gravarComMescla(kv, aba1.progress, aba1.gravado);
    expect(Object.keys(final.progress.resumos ?? {}).sort()).toEqual(['d1-15', 'm-02']);
    expect(JSON.parse(mem.get(STORAGE_KEY)!).resumos['m-02'].texto).toBe('Da aba 2.');
  });
});

describe('validação, sincronização e transferência dos resumos', () => {
  const ok: ResumoGestao = { caseId: 'd3-18', texto: 'Faltam R$ 5.227,16.', updatedAt: T1.toISOString(), conferencia: [true, true, false, false] };
  it('resumoValido aceita o formato e recusa o malformado', () => {
    expect(resumoValido('d3-18', ok)).toBe(true);
    expect(resumoValido('d3-18', { ...ok, conferencia: undefined })).toBe(true);
    expect(resumoValido('d1-15', ok)).toBe(false);
    expect(resumoValido('d3-18', { ...ok, texto: 3 })).toBe(false);
    expect(resumoValido('d3-18', { ...ok, updatedAt: '' })).toBe(false);
    expect(resumoValido('d3-18', { ...ok, conferencia: ['sim'] })).toBe(false);
    expect(resumoValido('d3-18', null)).toBe(false);
  });
  it('sanearProgresso descarta resumo malformado e conta', () => {
    const { progress, descartados } = sanearProgresso({ records: {}, resumos: { 'd3-18': ok, 'm-02': { caseId: 'm-02' } } });
    expect(progress.resumos).toEqual({ 'd3-18': ok });
    expect(descartados).toBe(1);
    expect('resumos' in sanearProgresso({ records: {} }).progress).toBe(false);
  });
  it('toRows/fromRows levam o resumo como item res:<id>', () => {
    const p: Progress = { ...emptyProgress(), resumos: { 'd3-18': ok } };
    const rows = toRows(p, 'u1');
    const linha = rows.find((r) => r.item_id === 'res:d3-18');
    expect(linha).toMatchObject({ data: ok, updated_at: ok.updatedAt });
    expect(fromRows(rows).resumos).toEqual({ 'd3-18': ok });
    expect(fromRows([{ item_id: 'res:m-02', data: { caseId: 'outro' } }]).resumos ?? {}).toEqual({});
  });
  it('arquivo de transferência leva e traz os resumos', async () => {
    const p: Progress = { ...emptyProgress(), resumos: { 'd3-18': ok } };
    expect((await lerProgresso(arquivoDeProgresso(p, T2), T2)).resumos).toEqual({ 'd3-18': ok });
  });
  it('progresso só com resumos não é tratado como vazio na importação', async () => {
    const p: Progress = { ...emptyProgress(), resumos: { 'd3-18': ok, 'x': { caseId: 'y' } as unknown as ResumoGestao } };
    await expect(lerProgresso(arquivoDeProgresso(p, T2), T2)).resolves.toMatchObject({ resumos: { 'd3-18': ok } });
  });
});
