import { describe, expect, it } from 'vitest';
import { allCases } from '../src/content/index';
import {
  emptyProgress, isDistrictUnlocked, masteredConcepts, recordResult, recordReview, stars, type CaseRecord, type Progress, type ProgressEvent,
} from '../src/progress/model';
import { comoAbrirDistrito, textoComoAbrir } from '../src/progress/desbloqueio';
import { mergeProgress, mergeRecord } from '../src/progress/sync';

const cases = allCases();
const d1 = cases.filter((c) => c.distrito === 1);
const comQualidade = d1.filter((c) => c.conceitos.includes('qualidade-dados'));

/** Todo o D1 resolvido limpo, menos `comDica`, resolvido com 1 dica. */
function d1ComUmaDica(comDica: string): Progress {
  let p = emptyProgress();
  const now = new Date('2026-12-01T12:00:00');
  for (const c of d1) p = recordResult(p, c.id, { correct: true, hintsUsed: c.id === comDica ? 1 : 0, errosTolerados: 2 }, now);
  return p;
}

describe('1. distrito não tranca para sempre: revisão certa conta para o domínio', () => {
  const alvo = comQualidade[0].id;

  it('qualidade-dados tem exatamente 3 casos (o cenário que travava)', () => {
    expect(comQualidade.length).toBe(3);
  });

  it('1 dica num dos 3 casos: D2 trancado até a revisão certa desse caso; as estrelas não mudam', () => {
    let p = d1ComUmaDica(alvo);
    expect(masteredConcepts(p, cases).has('qualidade-dados')).toBe(false);
    expect(isDistrictUnlocked(2, p, cases)).toBe(false);
    const estrelas = stars(p.records[alvo]);
    p = recordReview(p, alvo, true, new Date('2026-12-02T12:00:00'), 0, 2);
    expect(masteredConcepts(p, cases).has('qualidade-dados')).toBe(true);
    expect(isDistrictUnlocked(2, p, cases)).toBe(true);
    expect(stars(p.records[alvo])).toBe(estrelas);
  });

  it('revisão com "Chute" ou errada não conta', () => {
    let p = d1ComUmaDica(alvo);
    p = recordReview(p, alvo, true, new Date('2026-12-02T12:00:00'), 0, 0);
    p = recordReview(p, alvo, false, new Date('2026-12-03T12:00:00'), 0, 2);
    expect(masteredConcepts(p, cases).has('qualidade-dados')).toBe(false);
  });

  it('o acerto da revisão viaja na mescla (comutativa, guarda o mais antigo)', () => {
    const base = d1ComUmaDica(alvo);
    const a = recordReview(base, alvo, true, new Date('2026-12-02T12:00:00'), 0, 2);
    const b = recordReview(base, alvo, true, new Date('2026-12-05T12:00:00'), 0, 2);
    const m = mergeProgress(a, base);
    expect(masteredConcepts(m, cases).has('qualidade-dados')).toBe(true);
    expect(mergeProgress(base, a)).toEqual(m);
    expect(mergeRecord(a.records[alvo], b.records[alvo])).toEqual(mergeRecord(b.records[alvo], a.records[alvo]));
    expect(mergeRecord(a.records[alvo], b.records[alvo])!.revisaoLimpaEm).toBe(a.records[alvo].revisaoLimpaEm);
  });

  it('textoComoAbrir diz quais conceitos faltam e aponta o nivelamento do distrito', () => {
    const p = recordResult(d1ComUmaDica(alvo), alvo, { correct: true, hintsUsed: 0 }, new Date());
    const info = comoAbrirDistrito(2, p, cases)!;
    expect(info.faltam).toEqual(['qualidade-dados']);
    const t = textoComoAbrir(info);
    expect(t).toContain('Falta: Caçar dados impossíveis');
    expect(t).toContain('Nivelamento da Agência Central');
  });
});

