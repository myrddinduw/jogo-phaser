import { describe, expect, it } from 'vitest';
import { emptyProgress, type Progress } from '../src/progress/model';
import { arquivoDeProgresso, codigoDeProgresso, importarProgresso, lerProgresso } from '../src/progress/transferencia';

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

describe('transferência de progresso (protótipo)', () => {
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
});
