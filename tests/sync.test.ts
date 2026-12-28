import { describe, expect, it } from 'vitest';
import { emptyProgress, recordResult, withPlacement } from '../src/progress/model';
import { loadLocal, saveLocal, STORAGE_KEY } from '../src/progress/store';
import { fromRows, mergeProgress, supabaseEnabled, toRows } from '../src/progress/sync';

const d = (s: string) => new Date(s);
class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('armazenamento local', () => {
  it('salva e carrega', () => {
    const s = new MemStorage();
    const p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T10:00:00Z'));
    saveLocal(p, s);
    expect(loadLocal(s)).toEqual(p);
  });
  it('JSON quebrado ou ausente vira progresso vazio', () => {
    const s = new MemStorage();
    expect(loadLocal(s)).toEqual(emptyProgress());
    s.setItem(STORAGE_KEY, '{quebrado');
    expect(loadLocal(s)).toEqual(emptyProgress());
  });
});

describe('sincronização', () => {
  it('no mesmo caso, vence o registro mais recente; casos diferentes somam', () => {
    const celular = recordResult(emptyProgress(), 'c1', { correct: false, hintsUsed: 1 }, d('2026-12-20T10:00:00Z'));
    let pc = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T11:00:00Z'));
    pc = recordResult(pc, 'c2', { correct: true, hintsUsed: 0 }, d('2026-12-20T11:05:00Z'));
    const m = mergeProgress(celular, pc);
    expect(m.records.c1.solved).toBe(true);
    expect(Object.keys(m.records).sort()).toEqual(['c1', 'c2']);
    expect(mergeProgress(pc, celular)).toEqual(m);
  });
  it('nivelamento mais recente vence', () => {
    const a = withPlacement(emptyProgress(), ['x'], d('2026-12-20T10:00:00Z'));
    const b = withPlacement(emptyProgress(), ['x', 'y'], d('2026-12-21T10:00:00Z'));
    expect(mergeProgress(a, b).placement?.concepts).toEqual(['x', 'y']);
    expect(mergeProgress(b, emptyProgress()).placement?.concepts).toEqual(['x', 'y']);
  });
  it('linhas do Supabase ida e volta', () => {
    let p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 1 }, d('2026-12-20T10:00:00Z'));
    p = withPlacement(p, ['x'], d('2026-12-20T10:00:00Z'));
    const rows = toRows(p, 'u1');
    expect(rows.map((r) => r.item_id).sort()).toEqual(['placement', 'rec:c1', 'rev:c1']);
    expect(rows.every((r) => r.user_id === 'u1')).toBe(true);
    expect(fromRows(rows)).toEqual(p);
  });
  it('sem variáveis, o Supabase fica desligado', () => {
    expect(supabaseEnabled({})).toBe(false);
    expect(supabaseEnabled({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBe(true);
  });
});

import { readFileSync } from 'node:fs';
import { recordEvent, recordReview, type ProgressEvent } from '../src/progress/model';
import { eventId, eventsFromRows, eventsToPush, eventsToRows, pullEvents, SUPABASE_AUTH_OPTIONS } from '../src/progress/sync';
import { MAX_EVENTS_TRILHA } from '../src/progress/model';

const evt = (at: string, caseId = 'd1-01'): ProgressEvent =>
  ({ at, caseId, tipo: 'logica', conceitos: ['x'], modo: 'caso', correto: true, dicas: 0, segundos: 10 });

describe('progresso salvo antes dos eventos', () => {
  it('carrega progresso antigo (sem events) e completa com lista vazia', () => {
    const s = new MemStorage();
    s.setItem(STORAGE_KEY, JSON.stringify({ records: { c1: { caseId: 'c1', solved: true, hintsUsed: 0, wrongAttempts: 0, updatedAt: 'x' } }, reviews: {}, placement: null }));
    const p = loadLocal(s);
    expect(p.events).toEqual([]);
    expect(p.records.c1.solved).toBe(true);
  });
  it('eventos salvos voltam iguais', () => {
    const s = new MemStorage();
    const p = recordEvent(emptyProgress(), evt('2026-12-20T10:00:00.000Z'));
    saveLocal(p, s);
    expect(loadLocal(s)).toEqual(p);
  });
});

describe('revisões: empate não regride', () => {
  const base = () => recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 1 }, d('2026-12-20T10:00:00Z'));
  it('mesma data de atualização: vence o passo mais adiantado, nos dois sentidos', () => {
    const t = d('2026-12-21T10:00:00Z');
    const avancou = recordReview(recordReview(base(), 'c1', true, d('2026-12-20T11:00:00Z')), 'c1', true, t); // passo 2
    const errou = recordReview(base(), 'c1', false, t); // passo 0, mesma data
    expect(avancou.reviews.c1.updatedAt).toBe(errou.reviews.c1.updatedAt);
    expect(mergeProgress(avancou, errou).reviews.c1.step).toBe(2);
    expect(mergeProgress(errou, avancou).reviews.c1.step).toBe(2);
  });
  it('revisão encerrada vence a aberta no empate', () => {
    let a = base();
    for (let i = 0; i < 4; i++) a = recordReview(a, 'c1', true, d('2026-12-20T11:00:00Z'));
    a = recordReview(a, 'c1', true, d('2026-12-21T10:00:00Z'));
    expect(a.reviews.c1.done).toBe(true);
    const b = { ...a, reviews: { c1: { ...a.reviews.c1, done: undefined, step: 4 } } };
    expect(mergeProgress(b, a).reviews.c1.done).toBe(true);
    expect(mergeProgress(a, b).reviews.c1.done).toBe(true);
  });
  it('data mais recente continua vencendo, mesmo com passo menor', () => {
    const a = recordReview(recordReview(base(), 'c1', true, d('2026-12-21T10:00:00Z')), 'c1', true, d('2026-12-21T10:00:00Z'));
    const b = recordReview(base(), 'c1', false, d('2026-12-22T10:00:00Z'));
    expect(mergeProgress(a, b).reviews.c1.step).toBe(0);
  });
});

