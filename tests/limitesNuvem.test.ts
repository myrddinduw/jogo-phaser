import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { emptyProgress, recordReflection, salvarHistoria, type CaseRecord, type Progress, type ProgressEvent, type ReviewItem } from '../src/progress/model';
import { eventsToRows, toRows } from '../src/progress/sync';
import {
  cortar, LIMITE_BYTES_EVENTO, LIMITE_BYTES_PROGRESSO, LIMITE_LINHAS_PROGRESSO, LIMITES_HISTORIA, MAX_REFLEXAO, tamanhoNoBanco,
} from '../src/progress/limites';
import { allCases, allConceptCards, allExpressa, allMissoes } from '../src/content';
import { salvarResumo } from '../src/progress/resumos';
import { LIMITE_RESUMO } from '../src/ui/resumoGestao';
import { cartoesTecnicos } from '../src/selecao/entrevista';
import { CATEGORIAS } from '../src/aptidao/categorias';

const raiz = path.resolve(__dirname, '..');
const MIGRACAO = path.join(raiz, 'supabase/migrations/003_limites.sql');
const ISO = '2026-12-28T10:00:00.000Z';
// Pior caractere para o texto do jsonb no Postgres: controle vira \u0001 (6 bytes por unidade de UTF-16).
const pior = (n: number) => '\u0001'.repeat(n);

describe('tamanhoNoBanco imita octet_length(data::text) do jsonb no Postgres', () => {
  it('objeto e lista com espaço depois de ":" e ","', () => {
    expect(tamanhoNoBanco({ a: 1, b: [1, 2] })).toBe('{"a": 1, "b": [1, 2]}'.length);
    expect(tamanhoNoBanco([])).toBe(2);
    expect(tamanhoNoBanco({})).toBe(2);
    expect(tamanhoNoBanco({ x: null, y: true, z: false })).toBe('{"x": null, "y": true, "z": false}'.length);
  });
  it('texto em UTF-8, com os escapes do JSON', () => {
    expect(tamanhoNoBanco('ação')).toBe(2 + 6); // ç e ã têm 2 bytes
    expect(tamanhoNoBanco('a"b\\c\n\u0001')).toBe(2 + 'a\\"b\\\\c\\n\\u0001'.length);
    expect(tamanhoNoBanco('😀')).toBe(2 + 4);
  });
  it('campo undefined fica de fora, como no JSON enviado', () => {
    expect(tamanhoNoBanco({ a: 1, b: undefined })).toBe('{"a": 1}'.length);
  });
});

describe('cortar', () => {
  it('corta em n unidades sem partir um emoji (par substituto) ao meio', () => {
    expect(cortar('abc', 5)).toBe('abc');
    expect(cortar('abcdef', 3)).toBe('abc');
    expect(cortar('ab😀', 3)).toBe('ab');
    expect(cortar('ab😀c', 4)).toBe('ab😀');
  });
});