describe('2. sincronizar não tira estrelas', () => {
  const cel: CaseRecord = { caseId: 'd1-03', solved: false, hintsUsed: 0, wrongAttempts: 1, updatedAt: '2026-12-01T10:00:00.000Z', errosTolerados: 0, versaoRegra: 2 };
  const pc: CaseRecord = { caseId: 'd1-03', solved: true, hintsUsed: 0, wrongAttempts: 2, updatedAt: '2026-12-02T10:00:00.000Z', solvedAt: '2026-12-02T10:00:00.000Z', errosTolerados: 2, versaoRegra: 2 };

  it('celular (achar-erro tolera 0, não resolvido) + computador (tolera 2, 3 ★): continua 3 ★, nos dois sentidos', () => {
    expect(stars(pc)).toBe(3);
    expect(stars(mergeRecord(cel, pc))).toBe(3);
    expect(mergeRecord(pc, cel)).toEqual(mergeRecord(cel, pc));
  });

  it('os dois resolvidos: vale a tolerância que não regride; idempotente', () => {
    const celResolvido: CaseRecord = { ...cel, solved: true, solvedAt: '2026-12-01T10:00:00.000Z', wrongAttempts: 0 };
    const m = mergeRecord(celResolvido, pc)!;
    expect(stars(m)).toBe(3);
    expect(mergeRecord(pc, celResolvido)).toEqual(m);
    expect(mergeRecord(m, pc)).toEqual(m);
  });
});

import { calibration, consolidatedConcepts, historiasAtivas } from '../src/progress/model';
import { juntarImportado, lerProgresso, lerProgressoComAviso } from '../src/progress/transferencia';
import { loadLocal, STORAGE_KEY } from '../src/progress/store';
import { eventsFromRows, fromRows } from '../src/progress/sync';

describe('3. progresso malformado não quebra o app', () => {
  const evOk: ProgressEvent = { at: '2026-12-01T00:00:00.000Z', caseId: 'd1-02', tipo: 'investigacao', conceitos: ['select-colunas'], modo: 'caso', correto: true, dicas: 0, segundos: 1 };
  const lixo = {
    records: { 'd1-01': { caseId: 'd1-01', solved: true, hintsUsed: 0, wrongAttempts: 0, updatedAt: '2026-12-01T00:00:00.000Z' } },
    reviews: {},
    placement: { concepts: 'abc', updatedAt: 3 },
    historias: { h1: { id: 'h1', titulo: 'x' }, h2: 5 },
    events: [{ foo: 1 }, { at: 5, caseId: 'x' }, { at: '2026-12-01T00:00:00.000Z', caseId: 'd1-01', modo: 'revisao', correto: true }, evOk, null],
  };
  const envelope = (p: unknown) => JSON.stringify({ formato: 'detetive-progresso', versao: 1, exportadoEm: 'x', progresso: p });
  const usar = (p: Progress) => {
    consolidatedConcepts(p, cases); historiasAtivas(p); calibration(p);
    juntarImportado({ ...emptyProgress(), placement: { concepts: ['x'], updatedAt: '2026-01-01T00:00:00.000Z' }, events: [evOk] }, p);
  };

  it('importação: descarta eventos, histórias e nivelamento inválidos e avisa em português', async () => {
    const { progresso, aviso } = await lerProgressoComAviso(envelope(lixo));
    expect(progresso.events).toEqual([evOk]);
    expect(progresso.historias).toEqual({});
    expect(progresso.placement).toBeNull();
    expect(Object.keys(progresso.records)).toEqual(['d1-01']);
    expect(aviso).toMatch(/^\d+ itens corrompidos ficaram de fora/);
    expect(() => usar(progresso)).not.toThrow();
    expect((await lerProgresso(envelope(lixo))).events).toEqual([evOk]);
  });

  it('armazenamento local corrompido carrega só o que é válido', () => {
    const m = new Map([[STORAGE_KEY, JSON.stringify(lixo)]]);
    const p = loadLocal({ getItem: (k) => m.get(k) ?? null, setItem: () => undefined });
    expect(p.events).toEqual([evOk]);
    expect(p.placement).toBeNull();
    expect(p.historias).toEqual({});
    expect(() => usar(p)).not.toThrow();
  });

  it('linhas da nuvem inválidas são ignoradas', () => {
    const p = fromRows([
      { item_id: 'rec:d1-01', data: lixo.records['d1-01'] },
      { item_id: 'rec:d1-02', data: { caseId: 'd1-02' } },
      { item_id: 'rev:d1-01', data: 'x' },
      { item_id: 'hist:h1', data: { id: 'h1' } },
      { item_id: 'placement', data: { concepts: 'abc' } },
    ]);
    expect(Object.keys(p.records)).toEqual(['d1-01']);
    expect(p.reviews).toEqual({});
    expect(p.historias).toEqual({});
    expect(p.placement).toBeNull();
    expect(eventsFromRows(lixo.events.map((data) => ({ data })) as never)).toEqual([evOk]);
  });
});