describe('eventos: sincronização por união', () => {
  it('id estável = instante + caso', () => {
    expect(eventId(evt('2026-12-20T10:00:00.000Z', 'd1-03'))).toBe('2026-12-20T10:00:00.000Z|d1-03');
  });
  it('mesclar une os dois aparelhos sem duplicar e em ordem de data', () => {
    const e1 = evt('2026-12-20T10:00:00.000Z'), e2 = evt('2026-12-20T11:00:00.000Z'), e3 = evt('2026-12-20T12:00:00.000Z');
    const a = { ...emptyProgress(), events: [e1, e3] };
    const b = { ...emptyProgress(), events: [e2, e1] };
    expect(mergeProgress(a, b).events).toEqual([e1, e2, e3]);
    expect(mergeProgress(b, a).events).toEqual([e1, e2, e3]);
    expect(mergeProgress(a, emptyProgress()).events).toEqual([e1, e3]);
  });
  it('a mescla respeita o limite e fica com os mais recentes', () => {
    const start = Date.UTC(2026, 0, 1);
    const mkN = (n: number, off: number) => Array.from({ length: n }, (_, i) => evt(new Date(start + (off + i) * 1000).toISOString()));
    const m = mergeProgress({ ...emptyProgress(), events: mkN(3000, 0) }, { ...emptyProgress(), events: mkN(3000, 3000) });
    expect(m.events).toHaveLength(5000);
    expect(m.events[0].at).toBe(new Date(start + 1000 * 1000).toISOString());
  });
  it('a mescla corta por grupo e continua sendo união nos dois sentidos', () => {
    const start = Date.UTC(2026, 0, 1);
    const t = (i: number) => new Date(start + i * 1000).toISOString();
    const casos = Array.from({ length: 50 }, (_, i) => ({ ...evt(t(i), `d1-${i}`), modo: 'caso' as const }));
    const simulados = Array.from({ length: MAX_EVENTS_TRILHA + 200 }, (_, i) => ({ ...evt(t(100 + i), `apt:${i}`), modo: 'aptidao' as const }));
    const a = { ...emptyProgress(), events: casos }, b = { ...emptyProgress(), events: simulados };
    const ab = mergeProgress(a, b).events;
    expect(ab).toEqual(mergeProgress(b, a).events);
    expect(ab.slice(0, 50)).toEqual(casos);
    expect(ab).toHaveLength(50 + MAX_EVENTS_TRILHA);
  });
  it('baixa da nuvem os mais recentes de cada grupo (casos e Trilha), em consultas separadas', async () => {
    const chamadas: string[] = [];
    const linhas = (filtro: string, de: number, ate: number) =>
      filtro.startsWith('not') ? (de === 0 ? [{ data: evt(t0, 'd1-01') }] : []) : (de < 2000 ? Array.from({ length: ate - de + 1 }, (_, i) => ({ data: { ...evt(t0, `apt:${de + i}`), modo: 'aptidao' } })) : []);
    const t0 = '2026-12-20T10:00:00.000Z';
    const sb = {
      from: (tabela: string) => {
        expect(tabela).toBe('eventos');
        let filtro = '';
        const q = {
          select: () => q,
          in: (col: string, v: string[]) => { filtro = `in ${col} ${v.join(',')}`; return q; },
          not: (col: string, op: string, v: string) => { filtro = `not ${col} ${op} ${v}`; return q; },
          order: () => q,
          range: (de: number, ate: number) => { chamadas.push(`${filtro} ${de}`); return Promise.resolve({ data: linhas(filtro, de, ate), error: null }); },
        };
        return q;
      },
    } as unknown as Parameters<typeof pullEvents>[0];
    const ev = await pullEvents(sb);
    expect(chamadas).toContain('not data->>modo in (aptidao,case,entrevista) 0');
    expect(chamadas.filter((c) => c.startsWith('in data->>modo aptidao,case,entrevista'))).toHaveLength(Math.ceil(MAX_EVENTS_TRILHA / 1000));
    expect(ev.filter((e) => e.caseId === 'd1-01')).toHaveLength(1);
    expect(ev.filter((e) => e.modo === 'aptidao')).toHaveLength(MAX_EVENTS_TRILHA);
  });
  it('linhas de eventos ida e volta', () => {
    const p = recordEvent(emptyProgress(), { ...evt('2026-12-20T10:00:00.000Z'), confianca: 1, reflexao: 'oi' });
    const rows = eventsToRows(p.events, 'u1');
    expect(rows).toEqual([{ user_id: 'u1', id: '2026-12-20T10:00:00.000Z|d1-01', data: p.events[0], at: '2026-12-20T10:00:00.000Z' }]);
    expect(eventsFromRows(rows)).toEqual(p.events);
  });
  it('só envia eventos que a nuvem ainda não tem', () => {
    const e1 = evt('2026-12-20T10:00:00.000Z'), e2 = evt('2026-12-20T11:00:00.000Z');
    expect(eventsToPush([e1, e2], new Set([eventId(e1)]))).toEqual([e2]);
  });
});