describe('o app nunca grava na nuvem item maior que o limite da migração 003', () => {
  it('salvarHistoria corta cada campo no limite (título, partes STAR, palavras-chave)', () => {
    const p = salvarHistoria(emptyProgress(), {
      id: 'h-1', titulo: 'T'.repeat(5000), tema: 'conflito', situacao: 'S'.repeat(9000), tarefa: 'x'.repeat(9000),
      acao: 'a'.repeat(9000), resultado: 'r'.repeat(9000), palavrasChave: Array.from({ length: 100 }, (_, i) => `${i}`.padEnd(200, 'k')),
    }, new Date(ISO));
    const h = p.historias['h-1'];
    expect(h.titulo).toHaveLength(LIMITES_HISTORIA.titulo);
    for (const k of ['situacao', 'tarefa', 'acao', 'resultado'] as const) expect(h[k]).toHaveLength(LIMITES_HISTORIA.parte);
    expect(h.palavrasChave).toHaveLength(LIMITES_HISTORIA.palavras);
    for (const k of h.palavrasChave) expect(k.length).toBeLessThanOrEqual(LIMITES_HISTORIA.palavra);
  });

  it('a maior história possível (tudo no limite, só caracteres de 6 bytes) cabe com folga', () => {
    const p = salvarHistoria(emptyProgress(), {
      id: 'h-' + 'i'.repeat(40), titulo: pior(99999), tema: 'tema-' + 'x'.repeat(40), situacao: pior(99999), tarefa: pior(99999),
      acao: pior(99999), resultado: pior(99999), palavrasChave: Array.from({ length: 999 }, () => pior(999)),
    }, new Date(ISO));
    const [linha] = toRows(p, 'u1');
    const n = tamanhoNoBanco(linha.data);
    expect(n).toBeLessThan(LIMITE_BYTES_PROGRESSO * 0.9);
    // e uma história real, de tamanho comum, fica bem abaixo
    const comum = salvarHistoria(emptyProgress(), { id: 'h-2', titulo: 'Painel de vendas', tema: 'conflito', situacao: 'á'.repeat(600), tarefa: 'é'.repeat(300), acao: 'ç'.repeat(900), resultado: 'õ'.repeat(300), palavrasChave: ['SQL', 'Excel'] }, new Date(ISO));
    expect(tamanhoNoBanco(toRows(comum, 'u1')[0].data)).toBeLessThan(LIMITE_BYTES_PROGRESSO / 10);
  });

  it('registro, revisão, nivelamento com todos os conceitos e promoções cabem', () => {
    const rec: CaseRecord = { caseId: 'd3-18', solved: true, hintsUsed: 99, wrongAttempts: 999, solvedAt: ISO, updatedAt: ISO, errosTolerados: 99, revelado: true, chute: true, versaoRegra: 2, revisaoLimpaEm: ISO };
    const rev: ReviewItem = { caseId: 'apt:velocidade', step: 4, due: '2026-12-30', done: true, ultimaVariante: 9, revisadoEm: ISO, updatedAt: ISO, armadilha: true };
    const conceitos = allConceptCards().map((c) => c.id);
    const p: Progress = {
      ...emptyProgress(), records: { [rec.caseId]: rec }, reviews: { [rev.caseId]: rev },
      placement: { concepts: conceitos, updatedAt: ISO, desde: Object.fromEntries(conceitos.map((c) => [c, '2026-12-28'])) },
      promocoesVistas: Array.from({ length: 20 }, (_, i) => `promocao-${i}`),
    };
    for (const r of toRows(p, 'u1')) expect(tamanhoNoBanco(r.data), r.item_id).toBeLessThan(LIMITE_BYTES_PROGRESSO / 4);
  });

  it('resumo para a gestão: o maior possível cabe e o corte não parte um emoji ao meio', () => {
    const p = salvarResumo(emptyProgress(), 'd3-18', 'x' + pior(99999), new Date(ISO));
    const [linha] = toRows(p, 'u1');
    expect(linha.item_id).toBe('res:d3-18');
    expect(tamanhoNoBanco(linha.data)).toBeLessThan(LIMITE_BYTES_PROGRESSO / 10);
    const emoji = salvarResumo(emptyProgress(), 'd1-01', 'a'.repeat(LIMITE_RESUMO - 1) + '😀', new Date(ISO)).resumos!['d1-01'].texto;
    expect(emoji).toBe('a'.repeat(LIMITE_RESUMO - 1));
  });

  it('reflexão cortada em MAX_REFLEXAO e o maior evento possível cabe no limite dos eventos', () => {
    const conceitos = allConceptCards().map((c) => c.id).slice(0, 12);
    const acerto: ProgressEvent = {
      at: ISO, caseId: 'd3-18', tipo: 'investigacao', conceitos, modo: 'caso', correto: true, dicas: 3, segundos: 99999,
      confianca: 2, variante: 9, previsao: { faixa: 'mais de 1000', confianca: 2, linhas: 99999 },
    };
    const p = recordReflection(emptyProgress(), acerto, pior(99999), new Date(ISO));
    const ev = p.events[p.events.length - 1];
    expect(ev.reflexao).toHaveLength(MAX_REFLEXAO);
    const maior = { ...acerto, reflexao: ev.reflexao };
    expect(tamanhoNoBanco(eventsToRows([maior], 'u1')[0].data)).toBeLessThan(LIMITE_BYTES_EVENTO * 0.5);
  });

  it('item acima do limite (vindo de uma versão antiga ou de um arquivo importado) fica fora do envio, com aviso', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const grande = { id: 'h-9', titulo: 't', tema: 'x', situacao: 'a'.repeat(LIMITE_BYTES_PROGRESSO), tarefa: '', acao: '', resultado: '', palavrasChave: [], updatedAt: ISO };
    const ok = { ...grande, id: 'h-8', situacao: 'curta' };
    const rows = toRows({ ...emptyProgress(), historias: { 'h-9': grande, 'h-8': ok } }, 'u1');
    expect(rows.map((r) => r.item_id)).toEqual(['hist:h-8']);
    const ev: ProgressEvent = { at: ISO, caseId: 'd1-01', tipo: 'investigacao', conceitos: [], modo: 'reflexao', correto: true, dicas: 0, segundos: 0, reflexao: 'x'.repeat(LIMITE_BYTES_EVENTO) };
    expect(eventsToRows([ev, { ...ev, at: '2026-12-28T10:00:01.000Z', reflexao: 'curta' }], 'u1').map((r) => r.data.reflexao)).toEqual(['curta']);
    expect(aviso).toHaveBeenCalledTimes(2);
    aviso.mockRestore();
  });

  it('o conteúdo inteiro (registro e revisão de tudo) fica muito abaixo do limite de linhas por pessoa', () => {
    const itens = allCases().length + allMissoes().length + allExpressa().length + cartoesTecnicos().length + CATEGORIAS.length;
    // registro, revisão e resumo para a gestão de cada item, nivelamento e promoções; o resto fica para as histórias
    expect(itens * 3 + 2).toBeLessThan(LIMITE_LINHAS_PROGRESSO / 5);
  });
});

