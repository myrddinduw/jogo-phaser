import { describe, expect, it } from 'vitest';
import { allCases, allConceptCards, allMissoes, allRevisaoCodigo, placementOf } from '../src/content/index';
import { idDoComentario } from '../src/ui/revisaoCodigo/correcao';
import { casoDaEtapa } from '../src/ui/etapas';
import { allSelecaoCases, type Escolha, type EtapaIndicadores } from '../src/selecao/cases';
import { applyVariant, ordemDasOpcoes, posicaoExibida } from '../src/ui/logic';

/**
 * As respostas certas ficavam quase sempre na 1ª posição (`resposta: 0`). As telas embaralham as opções na exibição,
 * com semente fixa por item; aqui se confere, em cada conjunto, que nenhuma posição concentra mais da metade das
 * respostas DEPOIS do embaralhamento, que a ordem é estável e que muda entre itens.
 */
interface ItemEscolha { id: string; opcoes: string[]; resposta: number }

function confereConjunto(nome: string, itens: ItemEscolha[]) {
  describe(nome, () => {
    it('tem itens', () => expect(itens.length).toBeGreaterThan(0));
    it('no máximo 50% das respostas certas na mesma posição exibida', () => {
      const porPosicao = new Map<number, number>();
      for (const it of itens) {
        const pos = posicaoExibida(ordemDasOpcoes(it.id, it.opcoes), it.resposta);
        porPosicao.set(pos, (porPosicao.get(pos) ?? 0) + 1);
      }
      const max = Math.max(...porPosicao.values());
      expect(max, `${nome}: ${JSON.stringify([...porPosicao])}`).toBeLessThanOrEqual(Math.max(1, Math.floor(itens.length / 2)));
    });
    it('a ordem é uma permutação estável (a mesma a cada visita)', () => {
      for (const it of itens) {
        const a = ordemDasOpcoes(it.id, it.opcoes);
        expect([...a].sort((x, y) => x - y)).toEqual(it.opcoes.map((_, i) => i));
        expect(ordemDasOpcoes(it.id, [...it.opcoes])).toEqual(a);
      }
    });
    if (itens.length > 1) {
      it('a ordem muda entre itens', () => {
        const ordens = new Set(itens.map((it) => ordemDasOpcoes(it.id, it.opcoes).join(',')));
        expect(ordens.size).toBeGreaterThan(1);
      });
    }
  });
}

describe('embaralhamento das opções na exibição', () => {
  for (const d of [1, 2, 3]) {
    const p = placementOf(d);
    if (!p) continue;
    // achar-erro: as opções são as linhas da consulta, que não se embaralham.
    confereConjunto(`nivelamento do Distrito ${d}`, p.itens.filter((it) => it.tipo !== 'achar-erro'));
  }

  const cartoes = allConceptCards();
  for (const d of [...new Set(cartoes.map((c) => c.distrito))]) {
    confereConjunto(`lacunas dos cartões do Distrito ${d}`, cartoes.filter((c) => c.distrito === d)
      .map((c) => ({ id: c.id, opcoes: c.exemploLacuna.opcoes, resposta: c.exemploLacuna.resposta })));
  }

  const escolhas = allCases().filter((c) => c.tipo === 'prever-saida' || c.tipo === 'logica');
  for (const d of [...new Set(escolhas.map((c) => c.distrito))]) {
    const doDistrito = escolhas.filter((c) => c.distrito === d);
    confereConjunto(`casos de escolha do Distrito ${d}`, doDistrito.map((c) => ({ id: c.id, opcoes: c.opcoes!, resposta: c.resposta! })));
    confereConjunto(`variantes de revisão do Distrito ${d}`, doDistrito.flatMap((c) => c.variantes.map((_, k) => {
      const v = applyVariant(c, k + 1);
      return { id: v.id, opcoes: v.opcoes!, resposta: v.resposta! };
    })));
  }

  // Etapas de escolha das missões: a tela embaralha pelo id da etapa (`m-NN-eK`, de casoDaEtapa).
  confereConjunto('etapas de escolha das missões', allMissoes().flatMap((m) => (m.etapas ?? []).flatMap((e, i) => {
    if (e.tipo !== 'escolha') return [];
    const c = casoDaEtapa(m, i);
    return [{ id: c.id, opcoes: c.opcoes!, resposta: c.resposta! }];
  })));

  // Revisão de código (content/revisao): os comentários de cada linha com problema, embaralhados pelo id da linha.
  confereConjunto('comentários da revisão de código', allRevisaoCodigo().flatMap((c) => c.revisao!.linhas.map((l) => ({
    id: idDoComentario(c.id, l.linha), opcoes: l.opcoes, resposta: l.resposta,
  }))));

  const etapas = allSelecaoCases().flatMap((c) => c.etapas);
  const unicas = etapas.flatMap((e): Escolha[] => (e.tipo === 'pedido' || e.tipo === 'estrutura' ? [e] : e.tipo === 'grafico' ? e.itens : []));
  confereConjunto('cases: pedido, estrutura e gráfico', unicas.map((e) => ({ id: e.pergunta, opcoes: e.opcoes, resposta: e.resposta })));

  it('cases, indicadores: os essenciais não aparecem sempre nas mesmas posições', () => {
    const inds = etapas.filter((e): e is EtapaIndicadores => e.tipo === 'indicadores');
    expect(inds.length).toBeGreaterThan(0);
    const conjuntos = new Map<string, number>();
    const porPosicao = new Map<number, number>();
    for (const e of inds) {
      const ordem = ordemDasOpcoes(e.pergunta, e.opcoes);
      const pos = e.certos.map((k) => posicaoExibida(ordem, k)).sort((a, b) => a - b);
      conjuntos.set(pos.join(','), (conjuntos.get(pos.join(',')) ?? 0) + 1);
      for (const k of pos) porPosicao.set(k, (porPosicao.get(k) ?? 0) + 1);
    }
    expect(Math.max(...conjuntos.values())).toBeLessThanOrEqual(Math.floor(inds.length / 2));
    // nenhuma posição tem um essencial em todos os cases
    expect(Math.max(...porPosicao.values())).toBeLessThan(inds.length);
  });
});