describe('cliente Supabase', () => {
  it('usa PKCE (o retorno vem em ?code=, sem colidir com o roteador por hash)', () => {
    expect(SUPABASE_AUTH_OPTIONS).toEqual({ flowType: 'pkce', detectSessionInUrl: true, persistSession: true });
  });
});

describe('migração de eventos', () => {
  const sql = readFileSync(new URL('../supabase/migrations/002_eventos.sql', import.meta.url), 'utf8').toLowerCase();
  it('cria a tabela com chave (user_id, id) e RLS', () => {
    expect(sql).toMatch(/create table if not exists public\.eventos/);
    expect(sql).toMatch(/primary key \(user_id, id\)/);
    expect(sql).toMatch(/alter table public\.eventos enable row level security/);
  });
  it('só o dono lê e insere; não há política de update nem delete', () => {
    const politicas = [...sql.matchAll(/create policy[^;]*;/g)].map((m) => m[0]);
    expect(politicas).toHaveLength(2);
    expect(politicas.some((x) => /for select/.test(x) && /auth\.uid\(\) = user_id/.test(x))).toBe(true);
    expect(politicas.some((x) => /for insert/.test(x) && /with check \(auth\.uid\(\) = user_id\)/.test(x))).toBe(true);
    expect(sql).not.toMatch(/for (update|delete|all)/);
  });
});