describe('supabase/migrations/003_limites.sql', () => {
  const sql = readFileSync(MIGRACAO, 'utf8');
  const semComentarios = sql.replace(/--[^\n]*/g, '');

  it('é a próxima migração e explica o que faz em comentário', () => {
    expect(readdirSync(path.dirname(MIGRACAO)).sort()).toEqual(['001_progresso.sql', '002_eventos.sql', '003_limites.sql']);
    expect(sql.split('\n')[0]).toMatch(/^-- /);
  });

  it('limite de tamanho de data nas duas tabelas, com os números de src/progress/limites.ts', () => {
    expect(semComentarios).toMatch(new RegExp(`alter table public\\.progresso\\s+add constraint progresso_data_tamanho\\s+check \\(octet_length\\(data::text\\) <= ${LIMITE_BYTES_PROGRESSO}\\) not valid;`));
    expect(semComentarios).toMatch(new RegExp(`alter table public\\.eventos\\s+add constraint eventos_data_tamanho\\s+check \\(octet_length\\(data::text\\) <= ${LIMITE_BYTES_EVENTO}\\) not valid;`));
  });

  it('limite de linhas por pessoa no progresso por gatilho de instrução (tabela de transição)', () => {
    expect(semComentarios).toMatch(/create or replace function public\.progresso_limite_linhas\(\)\s+returns trigger/);
    expect(semComentarios).toContain(`having count(*) > ${LIMITE_LINHAS_PROGRESSO}`);
    expect(semComentarios).toMatch(/set search_path = ''/);
    expect(semComentarios).toMatch(/create trigger progresso_limite_linhas\s+after insert on public\.progresso\s+referencing new table as novas\s+for each statement\s+execute function public\.progresso_limite_linhas\(\);/);
  });

  it('SQL bem formado: parênteses e aspas equilibrados, blocos $$ fechados, toda instrução termina em ;', () => {
    let nivel = 0;
    for (const ch of semComentarios.replace(/'[^']*'/g, "''")) {
      if (ch === '(') nivel++;
      if (ch === ')') nivel--;
      expect(nivel).toBeGreaterThanOrEqual(0);
    }
    expect(nivel).toBe(0);
    expect((semComentarios.match(/'/g) ?? []).length % 2).toBe(0);
    expect((semComentarios.match(/\$\$/g) ?? []).length % 2).toBe(0);
    expect(semComentarios.trim().endsWith(';')).toBe(true);
  });
});

describe('plano de 14 dias do modo Seleção na nuvem', () => {
  it('um plano bem maior que o real (30 dias × 6 itens longos; o real tem 14 × 4) cabe com folga e vai na linha "selecao"', () => {
    const dias: Record<string, string[]> = {};
    for (let d = 0; d < 30; d++) {
      const dia = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);
      dias[dia] = Array.from({ length: 6 }, (_, i) => `tec:${'x'.repeat(40)}-${i}`);
    }
    const p: Progress = { ...emptyProgress(), planoSelecao: { ligadoEm: ISO, dias, pausadoEm: ISO, retomadoEm: ISO } };
    expect(tamanhoNoBanco(p.planoSelecao)).toBeLessThan(LIMITE_BYTES_PROGRESSO / 2);
    const linha = toRows(p, 'u').find((r) => r.item_id === 'selecao');
    expect(linha?.data).toEqual(p.planoSelecao);
  });
});