import { arquivoDeEmergencia, recomecar } from '../src/app/erroRaiz';

describe('3. tela de erro da raiz: exportar e recomeçar', () => {
  const kv = (v: string | null) => {
    const m = new Map<string, string>(v === null ? [] : [[STORAGE_KEY, v]]);
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, x: string) => void m.set(k, x) };
  };
  it('exporta o progresso salvo como arquivo de importação (mesmo com itens corrompidos)', async () => {
    const s = kv(JSON.stringify({ records: { 'd1-01': { caseId: 'd1-01', solved: true, hintsUsed: 0, wrongAttempts: 0, updatedAt: '2026-12-01T00:00:00.000Z' } }, events: [{ foo: 1 }] }));
    const txt = arquivoDeEmergencia(s);
    expect(Object.keys((await lerProgresso(txt)).records)).toEqual(['d1-01']);
  });
  it('JSON ilegível: exporta o texto salvo como está, para não perder nada', () => {
    expect(arquivoDeEmergencia(kv('{quebrado'))).toBe('{quebrado');
  });
  it('recomeçar só apaga com a confirmação', () => {
    const s = kv('{"records":{}}');
    expect(recomecar(s, () => false)).toBe(false);
    expect(s.m.get(STORAGE_KEY)).toBe('{"records":{}}');
    expect(recomecar(s, () => true)).toBe(true);
    expect(JSON.parse(s.m.get(STORAGE_KEY)!)).toEqual(emptyProgress());
  });
});

import { gravarComMescla } from '../src/progress/store';

describe('4. duas abas não apagam o progresso uma da outra', () => {
  const kv = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  const t = new Date('2026-12-10T12:00:00Z');

  it('a gravação de uma aba mescla o que a outra gravou antes', () => {
    const s = kv();
    let abaA = gravarComMescla(s, recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, t), null);
    const abaB = gravarComMescla(s, recordResult(emptyProgress(), 'd1-02', { correct: true, hintsUsed: 0 }, t), null);
    expect(Object.keys(abaB.progress.records).sort()).toEqual(['d1-01', 'd1-02']);
    // A aba A, com a foto antiga, grava de novo: não apaga o d1-02 da B.
    abaA = gravarComMescla(s, recordResult(abaA.progress, 'd1-03', { correct: true, hintsUsed: 0 }, t), abaA.gravado);
    expect(Object.keys(abaA.progress.records).sort()).toEqual(['d1-01', 'd1-02', 'd1-03']);
    expect(Object.keys(loadLocal(s).records).sort()).toEqual(['d1-01', 'd1-02', 'd1-03']);
  });

  it('sem gravação de outra aba, grava como está (sem reler)', () => {
    const s = kv();
    const a = gravarComMescla(s, recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, t), null);
    let lidas = 0;
    const espiao = { getItem: (k: string) => { lidas++; return s.getItem(k); }, setItem: s.setItem };
    const p2 = recordResult(a.progress, 'd1-02', { correct: true, hintsUsed: 0 }, t);
    const b = gravarComMescla(espiao, p2, a.gravado);
    expect(b.progress).toBe(p2);
    expect(lidas).toBe(1);
  });
});

import { enviar, puxarEMesclar } from '../src/progress/sync';
import { lerMarcas, gravarMarcas, zerarMarcas, type MarcasSync } from '../src/progress/marcasSync';
import { recordEvent } from '../src/progress/model';

