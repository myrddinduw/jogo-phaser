import { describe, expect, it } from 'vitest';
import type { Historia, ProgressEvent, ReviewItem } from '../src/progress/model';
import type { CartaoTecnico, PerguntaComportamental } from '../src/selecao/entrevista';
import {
  LIMITE_RESPOSTA, criteriosIniciais, filaCartoes, guardarIdioma, guardarRascunho, lerIdioma, lerRascunho,
  limparRascunho, novoIdHistoria, perguntaDoDia, perguntasFeitasHoje, rascunhoVazio, rascunhoDeHistoria,
  separarPalavras, sementeDoDia, temNumero, todosMarcados, historiaDoRascunho, rascunhoPronto,
} from '../src/selecao/entrevistaUi';

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
class Quebrado {
  getItem(): string | null { throw new Error('bloqueado'); }
  setItem(): void { throw new Error('bloqueado'); }
  removeItem(): void { throw new Error('bloqueado'); }
}

const cartao = (id: string, area: CartaoTecnico['area'] = 'sql'): CartaoTecnico => ({
  id, area, pergunta: { pt: id, en: id }, resposta: { pt: 'r', en: 'r' }, exemplo: 'x', armadilha: 'a',
  fonte: { nome: 'f', url: 'https://x' }, conferido: true,
});
const rev = (caseId: string, due: string, extra: Partial<ReviewItem> = {}): ReviewItem => ({ caseId, step: 0, due, updatedAt: '2026-12-01T00:00:00Z', ...extra });

describe('fila de cartões técnicos', () => {
  const cartoes = [cartao('a'), cartao('b'), cartao('c', 'excel'), cartao('d'), cartao('e')];
  it('primeiro os vencidos (mais antigo primeiro), depois os novos, na ordem do arquivo', () => {
    const reviews = {
      'tec:d': rev('tec:d', '2026-12-20'),
      'tec:b': rev('tec:b', '2026-12-18'),
      'tec:a': rev('tec:a', '2026-12-25'), // ainda não venceu: fica de fora
    };
    expect(filaCartoes(cartoes, reviews, '2026-12-21').map((c) => c.id)).toEqual(['b', 'd', 'c', 'e']);
  });
  it('cartão terminado (done) não volta, nem como novo', () => {
    const reviews = { 'tec:a': rev('tec:a', '2026-12-01', { done: true }) };
    expect(filaCartoes(cartoes, reviews, '2026-12-21').map((c) => c.id)).toEqual(['b', 'c', 'd', 'e']);
  });
  it('filtra por área e ignora revisões que não são de cartão técnico', () => {
    const reviews = { 'd1-01': rev('d1-01', '2026-12-01'), 'tec:c': rev('tec:c', '2026-12-21') };
    expect(filaCartoes(cartoes, reviews, '2026-12-21', 'excel').map((c) => c.id)).toEqual(['c']);
    expect(filaCartoes(cartoes, reviews, '2026-12-21', 'python')).toEqual([]);
  });
  it('revisão de cartão que não existe mais é ignorada', () => {
    const reviews = { 'tec:sumiu': rev('tec:sumiu', '2026-12-01') };
    expect(filaCartoes(cartoes, reviews, '2026-12-21')).toHaveLength(5);
  });
});

describe('autoavaliação da resposta', () => {
  it('critério do tempo vem do cronômetro (até 2 min)', () => {
    expect(LIMITE_RESPOSTA).toBe(120);
    expect(criteriosIniciais(95)).toEqual({ numero: false, tempo: true, respondeu: false });
    expect(criteriosIniciais(120).tempo).toBe(true);
    expect(criteriosIniciais(121).tempo).toBe(false);
  });
  it('correto só com todos os critérios marcados', () => {
    expect(todosMarcados({ numero: true, tempo: true, respondeu: true })).toBe(true);
    expect(todosMarcados({ numero: true, tempo: false, respondeu: true })).toBe(false);
  });
  it('reconhece número no resultado', () => {
    expect(temNumero('reduzi o tempo em 30%')).toBe(true);
    expect(temNumero('de duas horas para 20 minutos')).toBe(true);
    expect(temNumero('melhorou bastante')).toBe(false);
  });
});

