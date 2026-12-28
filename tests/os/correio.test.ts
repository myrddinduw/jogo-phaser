import { describe, expect, it } from 'vitest';
import { allCases, casesOfDistrict } from '../../src/content';
import { AREAS } from '../../src/content/schema';
import { emptyProgress, withPlacement, type Progress } from '../../src/progress/model';
import {
  buscarEmails, contagens, emailsDoCorreio, filtrarPasta, leituraDoCaso, primeiraFrase, ROTULO_AREA, type Email,
} from '../../src/os/correio/caixa';
import { chamadosDoCorreio } from '../../src/os/correio/chamados';
import { parseMissao } from '../../src/content/schema';
import { recordResult } from '../../src/progress/model';

const cases = allCases();
const hoje = '2026-12-26';
const agora = new Date('2026-12-26T12:00:00Z');
const conceitosDe = (n: number) => [...new Set(casesOfDistrict(n).flatMap((c) => c.conceitos))];
const resolver = (p: Progress, id: string, hintsUsed = 0): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed, wrongAttempts: 0, solvedAt: agora.toISOString(), updatedAt: agora.toISOString() } },
});
const d2Aberto = (): Progress => resolver(withPlacement(emptyProgress(), conceitosDe(1), agora), 'd1-15');

describe('Correio interno', () => {
  it('sem progresso: 17 e-mails novos do andar 1 e o chefe do andar 2 lacrado com o que falta', () => {
    const emails = emailsDoCorreio(emptyProgress(), cases, hoje);
    const andar1 = emails.filter((e) => e.andar === 1);
    expect(andar1).toHaveLength(17);
    expect(andar1.every((e) => e.estado === 'novo' && e.estrelas === 0 && e.comoAbrir === null)).toBe(true);
    expect(andar1.map((e) => e.caseId)).toEqual(casesOfDistrict(1).map((c) => c.id));
    expect(andar1[0]).toMatchObject({ remetente: 'Atendimento', assunto: casesOfDistrict(1)[0].titulo });
    expect(emails).toHaveLength(18);
    const lacrado = emails[17];
    expect(lacrado).toMatchObject({ caseId: 'd2-18', andar: 2, estado: 'trancado', chefe: true });
    expect(lacrado.comoAbrir).toMatch(/^Para abrir a Tesouraria: domine os \d+ conceitos da Agência Central \(0\/\d+\) e resolva 🎯/);
  });

  it('com o D2 aberto: e-mails do andar 2 entram e o lacrado passa a ser o chefe do andar 3', () => {
    const emails = emailsDoCorreio(d2Aberto(), cases, hoje);
    expect(emails.filter((e) => e.andar === 2)).toHaveLength(18);
    expect(emails.filter((e) => e.andar === 2).every((e) => e.estado === 'novo')).toBe(true);
    const lacrados = emails.filter((e) => e.estado === 'trancado');
    expect(lacrados.map((e) => e.caseId)).toEqual(['d3-18']);
    expect(emails.some((e) => e.andar > 3)).toBe(false);
    expect(emails.find((e) => e.caseId === 'd1-15')?.estado).toBe('resolvido');
    // ordem andar → ordem
    const chaves = emails.map((e) => e.andar * 1000 + e.ordem);
    expect(chaves).toEqual([...chaves].sort((a, b) => a - b));
  });

  it('resolvido mostra as estrelas e sai da entrada; revisão vencida vai para Para revisar hoje', () => {
    let p = resolver(resolver(emptyProgress(), 'd1-01'), 'd1-02', 1);
    p = { ...p, reviews: { 'd1-02': { caseId: 'd1-02', step: 1, due: hoje, updatedAt: agora.toISOString() },
      'd1-01': { caseId: 'd1-01', step: 1, due: '2026-12-30', updatedAt: agora.toISOString() } } };
    const emails = emailsDoCorreio(p, cases, hoje);
    const e1 = emails.find((e) => e.caseId === 'd1-01')!;
    const e2 = emails.find((e) => e.caseId === 'd1-02')!;
    expect(e1).toMatchObject({ estado: 'resolvido', estrelas: 3 });
    expect(e2).toMatchObject({ estado: 'revisar', estrelas: 2 });
    const entrada = filtrarPasta(emails, { tipo: 'entrada' }).map((e) => e.caseId);
    expect(entrada).not.toContain('d1-01');
    expect(entrada).toContain('d1-02');
    expect(entrada).toContain('d2-18');
    expect(filtrarPasta(emails, { tipo: 'revisar' }).map((e) => e.caseId)).toEqual(['d1-02']);
    expect(filtrarPasta(emails, { tipo: 'resolvidos' }).map((e) => e.caseId)).toEqual(['d1-01', 'd1-02']);
    expect(filtrarPasta(emails, { tipo: 'andar', andar: 2 }).map((e) => e.caseId)).toEqual(['d2-18']);
  });

  it('contagens por andar batem com a lista', () => {
    const p = resolver(resolver(d2Aberto(), 'd1-03'), 'd2-01');
    const emails = emailsDoCorreio(p, cases, hoje);
    const c = contagens(emails);
    expect(c.porAndar).toEqual({ 1: { resolvidos: 2, total: 17 }, 2: { resolvidos: 1, total: 18 }, 3: { resolvidos: 0, total: 1 } });
    expect(c.entrada).toBe(filtrarPasta(emails, { tipo: 'entrada' }).length);
    expect(c.entrada).toBe(36 - 3);
    expect(c.resolvidos).toBe(3);
    expect(c.revisar).toBe(0);
    const somaTotais = Object.values(c.porAndar).reduce((s, a) => s + a.total, 0);
    expect(somaTotais).toBe(emails.length);
  });

  it('busca acha por conceito e por remetente, sem acento', () => {
    const emails = emailsDoCorreio(d2Aberto(), cases, hoje);
    const transacoes = buscarEmails(emails, 'transacoes');
    expect(transacoes.length).toBeGreaterThan(0);
    expect(transacoes.every((e) => e.remetente === 'Transações')).toBe(true);
    expect(buscarEmails(emails, 'TRANSAÇÕES')).toEqual(transacoes);
    const porConceito = buscarEmails(emails, 'null-logica');
    expect(porConceito.length).toBeGreaterThan(0);
    expect(porConceito.every((e: Email) => e.conceitos.includes('null-logica'))).toBe(true);
    const titulo = emails[0].assunto;
    expect(buscarEmails(emails, titulo.toUpperCase()).map((e) => e.caseId)).toContain(emails[0].caseId);
    expect(buscarEmails(emails, '  ')).toEqual(emails);
  });

  it('ROTULO_AREA cobre todas as AREAS', () => {
    expect(Object.keys(ROTULO_AREA).sort()).toEqual([...AREAS].sort());
    expect(ROTULO_AREA.atendimento).toBe('Atendimento');
    expect(ROTULO_AREA.transacoes).toBe('Transações');
    for (const a of AREAS) expect(ROTULO_AREA[a]).toMatch(/^[A-ZÁÉÍÓÚ]/);
  });

  it('primeiraFrase corta na primeira frase e limita a 140 caracteres com reticências', () => {
    expect(primeiraFrase('Primeiro dia na Agência. A gerente pediu algo.')).toBe('Primeiro dia na Agência.');
    expect(primeiraFrase('Quem pagou? Ninguém sabe.')).toBe('Quem pagou?');
    expect(primeiraFrase('  O valor é R$ 1.203,50 no total. Depois.  ')).toBe('O valor é R$ 1.203,50 no total.');
    expect(primeiraFrase('linha um\nlinha dois. fim')).toBe('linha um linha dois.');
    const longa = 'a'.repeat(200);
    const r = primeiraFrase(longa);
    expect(r).toHaveLength(140);
    expect(r.endsWith('…')).toBe(true);
    expect(primeiraFrase('Sem ponto final')).toBe('Sem ponto final');
  });

  it('leituraDoCaso: caso da caixa abre; lacrado e andar além do lacrado mostram o que falta; sem caso, nada', () => {
    const p = emptyProgress();
    const emails = emailsDoCorreio(p, cases, hoje);
    expect(leituraDoCaso(emails, undefined, p, cases)).toEqual({ tipo: 'nenhum' });
    expect(leituraDoCaso(emails, 'd1-03', p, cases)).toEqual({ tipo: 'caso', email: emails[2] });
    const lacrado = leituraDoCaso(emails, 'd2-18', p, cases);
    expect(lacrado).toMatchObject({ tipo: 'lacrado', texto: emails[17].comoAbrir });
    const alem = leituraDoCaso(emails, 'd3-02', p, cases);
    expect(alem.tipo).toBe('lacrado');
    expect(alem.tipo === 'lacrado' && alem.texto).toMatch(/^Para abrir a Câmara de Compensação/);
    expect(leituraDoCaso(emails, 'nao-existe', p, cases)).toEqual({ tipo: 'nenhum' });
  });
});