describe('registros de caso: resolvido nunca volta', () => {
  it('aparelho desatualizado que erra depois não desfaz o resolvido do outro (nos dois sentidos)', () => {
    const pc = recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, d('2026-12-20T10:00:00Z'));
    const celular = recordResult(emptyProgress(), 'd1-01', { correct: false, hintsUsed: 2 }, d('2026-12-20T11:00:00Z'));
    for (const m of [mergeProgress(pc, celular), mergeProgress(celular, pc)]) {
      expect(m.records['d1-01']).toEqual({
        caseId: 'd1-01', solved: true, solvedAt: '2026-12-20T10:00:00.000Z', hintsUsed: 2, wrongAttempts: 1,
        updatedAt: '2026-12-20T11:00:00.000Z', errosTolerados: 0, versaoRegra: 2,
      });
    }
  });
  it('dois acertos: fica a data de acerto mais antiga e o maior número de dicas e de erros', () => {
    const a = recordResult(recordResult(emptyProgress(), 'c', { correct: false, hintsUsed: 1 }, d('2026-12-20T08:00:00Z')),
      'c', { correct: true, hintsUsed: 1 }, d('2026-12-20T12:00:00Z'));
    const b = recordResult(emptyProgress(), 'c', { correct: true, hintsUsed: 0 }, d('2026-12-20T09:00:00Z'));
    const ab = mergeProgress(a, b), ba = mergeProgress(b, a);
    expect(ab).toEqual(ba);
    expect(ab.records.c).toMatchObject({ solved: true, solvedAt: '2026-12-20T09:00:00.000Z', hintsUsed: 1, wrongAttempts: 1, updatedAt: '2026-12-20T12:00:00.000Z' });
  });
  it('a mescla é idempotente', () => {
    const a = recordResult(emptyProgress(), 'c', { correct: true, hintsUsed: 1 }, d('2026-12-20T10:00:00Z'));
    const b = recordResult(emptyProgress(), 'c', { correct: false, hintsUsed: 0 }, d('2026-12-20T11:00:00Z'));
    const m = mergeProgress(a, b);
    expect(mergeProgress(m, m)).toEqual(m);
    expect(mergeProgress(m, b)).toEqual(m);
    expect(mergeProgress(a, a)).toEqual(a);
  });
});

import { stars, type CaseRecord } from '../src/progress/model';

describe('regra nova de estrelas e domínio na sincronização', () => {
  const rec = (over: Partial<CaseRecord>): CaseRecord => ({ caseId: 'c', solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z', ...over });
  const comRec = (r: CaseRecord) => ({ ...emptyProgress(), records: { c: r } });
  it('revelado e chute de um lado resolvido valem no resultado (nos dois sentidos)', () => {
    const a = comRec(rec({ errosTolerados: 0, revelado: true, wrongAttempts: 2 }));
    const b = comRec(rec({ errosTolerados: 0, chute: true, updatedAt: '2026-12-20T11:00:00.000Z' }));
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a));
    expect(mergeProgress(a, b).records.c).toMatchObject({ revelado: true, chute: true, errosTolerados: 0, wrongAttempts: 2 });
  });
  it('tolerância: vale a do lado resolvido (nada regride); mescla idempotente', () => {
    const a = comRec(rec({ errosTolerados: 2 }));
    const b = comRec(rec({ errosTolerados: 0, solved: false, solvedAt: undefined }));
    const m = mergeProgress(a, b);
    expect(m.records.c.errosTolerados).toBe(2);
    expect(mergeProgress(b, a)).toEqual(m);
    expect(mergeProgress(m, m)).toEqual(m);
  });
  it('registro antigo resolvido continua congelado (estrelas e domínio não caem) ao mesclar com um aparelho novo', () => {
    const antigo = comRec(rec({ wrongAttempts: 3 }));
    const novo = comRec(rec({ solved: false, solvedAt: undefined, wrongAttempts: 5, errosTolerados: 0, updatedAt: '2026-12-21T10:00:00.000Z' }));
    for (const m of [mergeProgress(antigo, novo), mergeProgress(novo, antigo)]) {
      expect(m.records.c.errosTolerados).toBeUndefined();
      expect(m.records.c.solved).toBe(true);
      expect(stars(m.records.c)).toBe(3);
    }
  });
  it('revisão: a marca de armadilha viaja com o item', () => {
    let a = recordResult(emptyProgress(), 'c', { correct: false, hintsUsed: 0, confianca: 2 }, d('2026-12-20T10:00:00Z'));
    a = { ...a, records: {} };
    expect(mergeProgress(a, emptyProgress()).reviews.c.armadilha).toBe(true);
  });
});

