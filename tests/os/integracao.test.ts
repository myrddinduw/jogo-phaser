import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allCases, allMissoes, casesOfDistrict } from '../../src/content';
import { TIPOS_JANELA } from '../../src/os/janelas/tipos';
import { concluirPromocao, promocaoPendente } from '../../src/progress/carreira';
import { emptyProgress, recordResult, reviewQueue, stars, withPlacement, type Progress } from '../../src/progress/model';
import { todaySession } from '../../src/progress/session';
import { CATALOGO } from '../../src/os/portal/catalogo';
import { codigoDeProgresso, importarProgresso } from '../../src/progress/transferencia';

const cases = allCases();
const conceitosAte = (n: number) => [...new Set(Array.from({ length: n }, (_, i) => casesOfDistrict(i + 1)).flat().flatMap((c) => c.conceitos))];
const resolver = (p: Progress, id: string, quando: Date): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2, solvedAt: quando.toISOString(), updatedAt: quando.toISOString() } },
});
function fontes(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const c = join(dir, n);
    return statSync(c).isDirectory() ? fontes(c) : /\.(ts|tsx)$/.test(n) ? [c] : [];
  });
}

describe('AuroraOS: integração', () => {
  it('todo TipoJanela tem src/os/apps/<tipo>.tsx e nada além', () => {
    const arquivos = readdirSync('src/os/apps').filter((n) => n.endsWith('.tsx')).map((n) => n.replace(/\.tsx$/, '')).sort();
    expect(arquivos).toEqual([...TIPOS_JANELA].sort());
  });

  it('promoções vistas sobrevivem a exportar e importar', async () => {
    const agora = new Date('2026-12-26T12:00:00Z');
    let p = withPlacement(emptyProgress(), conceitosAte(3), agora);
    for (const id of ['d1-15', 'd2-18', 'd3-18']) p = resolver(p, id, agora);
    expect(promocaoPendente(p, cases)).toBe('promocao-1');
    const vista = concluirPromocao(p, 'promocao-1', ['sql-count'], agora);
    expect(promocaoPendente(vista, cases)).toBeNull();
    const codigo = await codigoDeProgresso(vista, agora);
    const outroAparelho = await importarProgresso(emptyProgress(), codigo, agora);
    expect(outroAparelho.promocoesVistas).toEqual(['promocao-1']);
    expect(promocaoPendente(outroAparelho, cases)).toBeNull();
    expect(outroAparelho.reviews['tec:sql-count']).toBeDefined();
    // Importar o código antigo (sem a promoção vista) num aparelho que já a viu não a traz de volta.
    const antigo = await codigoDeProgresso(p, agora);
    const depois = await importarProgresso(vista, antigo, agora);
    expect(depois.promocoesVistas).toEqual(['promocao-1']);
    expect(promocaoPendente(depois, cases)).toBeNull();
  });

  it('missão resolvida sobrevive a exportar e importar e não vira revisão', async () => {
    const agora = new Date('2026-12-26T12:00:00Z');
    const hoje = '2026-12-26';
    let p = withPlacement(emptyProgress(), conceitosAte(3), agora);
    for (const id of ['d1-15', 'd2-18', 'd3-18']) p = resolver(p, id, agora);
    const missoes = allMissoes();
    expect(missoes.length).toBeGreaterThanOrEqual(2);
    // Uma resolvida com erro (que nos casos viraria revisão) e outra resolvida de primeira.
    p = recordResult(p, missoes[0].id, { correct: false, hintsUsed: 1, confianca: 2 }, agora);
    p = recordResult(p, missoes[0].id, { correct: true, hintsUsed: 1 }, agora);
    p = recordResult(p, missoes[1].id, { correct: true, hintsUsed: 0 }, agora);
    expect(stars(p.records[missoes[0].id])).toBeLessThan(3);
    expect(stars(p.records[missoes[1].id])).toBe(3);
    const codigo = await codigoDeProgresso(p, agora);
    const outro = await importarProgresso(emptyProgress(), codigo, agora);
    for (const m of missoes.slice(0, 2)) {
      expect(outro.records[m.id]?.solved, m.id).toBe(true);
      expect(stars(outro.records[m.id]), m.id).toBe(stars(p.records[m.id]));
    }
    // Recarregar com as missões resolvidas e importar de novo por cima: nada regride, nada vira revisão.
    const deNovo = await importarProgresso(outro, codigo, agora);
    for (const q of [outro, deNovo]) {
      expect(Object.keys(q.reviews).filter((id) => /^m-\d{2}$/.test(id))).toEqual([]);
      const futuro = '2027-06-01';
      for (const dia of [hoje, futuro]) {
        expect(reviewQueue(q, dia, false, cases).fila.filter((id) => id.startsWith('m-'))).toEqual([]);
        expect(todaySession(q, dia, false, cases).itens.filter((i) => i.caseId.startsWith('m-'))).toEqual([]);
      }
    }
  });

  it('todo link #/missao/<id> e toda missão citada pelas telas aponta para missão que existe', () => {
    const ids = new Set(allMissoes().map((m) => m.id));
    const citados = new Set<string>();
    for (const f of [...fontes('src'), ...fontes('content')]) {
      for (const m of readFileSync(f, 'utf8').matchAll(/#\/missao\/(m-\d{2})\b/g)) citados.add(m[1]);
    }
    for (const e of Object.values(CATALOGO)) if (e.missao) citados.add(e.missao);
    expect(citados.size).toBeGreaterThan(0);
    for (const id of citados) expect(ids.has(id), id).toBe(true);
  });

  it('nenhum arquivo de src/os importa src/map/CityMap, CityScene ou phaser', () => {
    const proibido = /from\s+['"](?:[^'"]*\/map\/(?:CityMap|CityScene|mapaJogo)[^'"]*|phaser)['"]|import\(\s*['"](?:[^'"]*\/map\/(?:CityMap|CityScene)[^'"]*|phaser)['"]/;
    const culpados = fontes('src/os').filter((f) => proibido.test(readFileSync(f, 'utf8')));
    expect(culpados).toEqual([]);
  });
});

import { execSync } from 'node:child_process';
describe('nomes de arquivo', () => {
  it('nenhum par de arquivos difere só por maiúsculas, nem sem a extensão (Windows não distingue)', () => {
    const arquivos = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
    const vistos = new Map<string, string>();
    const colisoes: string[] = [];
    for (const a of arquivos) {
      const chave = a.replace(/\.(tsx?|jsx?|cjs|mjs)$/, '').toLowerCase();
      const outro = vistos.get(chave);
      if (outro && outro !== a) colisoes.push(`${outro} × ${a}`);
      vistos.set(chave, a);
    }
    expect(colisoes).toEqual([]);
  });
});
