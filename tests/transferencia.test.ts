import { describe, expect, it } from 'vitest';
import { emptyProgress, type Progress } from '../src/progress/model';
import { stars } from '../src/progress/model';
import { arquivoDeProgresso, codigoDeProgresso, importarProgresso, lerProgresso, LIMITE_TEXTO, nomeDoArquivo, resumoDaImportacao, textoDoResumo } from '../src/progress/transferencia';

const NOW = new Date('2026-12-26T12:00:00Z');
function progressoGrande(nCasos: number, nEventos: number): Progress {
  const p = emptyProgress();
  for (let i = 0; i < nCasos; i++) {
    const id = `d${1 + (i % 10)}-${String(i).padStart(2, '0')}`;
    const at = new Date(NOW.getTime() - i * 3600e3).toISOString();
    p.records[id] = { caseId: id, solved: true, hintsUsed: i % 3, wrongAttempts: i % 2, solvedAt: at, updatedAt: at, errosTolerados: 2, versaoRegra: 2 };
    p.reviews[id] = { caseId: id, step: i % 4, due: at.slice(0, 10), updatedAt: at };
  }
  for (let i = 0; i < nEventos; i++) {
    p.events.push({ at: new Date(NOW.getTime() - i * 60e3).toISOString(), caseId: `d1-${String(i % 18).padStart(2, '0')}`, tipo: 'investigacao', conceitos: ['where', 'select'], modo: 'caso', correto: i % 3 !== 0, dicas: i % 2, segundos: 30 + (i % 90) });
  }
  return p;
}