import { apagarHistoria, salvarHistoria } from '../src/progress/model';

describe('histórias STAR na sincronização', () => {
  const h = { id: 'h1', titulo: 'Hackathon', tema: 'hackathon', situacao: 'S', tarefa: 'T', acao: 'A', resultado: 'R', palavrasChave: ['equipe'] };
  const t = (s: string) => new Date(`2026-12-2${s}T10:00:00Z`);
  it('linhas hist:<id> ida e volta', () => {
    let p = salvarHistoria(emptyProgress(), h, t('1'));
    p = apagarHistoria(salvarHistoria(p, { ...h, id: 'h2' }, t('1')), 'h2', t('2'));
    const rows = toRows(p, 'u1');
    expect(rows.map((r) => r.item_id).sort()).toEqual(['hist:h1', 'hist:h2']);
    expect(rows.find((r) => r.item_id === 'hist:h2')?.updated_at).toBe('2026-12-22T10:00:00.000Z');
    expect(fromRows(rows)).toEqual(p);
  });
  it('a versão mais recente vence, nos dois sentidos', () => {
    const a = salvarHistoria(emptyProgress(), h, t('1'));
    const b = salvarHistoria(emptyProgress(), { ...h, resultado: 'R editado' }, t('2'));
    expect(mergeProgress(a, b).historias.h1.resultado).toBe('R editado');
    expect(mergeProgress(b, a)).toEqual(mergeProgress(a, b));
  });
  it('apagada não volta quando a versão apagada é a mais recente', () => {
    const celular = salvarHistoria(emptyProgress(), h, t('1'));
    const pc = apagarHistoria(celular, 'h1', t('3'));
    const celularEditou = salvarHistoria(celular, { ...h, acao: 'A2' }, t('2'));
    for (const m of [mergeProgress(celularEditou, pc), mergeProgress(pc, celularEditou)]) {
      expect(m.historias.h1.apagada).toBe(true);
    }
    // e o aparelho desatualizado não a ressuscita depois de mesclar
    const m = mergeProgress(celularEditou, pc);
    expect(salvarHistoria(m, { ...h, acao: 'A3' }, t('4')).historias.h1.apagada).toBe(true);
  });
  it('edição mais recente que a apagada vence (regra única: mais recente)', () => {
    const a = apagarHistoria(salvarHistoria(emptyProgress(), h, t('1')), 'h1', t('2'));
    const b = salvarHistoria(emptyProgress(), { ...h, acao: 'A tardia' }, t('3'));
    expect(mergeProgress(a, b).historias.h1).toMatchObject({ acao: 'A tardia' });
    expect(mergeProgress(a, b).historias.h1.apagada).toBeUndefined();
  });
  it('empate de data: apagada vence, nos dois sentidos; mescla idempotente', () => {
    const a = apagarHistoria(salvarHistoria(emptyProgress(), h, t('1')), 'h1', t('2'));
    const b = salvarHistoria(emptyProgress(), { ...h, acao: 'mesmo instante' }, t('2'));
    expect(mergeProgress(a, b).historias.h1.apagada).toBe(true);
    expect(mergeProgress(b, a).historias.h1.apagada).toBe(true);
    const m = mergeProgress(a, b);
    expect(mergeProgress(m, m)).toEqual(m);
  });
  it('empate de data entre duas edições: resultado igual nos dois sentidos', () => {
    const a = salvarHistoria(emptyProgress(), { ...h, acao: 'x' }, t('2'));
    const b = salvarHistoria(emptyProgress(), { ...h, acao: 'y' }, t('2'));
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a));
  });
  it('histórias de aparelhos diferentes somam e não mexem nas outras regras', () => {
    const a = recordResult(salvarHistoria(emptyProgress(), h, t('1')), 'c1', { correct: true, hintsUsed: 0 }, t('1'));
    const b = salvarHistoria(emptyProgress(), { ...h, id: 'h2' }, t('1'));
    const m = mergeProgress(a, b);
    expect(Object.keys(m.historias).sort()).toEqual(['h1', 'h2']);
    expect(m.records.c1.solved).toBe(true);
  });
  it('progresso salvo antes das histórias carrega (local e nuvem)', () => {
    const s = new MemStorage();
    s.setItem(STORAGE_KEY, JSON.stringify({ records: {}, reviews: {}, placement: null, events: [] }));
    expect(loadLocal(s).historias).toEqual({});
    const antigo = { records: {}, reviews: {}, placement: null, events: [] } as unknown as Parameters<typeof mergeProgress>[0];
    expect(mergeProgress(antigo, salvarHistoria(emptyProgress(), h, t('1'))).historias.h1.titulo).toBe('Hackathon');
    expect(mergeProgress(antigo, antigo).historias).toEqual({});
  });
  it('histórias salvas voltam iguais do armazenamento local', () => {
    const s = new MemStorage();
    const p = apagarHistoria(salvarHistoria(salvarHistoria(emptyProgress(), h, t('1')), { ...h, id: 'h2' }, t('1')), 'h2', t('2'));
    saveLocal(p, s);
    expect(loadLocal(s)).toEqual(p);
  });
});