describe('pergunta do dia', () => {
  const ev = (caseId: string, at: string, modo: ProgressEvent['modo'] = 'entrevista'): ProgressEvent =>
    ({ at, caseId, tipo: 'comportamental', conceitos: [], modo, correto: true, dicas: 0, segundos: 60 });
  const perguntas: PerguntaComportamental[] = ['p1', 'p2', 'p3', 'p4'].map((id) => ({ id, pt: id, en: id, temas: [], dica: '' }));

  it('perguntas feitas hoje: só modo entrevista, sem cartões técnicos, no dia local', () => {
    const hoje = new Date(2026, 11, 21, 15, 0);
    const events = [
      ev('p1', new Date(2026, 11, 21, 9, 0).toISOString()),
      ev('tec:sql-x', new Date(2026, 11, 21, 9, 5).toISOString()),
      ev('p2', new Date(2026, 11, 20, 23, 0).toISOString()),
      ev('p3', new Date(2026, 11, 21, 10, 0).toISOString(), 'caso'),
    ];
    expect([...perguntasFeitasHoje(events, hoje)]).toEqual(['p1']);
  });
  it('semente depende do dia e de quantas já saíram', () => {
    expect(sementeDoDia('2026-12-21', 0)).toBe(sementeDoDia('2026-12-21', 0));
    expect(sementeDoDia('2026-12-21', 0)).not.toBe(sementeDoDia('2026-12-22', 0));
    expect(sementeDoDia('2026-12-21', 0)).not.toBe(sementeDoDia('2026-12-21', 1));
  });
  it('não repete pergunta feita ou pulada no dia; é estável no mesmo dia', () => {
    const hoje = new Date(2026, 11, 21, 15, 0);
    const a = perguntaDoDia(hoje, [], [], perguntas);
    expect(perguntaDoDia(hoje, [], [], perguntas).id).toBe(a.id);
    const feito = [ev(a.id, new Date(2026, 11, 21, 9, 0).toISOString())];
    const b = perguntaDoDia(hoje, feito, [], perguntas);
    expect(b.id).not.toBe(a.id);
    const c = perguntaDoDia(hoje, feito, [b.id], perguntas);
    expect([a.id, b.id]).not.toContain(c.id);
  });
});

describe('histórias: id novo e rascunho', () => {
  const h = (id: string, apagada = false): Historia => ({
    id, titulo: 't', tema: 'x', situacao: '', tarefa: '', acao: '', resultado: '', palavrasChave: [], updatedAt: '2026-12-01T00:00:00Z', apagada,
  });
  it('id novo nunca reaproveita um id existente, nem apagado', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    const fixo = () => 0.5;
    const id = novoIdHistoria({}, now, fixo);
    expect(id).toMatch(/^h-[a-z0-9]+-[a-z0-9]+$/);
    const outro = novoIdHistoria({ [id]: h(id, true) }, now, fixo);
    expect(outro).not.toBe(id);
    expect(outro).toMatch(/^h-/);
  });
  it('separa palavras-chave por vírgula', () => {
    expect(separarPalavras(' SQL, Excel,, fechamento diário ,')).toEqual(['SQL', 'Excel', 'fechamento diário']);
    expect(separarPalavras('')).toEqual([]);
  });
  it('rascunho de nova história e de edição', () => {
    expect(rascunhoVazio('hackathon')).toEqual({ id: null, tema: 'hackathon', titulo: '', situacao: '', tarefa: '', acao: '', resultado: '', palavras: '' });
    const r = rascunhoDeHistoria({ ...h('h-1'), titulo: 'Meu', palavrasChave: ['a', 'b'] });
    expect(r).toMatchObject({ id: 'h-1', tema: 'x', titulo: 'Meu', palavras: 'a, b' });
  });
  it('rascunho pronto para salvar precisa de título e de pelo menos uma parte', () => {
    expect(rascunhoPronto(rascunhoVazio('x'))).toBe(false);
    expect(rascunhoPronto({ ...rascunhoVazio('x'), titulo: 'T' })).toBe(false);
    expect(rascunhoPronto({ ...rascunhoVazio('x'), titulo: 'T', acao: 'fiz' })).toBe(true);
    expect(rascunhoPronto({ ...rascunhoVazio('x'), titulo: '  ', acao: 'fiz' })).toBe(false);
  });
  it('história do rascunho usa o id dado e apara os textos', () => {
    const r = { ...rascunhoVazio('hackathon'), titulo: ' T ', acao: ' fiz ', palavras: 'a, b' };
    expect(historiaDoRascunho(r, 'h-9')).toEqual({
      id: 'h-9', titulo: 'T', tema: 'hackathon', situacao: '', tarefa: '', acao: 'fiz', resultado: '', palavrasChave: ['a', 'b'],
    });
  });
  it('rascunho sobrevive a recarregar (sessionStorage) e falha sem erro', () => {
    const s = new Mem();
    const r = { ...rascunhoVazio('x'), titulo: 'T' };
    guardarRascunho(r, s);
    expect(lerRascunho(s)).toEqual(r);
    limparRascunho(s);
    expect(lerRascunho(s)).toBeNull();
    s.setItem('detetive.entrevista.rascunho', '{quebrado');
    expect(lerRascunho(s)).toBeNull();
    s.setItem('detetive.entrevista.rascunho', JSON.stringify({ titulo: 3 }));
    expect(lerRascunho(s)).toBeNull();
    const q = new Quebrado();
    expect(() => guardarRascunho(r, q)).not.toThrow();
    expect(lerRascunho(q)).toBeNull();
    expect(() => limparRascunho(q)).not.toThrow();
    expect(lerRascunho(undefined)).toBeNull();
  });
});