/** Cliente Supabase falso: tabelas em memória, com os filtros que sync.ts usa, e o registro das consultas. */
function supabaseFalso() {
  const tabelas: Record<string, Record<string, unknown>[]> = { progresso: [], eventos: [] };
  const consultas: { tabela: string; ops: string[] }[] = [];
  const enviados: { tabela: string; linhas: Record<string, unknown>[] }[] = [];
  const valor = (linha: Record<string, unknown>, col: string): unknown =>
    col.startsWith('data->>') ? (linha.data as Record<string, unknown>)[col.slice(7)] : linha[col];
  const sb = {
    from: (tabela: string) => {
      const ops: string[] = [];
      let linhas = [...tabelas[tabela]];
      const q = {
        select: (cols: string) => { ops.push(`select ${cols}`); return q; },
        in: (col: string, v: string[]) => { ops.push(`in ${col}`); linhas = linhas.filter((l) => v.includes(valor(l, col) as string)); return q; },
        not: (col: string, _op: string, v: string) => { ops.push(`not ${col}`); const lista = v.slice(1, -1).split(','); linhas = linhas.filter((l) => !lista.includes(valor(l, col) as string)); return q; },
        gte: (col: string, v: string) => { ops.push(`gte ${col} ${v}`); linhas = linhas.filter((l) => (valor(l, col) as string) >= v); return q; },
        order: (col: string, o?: { ascending?: boolean }) => { ops.push(`order ${col}`); linhas.sort((a, b) => String(valor(a, col)).localeCompare(String(valor(b, col))) * (o?.ascending === false ? -1 : 1)); return q; },
        range: (de: number, ate: number) => { ops.push(`range ${de}-${ate}`); return Promise.resolve({ data: linhas.slice(de, ate + 1), error: null }); },
        upsert: (novas: Record<string, unknown>[]) => {
          enviados.push({ tabela, linhas: novas });
          const chave = tabela === 'progresso' ? 'item_id' : 'id';
          for (const n of novas) {
            const i = tabelas[tabela].findIndex((l) => l[chave] === n[chave]);
            if (i < 0) tabelas[tabela].push(n); else if (tabela === 'progresso') tabelas[tabela][i] = n;
          }
          return Promise.resolve({ error: null });
        },
      };
      consultas.push({ tabela, ops });
      return q;
    },
  };
  return { sb: sb as unknown as Parameters<typeof puxarEMesclar>[0], tabelas, consultas, enviados };
}