describe('transferência de progresso', () => {
  it('arquivo e código voltam ao mesmo progresso', async () => {
    const p = progressoGrande(40, 300);
    expect(await lerProgresso(arquivoDeProgresso(p, NOW), NOW)).toEqual(p);
    expect(await lerProgresso(await codigoDeProgresso(p, NOW), NOW)).toEqual(p);
  });
  it('importar junta sem perder o que o aparelho já tem', async () => {
    const celular = progressoGrande(10, 20);
    const pc = emptyProgress();
    pc.records['d9-99'] = { caseId: 'd9-99', solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: NOW.toISOString(), updatedAt: NOW.toISOString(), errosTolerados: 2, versaoRegra: 2 };
    pc.reviews['d9-99'] = { caseId: 'd9-99', step: 0, due: '2026-12-27', updatedAt: NOW.toISOString() };
    const junto = await importarProgresso(pc, await codigoDeProgresso(celular, NOW), NOW);
    expect(Object.keys(junto.records)).toHaveLength(11);
    expect(junto.events).toHaveLength(20);
    // idempotente: importar de novo não muda nada
    expect(await importarProgresso(junto, await codigoDeProgresso(celular, NOW), NOW)).toEqual(junto);
  });
  it('recusa lixo e versão mais nova com mensagem em português', async () => {
    await expect(lerProgresso('DD1.abc', NOW)).rejects.toThrow(/Não consegui ler/);
    await expect(lerProgresso('{"a":1}', NOW)).rejects.toThrow(/não é um progresso/);
    await expect(lerProgresso(JSON.stringify({ formato: 'detetive-progresso', versao: 9, progresso: {} }), NOW)).rejects.toThrow(/versão mais nova/);
  });
  it('tamanhos (para decidir QR x arquivo)', async () => {
    for (const [casos, eventos] of [[30, 0], [120, 0], [120, 500], [120, 5000]] as const) {
      const p = progressoGrande(casos, eventos);
      const arq = arquivoDeProgresso(p, NOW).length;
      const cod = (await codigoDeProgresso(p, NOW)).length;
      const semEv = (await codigoDeProgresso(p, NOW, { semEventos: true })).length;
      console.log(`casos=${casos} eventos=${eventos}: arquivo ${arq} B; código ${cod} caracteres; código sem eventos ${semEv} caracteres`);
    }
  });

  it('nome do arquivo com a data', () => {
    expect(nomeDoArquivo(NOW)).toBe('detetive-progresso-2026-12-26.json');
  });
  it('código colado no meio de uma mensagem, com quebras de linha e espaços, é lido', async () => {
    const p = progressoGrande(5, 10);
    const cod = await codigoDeProgresso(p, NOW);
    const colado = 'Meu progresso:\n' + cod.slice(0, 30) + '\n ' + cod.slice(30) + '  \n';
    expect(await lerProgresso(colado, NOW)).toEqual(p);
  });
  it('arquivo .json com BOM é lido', async () => {
    const p = progressoGrande(3, 4);
    expect(await lerProgresso('\uFEFF' + arquivoDeProgresso(p, NOW), NOW)).toEqual(p);
  });
  it('texto acima do limite é recusado com mensagem em português', async () => {
    await expect(lerProgresso('x'.repeat(LIMITE_TEXTO + 1), NOW)).rejects.toThrow(/grande demais/);
  });
  it('importar progresso mais antigo não tira estrela nem revisão', async () => {
    const novo = NOW.toISOString();
    const velho = new Date(NOW.getTime() - 5 * 86400e3).toISOString();
    const local = emptyProgress();
    local.records['d1-01'] = { caseId: 'd1-01', solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: novo, updatedAt: novo, errosTolerados: 2, versaoRegra: 2 };
    local.reviews['d1-01'] = { caseId: 'd1-01', step: 2, due: '2027-01-02', updatedAt: novo };
    const antigo = emptyProgress();
    antigo.records['d1-01'] = { caseId: 'd1-01', solved: true, hintsUsed: 2, wrongAttempts: 0, solvedAt: velho, updatedAt: velho, errosTolerados: 2, versaoRegra: 2 };
    antigo.reviews['d1-01'] = { caseId: 'd1-01', step: 0, due: '2026-12-22', updatedAt: velho };
    const junto = await importarProgresso(local, arquivoDeProgresso(antigo, NOW), NOW);
    expect(stars(junto.records['d1-01'])).toBe(stars(local.records['d1-01']));
    expect(junto.reviews['d1-01'].step).toBe(2);
    expect(junto.records['d1-01'].solved).toBe(true);
    // importar de novo não muda nada
    expect(await importarProgresso(junto, arquivoDeProgresso(antigo, NOW), NOW)).toEqual(junto);
  });
  it('resumo da importação conta só o que é novo', async () => {
    const local = progressoGrande(2, 0);
    const outro = progressoGrande(3, 20);
    const depois = await importarProgresso(local, arquivoDeProgresso(outro, NOW), NOW);
    const r = resumoDaImportacao(local, depois);
    expect(r).toEqual({ casos: 1, revisoes: 1, eventos: 20, historias: 0 });
    expect(textoDoResumo(r)).toBe('Importado: 1 caso, 1 revisão e 20 registros novos.');
    expect(textoDoResumo(resumoDaImportacao(depois, depois))).toBe('Nada novo: este progresso já estava neste aparelho.');
    expect(textoDoResumo({ casos: 2, revisoes: 0, eventos: 0, historias: 0 })).toBe('Importado: 2 casos novos.');
    expect(textoDoResumo({ casos: 0, revisoes: 2, eventos: 0, historias: 1 })).toBe('Importado: 2 revisões e 1 história novas.');
  });

  describe('código com texto depois dele', () => {
    const casos: [string, (c: string) => string][] = [
      ['assinatura do celular', (c) => `${c}\n\nEnviado do meu iPhone`],
      ['entre aspas', (c) => `Segue: "${c}"`],
      ['ponto final', (c) => `O código é ${c}.`],
      ['emoji', (c) => `${c} 👍`],
      ['quebrado em linhas e com assinatura', (c) => `${c.slice(0, 40)}\n${c.slice(40)}\n\n-- \nAbraço\nMeu Nome`],
    ];
    for (const [nome, embrulho] of casos) {
      it(nome, async () => {
        const p = progressoGrande(4, 6);
        expect(await lerProgresso(embrulho(await codigoDeProgresso(p, NOW)), NOW)).toEqual(p);
      });
    }
  });
});