import { resolvidoLimpo } from '../src/progress/model';

describe('I-1: aparelho com a versão antiga não devolve um registro da regra nova para a regra antiga', () => {
  /** O que o mergeRecord da versão antiga (main) faz: só os campos antigos sobrevivem. */
  const mergeAntigo = (r: CaseRecord): CaseRecord => ({
    caseId: r.caseId, solved: r.solved, hintsUsed: r.hintsUsed, wrongAttempts: r.wrongAttempts,
    ...(r.solvedAt ? { solvedAt: r.solvedAt } : {}), updatedAt: r.updatedAt,
  });
  const comRec = (r: CaseRecord) => ({ ...emptyProgress(), records: { c: r } });

  it('resolução nova grava versaoRegra 2', () => {
    const p = recordResult(emptyProgress(), 'c', { correct: true, hintsUsed: 0 }, d('2026-12-25T10:00:00Z'));
    expect(p.records.c.versaoRegra).toBe(2);
  });

  it('revelado no computador, ida e volta pelo celular antigo: continua 1 ★ e não limpo', () => {
    let pc = recordResult(emptyProgress(), 'c', { correct: false, hintsUsed: 0 }, d('2026-12-25T10:00:00Z'));
    pc = recordResult(pc, 'c', { correct: false, hintsUsed: 0, revelado: true }, d('2026-12-25T10:01:00Z'));
    expect(stars(pc.records.c)).toBe(1);
    // o celular antigo junta e devolve só os campos antigos
    const remoto = comRec(mergeAntigo(pc.records.c));
    for (const m of [mergeProgress(pc, remoto), mergeProgress(remoto, pc)]) {
      expect(m.records.c).toMatchObject({ revelado: true, versaoRegra: 2, errosTolerados: 0 });
      expect(stars(m.records.c)).toBe(1);
      expect(resolvidoLimpo(m.records.c)).toBe(false);
      expect(mergeProgress(m, m)).toEqual(m);
      expect(mergeProgress(m, remoto)).toEqual(m);
    }
  });

  it('chute também sobrevive à ida e volta', () => {
    const pc = recordResult(emptyProgress(), 'c', { correct: true, hintsUsed: 0, confianca: 0 }, d('2026-12-25T10:00:00Z'));
    const m = mergeProgress(pc, comRec(mergeAntigo(pc.records.c)));
    expect(m.records.c.chute).toBe(true);
    expect(resolvidoLimpo(m.records.c)).toBe(false);
  });

  it('versaoRegra: vale a maior; comutativo e idempotente', () => {
    const rec = (over: Partial<CaseRecord>): CaseRecord => ({ caseId: 'c', solved: true, hintsUsed: 0, wrongAttempts: 1, solvedAt: '2026-12-25T10:00:00.000Z', updatedAt: '2026-12-25T10:00:00.000Z', ...over });
    const a = comRec(rec({ versaoRegra: 2, errosTolerados: 2 }));
    const b = comRec(rec({ versaoRegra: 3, errosTolerados: 0, updatedAt: '2026-12-25T11:00:00.000Z' }));
    const m = mergeProgress(a, b);
    expect(m).toEqual(mergeProgress(b, a));
    expect(m.records.c).toMatchObject({ versaoRegra: 3, errosTolerados: 2 }); // os dois resolvidos: a maior
    expect(mergeProgress(m, m)).toEqual(m);
    expect(mergeProgress(m, a)).toEqual(m);
  });

  it('só fica congelado quando nenhum lado resolvido tem a regra nova', () => {
    const rec = (over: Partial<CaseRecord>): CaseRecord => ({ caseId: 'c', solved: true, hintsUsed: 0, wrongAttempts: 3, solvedAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z', ...over });
    const m = mergeProgress(comRec(rec({})), comRec(rec({})));
    expect(m.records.c.errosTolerados).toBeUndefined();
    expect(m.records.c.versaoRegra).toBeUndefined();
    expect(stars(m.records.c)).toBe(3);
  });
});

describe('promoções vistas na sincronização', () => {
  it('promoções vistas se juntam por união no merge e nas linhas da nuvem', () => {
    const base = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T10:00:00Z'));
    const a = { ...base, promocoesVistas: ['promocao-2'] };
    const b = { ...emptyProgress(), promocoesVistas: ['promocao-1', 'promocao-2'] };
    const m = mergeProgress(a, b);
    expect(m.promocoesVistas).toEqual(['promocao-1', 'promocao-2']);
    expect(mergeProgress(b, a)).toEqual(m);
    expect(mergeProgress(m, m)).toEqual(m);
    expect(mergeProgress(a, emptyProgress()).promocoesVistas).toEqual(['promocao-2']);
    // nuvem: ida e volta
    const rows = toRows(m, 'u1');
    const linha = rows.find((r) => r.item_id === 'promocoes');
    expect(linha).toEqual({ user_id: 'u1', item_id: 'promocoes', data: ['promocao-1', 'promocao-2'], updated_at: '1970-01-01T00:00:00.000Z' });
    expect(fromRows(rows)).toEqual(m);
    // a nuvem só com uma promoção e o local com outra: o pull junta as duas
    const nuvem = fromRows(toRows({ ...emptyProgress(), promocoesVistas: ['promocao-1'] }, 'u1'));
    expect(mergeProgress(a, nuvem).promocoesVistas).toEqual(['promocao-1', 'promocao-2']);
  });
  it('mergeProgress sem promoções vistas não cria o campo', () => {
    const a = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T10:00:00Z'));
    const m = mergeProgress(a, emptyProgress());
    expect('promocoesVistas' in m).toBe(false);
    expect(toRows(m, 'u1').some((r) => r.item_id === 'promocoes')).toBe(false);
    expect('promocoesVistas' in fromRows(toRows(m, 'u1'))).toBe(false);
  });
  it('linha de promoções que não é lista de textos é ignorada', () => {
    expect('promocoesVistas' in fromRows([{ item_id: 'promocoes', data: 'x' }])).toBe(false);
    expect('promocoesVistas' in fromRows([{ item_id: 'promocoes', data: ['promocao-1', 3] }])).toBe(false);
  });
});