describe('5. sincronização incremental', () => {
  const uid = 'u1';
  const ev = (at: string, caseId: string): ProgressEvent => ({ at, caseId, tipo: 'logica', conceitos: ['x'], modo: 'caso', correto: true, dicas: 0, segundos: 1 });
  const agora = new Date('2026-12-20T12:00:00.000Z');
  async function ciclo(f: ReturnType<typeof supabaseFalso>, local: Progress, marcas: MarcasSync, now = agora) {
    const r = await puxarEMesclar(f.sb, local, marcas, now);
    const m = await enviar(f.sb, r.progress, uid, r.remoteEventIds, r.marcas, now);
    return { progress: r.progress, marcas: m };
  }
  const enviadosDe = (f: ReturnType<typeof supabaseFalso>, tabela: string) => f.enviados.filter((e) => e.tabela === tabela).flatMap((e) => e.linhas);

  it('primeira vez baixa tudo e envia tudo; depois, sem mudança, não baixa eventos velhos nem reenvia nada', async () => {
    const f = supabaseFalso();
    f.tabelas.eventos.push({ user_id: uid, id: 'y', data: ev('2026-12-20T09:00:00.000Z', 'd1-08'), at: '2026-12-20T09:00:00.000Z' });
    let p = recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, new Date('2026-12-20T10:00:00.000Z'));
    p = recordEvent(p, ev('2026-12-20T10:00:00.000Z', 'd1-01'));
    const um = await ciclo(f, p, {});
    expect(f.consultas.some((c) => c.ops.some((o) => o.startsWith('gte')))).toBe(false);
    expect(enviadosDe(f, 'progresso').map((l) => l.item_id).sort()).toEqual(['rec:d1-01', 'rev:d1-01']);
    expect(enviadosDe(f, 'eventos')).toHaveLength(1);
    f.consultas.length = 0; f.enviados.length = 0;
    await ciclo(f, um.progress, um.marcas, new Date('2026-12-20T12:05:00.000Z'));
    const consultaEventos = f.consultas.filter((c) => c.tabela === 'eventos');
    expect(consultaEventos.length).toBeGreaterThan(0);
    expect(consultaEventos.every((c) => c.ops.includes('gte at 2026-12-20T09:00:00.000Z'))).toBe(true);
    expect(enviadosDe(f, 'progresso')).toEqual([]);
    expect(enviadosDe(f, 'eventos')).toEqual([]);
  });

  it('só envia o que mudou depois do último envio e baixa o evento novo de outro aparelho', async () => {
    const f = supabaseFalso();
    const um = await ciclo(f, recordEvent(recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, new Date('2026-12-20T10:00:00.000Z')), ev('2026-12-20T10:00:00.000Z', 'd1-01')), {});
    f.tabelas.eventos.push({ user_id: uid, id: 'x', data: ev('2026-12-20T11:00:00.000Z', 'd1-09'), at: '2026-12-20T11:00:00.000Z' });
    f.enviados.length = 0;
    const t = new Date('2026-12-20T12:30:00.000Z');
    const p = recordEvent(recordResult(um.progress, 'd1-02', { correct: true, hintsUsed: 0 }, t), ev(t.toISOString(), 'd1-02'));
    const dois = await ciclo(f, p, um.marcas, new Date('2026-12-20T12:31:00.000Z'));
    expect(enviadosDe(f, 'progresso').map((l) => l.item_id).sort()).toEqual(['rec:d1-02', 'rev:d1-02']);
    expect(enviadosDe(f, 'eventos').map((l) => (l.data as ProgressEvent).caseId)).toEqual(['d1-02']);
    expect(dois.progress.events.map((e) => e.caseId)).toContain('d1-09');
  });

  it('o select do progresso é paginado com range', async () => {
    const f = supabaseFalso();
    for (let i = 0; i < 2500; i++) {
      const id = `c${String(i).padStart(4, '0')}`;
      f.tabelas.progresso.push({ user_id: uid, item_id: `rec:${id}`, data: { caseId: id, solved: false, hintsUsed: 0, wrongAttempts: 1, updatedAt: '2026-12-01T00:00:00.000Z' }, updated_at: '2026-12-01T00:00:00.000Z' });
    }
    const r = await puxarEMesclar(f.sb, emptyProgress(), {}, agora);
    expect(Object.keys(r.progress.records)).toHaveLength(2500);
    const paginas = f.consultas.filter((c) => c.tabela === 'progresso');
    expect(paginas.map((c) => c.ops.find((o) => o.startsWith('range')))).toEqual(['range 0-999', 'range 1000-1999', 'range 2000-2999']);
  });

  it('uma vez por dia (e depois de zerar as marcas) volta a baixar e enviar tudo', async () => {
    const f = supabaseFalso();
    const um = await ciclo(f, recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, new Date('2026-12-20T10:00:00.000Z')), {});
    f.consultas.length = 0; f.enviados.length = 0;
    await ciclo(f, um.progress, um.marcas, new Date('2026-12-22T09:00:00.000Z'));
    expect(f.consultas.some((c) => c.ops.some((o) => o.startsWith('gte')))).toBe(false);
    expect(enviadosDe(f, 'progresso').length).toBeGreaterThan(0);
  });

  it('marcas guardadas no aparelho por conta; zerar apaga todas', () => {
    const m = new Map<string, string>();
    const kv = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(lerMarcas(kv, 'u1')).toEqual({});
    gravarMarcas(kv, 'u1', { eventosAte: '2026-12-20T10:00:00.000Z' });
    gravarMarcas(kv, 'u2', { eventosAte: '2026-12-21T10:00:00.000Z' });
    expect(lerMarcas(kv, 'u1')).toEqual({ eventosAte: '2026-12-20T10:00:00.000Z' });
    m.set('detetive.sync.v1', '{"u1":{"eventosAte":5}}');
    expect(lerMarcas(kv, 'u1')).toEqual({});
    zerarMarcas(kv);
    expect(lerMarcas(kv, 'u2')).toEqual({});
  });
});