describe('idioma', () => {
  it('lembra a preferência e cai em português sem armazenamento', () => {
    const s = new Mem();
    expect(lerIdioma(s)).toBe('pt');
    guardarIdioma('en', s);
    expect(lerIdioma(s)).toBe('en');
    s.setItem('detetive.entrevista.idioma', 'fr');
    expect(lerIdioma(s)).toBe('pt');
    expect(lerIdioma(new Quebrado())).toBe('pt');
    expect(() => guardarIdioma('en', new Quebrado())).not.toThrow();
  });
});

import { emptyProgress } from '../src/progress/model';
import { marcarCartao } from '../src/selecao/entrevistaUi';

describe('marcar cartão técnico', () => {
  const agora = new Date(2026, 11, 21, 10, 0);
  it('cartão novo entra na revisão e ganha evento modo entrevista com caseId tec:<id>', () => {
    const p = marcarCartao(emptyProgress(), 'sql-x', true, 12, agora);
    expect(p.reviews['tec:sql-x']).toMatchObject({ step: 0, due: '2026-12-22' });
    expect(p.events).toEqual([{ at: agora.toISOString(), caseId: 'tec:sql-x', tipo: 'cartao-tecnico', conceitos: [], modo: 'entrevista', correto: true, dicas: 0, segundos: 12 }]);
  });
  it('cartão vencido avança a revisão', () => {
    const base = { ...emptyProgress(), reviews: { 'tec:sql-x': rev('tec:sql-x', '2026-12-21') } };
    expect(marcarCartao(base, 'sql-x', true, 5, agora).reviews['tec:sql-x']).toMatchObject({ step: 1, due: '2026-12-24' });
  });
  it('estudar um cartão que ainda não venceu só grava o evento', () => {
    const base = { ...emptyProgress(), reviews: { 'tec:sql-x': rev('tec:sql-x', '2026-12-25') } };
    const p = marcarCartao(base, 'sql-x', false, 5, agora);
    expect(p.reviews['tec:sql-x']).toEqual(base.reviews['tec:sql-x']);
    expect(p.events).toHaveLength(1);
    expect(p.events[0].correto).toBe(false);
  });
});

describe('salvarRascunho (história apagada em outro aparelho)', () => {
  it('editar uma história cujo id já tem lápide salva com id novo e avisa', async () => {
    const { emptyProgress, salvarHistoria, apagarHistoria, historiasAtivas } = await import('../src/progress/model');
    const { salvarRascunho } = await import('../src/selecao/entrevistaUi');
    const agora = new Date('2026-12-21T12:00:00Z');
    let p = salvarHistoria(emptyProgress(), { id: 'h1', titulo: 'T', tema: 'hackathon', situacao: 's', tarefa: 't', acao: 'a', resultado: 'r', palavrasChave: [] }, new Date('2026-12-20T10:00:00Z'));
    const r = { ...rascunhoDeHistoria(p.historias.h1), titulo: 'Editado' };
    p = apagarHistoria(p, 'h1', new Date('2026-12-20T11:00:00Z')); // chegou pela sincronização
    const out = salvarRascunho(p, r, agora, () => 0);
    expect(out.id).not.toBe('h1');
    expect(out.progress.historias.h1.apagada).toBe(true);
    expect(historiasAtivas(out.progress).map((h) => [h.id, h.titulo])).toEqual([[out.id, 'Editado']]);
    expect(out.aviso).toMatch(/apagada/);
  });

  it('história nova ou editada normalmente: salva e avisa "História salva."', async () => {
    const { emptyProgress, historiasAtivas } = await import('../src/progress/model');
    const { salvarRascunho } = await import('../src/selecao/entrevistaUi');
    const agora = new Date('2026-12-21T12:00:00Z');
    const nova = salvarRascunho(emptyProgress(), { ...rascunhoVazio('hackathon'), titulo: 'A', acao: 'x' }, agora, () => 0);
    expect(nova.aviso).toBe('História salva.');
    const editada = salvarRascunho(nova.progress, { ...rascunhoDeHistoria(nova.progress.historias[nova.id]), titulo: 'B' }, agora);
    expect(editada.id).toBe(nova.id);
    expect(editada.aviso).toBe('História salva.');
    expect(historiasAtivas(editada.progress).map((h) => h.titulo)).toEqual(['B']);
  });
});