const yamlMissao = (id: string, ordem: number, ambiente: string) => `
id: ${id}
distrito: 0
ordem: ${ordem}
titulo: Missão ${ordem}
tipo: investigacao
conceitos: [select-colunas]
area: cadastro
remetente: Produtos · Pix
ambiente: ${ambiente}
chamado: CH-120${ordem}
historia: O painel de Pix caiu de madrugada. Ninguém sabe por quê.
pergunta: p
dicas: [d1, d2, d3]
explicacao: e
etapas:
  - pergunta: Quantos?
    consulta_oficial: SELECT 1
  - tipo: escolha
    pergunta: Q?
    opcoes: [a, b]
    resposta: 0
    explicacao: x
`;

describe('chamados do Portal no Correio', () => {
  const m2 = parseMissao(yamlMissao('m-02', 2, 'homologacao'), 'm-02.yaml');
  const m1 = parseMissao(yamlMissao('m-01', 1, 'producao'), 'm-01.yaml');

  it('chamados: vazio com missões trancadas; um por missão, com estado e estrelas', () => {
    expect(chamadosDoCorreio(emptyProgress(), [m2, m1], false)).toEqual([]);
    const p = recordResult(emptyProgress(), 'm-02', { correct: true, hintsUsed: 0, errosTolerados: 0 }, agora);
    const ch = chamadosDoCorreio(p, [m2, m1], true);
    expect(ch).toEqual([
      { missaoId: 'm-01', chamado: 'CH-1201', remetente: 'Produtos · Pix', ambiente: 'producao', assunto: 'Missão 1',
        previa: 'O painel de Pix caiu de madrugada.', estado: 'novo', estrelas: 0 },
      { missaoId: 'm-02', chamado: 'CH-1202', remetente: 'Produtos · Pix', ambiente: 'homologacao', assunto: 'Missão 2',
        previa: 'O painel de Pix caiu de madrugada.', estado: 'resolvido', estrelas: 3 },
    ]);
  });

  it('pasta chamados não lista e-mails de caso', () => {
    const emails = emailsDoCorreio(emptyProgress(), cases, hoje);
    expect(emails.length).toBeGreaterThan(0);
    expect(filtrarPasta(emails, { tipo: 'chamados' })).toEqual([]);
  });
});
