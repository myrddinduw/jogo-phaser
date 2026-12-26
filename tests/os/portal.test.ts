import { describe, expect, it } from 'vitest';
import { CAMADAS, camadaDaTabela } from '../../src/data/camadas';
import { auroraSchema } from '../../src/data/schema';
import { readFileSync } from 'node:fs';
import { CATALOGO, ROTULO_PEDIDO_PENDENTE, TEXTO_PEDIDO_PENDENTE, acessoDaTabela, catalogoPorCamada } from '../../src/os/portal/catalogo';
import { emptyProgress, type Progress } from '../../src/progress/model';

const comCamada = auroraSchema().filter((t) => camadaDaTabela(t.name) !== null);
const nomes = new Set(auroraSchema().map((t) => t.name));
const resolver = (p: Progress, id: string): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2,
    solvedAt: '2026-12-26T12:00:00Z', updatedAt: '2026-12-26T12:00:00Z' } },
});

describe('Portal de Dados: catálogo', () => {
  it('CATALOGO tem exatamente as tabelas com camada do Aurora', () => {
    expect(Object.keys(CATALOGO).sort()).toEqual(comCamada.map((t) => t.name).sort());
  });

  it('origem cita tabelas que existem; sensíveis são colunas da tabela', () => {
    for (const t of comCamada) {
      const e = CATALOGO[t.name];
      for (const o of e.origem) {
        expect(nomes.has(o), `${t.name} ← ${o}`).toBe(true);
        expect(o).not.toBe(t.name);
      }
      // Só a camada bruta pode chegar direto do sistema de origem, sem tabela antes dela.
      if (camadaDaTabela(t.name) !== 'bruta') expect(e.origem.length, t.name).toBeGreaterThan(0);
      const colunas = t.columns.map((c) => c.name);
      for (const s of e.sensiveis) expect(colunas, `${t.name}.${s}`).toContain(s);
    }
    expect(CATALOGO.tratada_clientes_contato).toMatchObject({ classificacao: 'confidencial', missao: 'm-01', sensiveis: ['cliente_id'] });
    expect(CATALOGO.analitica_pix_diario.origem).toContain('controle_cargas');
    expect(CATALOGO.tratada_parcelas.origem).toContain('cartoes_transacoes');
    for (const [nome, e] of Object.entries(CATALOGO)) {
      if (nome !== 'tratada_clientes_contato') expect(['publica', 'interna'], nome).toContain(e.classificacao);
    }
  });

  it('textos do catálogo sem algarismo e sem citar norma', () => {
    for (const [nome, e] of Object.entries(CATALOGO)) {
      for (const texto of [e.dono, e.atualizacao]) {
        expect(texto.trim(), nome).not.toBe('');
        expect(texto, nome).not.toMatch(/\d/);
        expect(texto, nome).not.toMatch(/LGPD|\blei\b|resolu[cç][aã]o|bacen|circular|artigo|\bart\./i);
      }
    }
  });

  it('catalogoPorCamada segue CAMADAS e não deixa tabela de fora', () => {
    const porCamada = catalogoPorCamada();
    expect(Object.keys(porCamada)).toEqual(CAMADAS.map((c) => c.id));
    const todas = Object.values(porCamada).flat();
    expect(todas.map((e) => e.tabela).sort()).toEqual(Object.keys(CATALOGO).sort());
    for (const [camada, lista] of Object.entries(porCamada)) {
      for (const e of lista) expect(e.camada).toBe(camada);
      // Dentro da camada, a ordem do gerador (auroraSchema).
      const ordem = comCamada.filter((t) => camadaDaTabela(t.name) === camada).map((t) => t.name);
      expect(lista.map((e) => e.tabela)).toEqual(ordem);
    }
  });

  it('acessoDaTabela: solicitar até resolver a missão do pedido, depois leitura; pública sempre leitura', () => {
    const porCamada = catalogoPorCamada();
    const todas = Object.values(porCamada).flat();
    const contato = todas.find((e) => e.tabela === 'tratada_clientes_contato')!;
    const vazio = emptyProgress();
    expect(acessoDaTabela(contato, vazio)).toBe('solicitar');
    expect(acessoDaTabela(contato, resolver(vazio, 'm-02'))).toBe('solicitar');
    expect(acessoDaTabela(contato, resolver(vazio, 'm-01'))).toBe('leitura');
    for (const e of todas.filter((x) => x.classificacao !== 'confidencial')) expect(acessoDaTabela(e, vazio), e.tabela).toBe('leitura');
    // Confidencial sem missão de pedido: leitura (o acesso é narrativa; o Servidor lê tudo).
    expect(acessoDaTabela({ ...contato, missao: undefined }, vazio)).toBe('leitura');
  });
});

describe('Portal de Dados: pedido de acesso pendente', () => {
  // No m-01 quem joga responde ao pedido de Marketing (não pede acesso): o botão leva ao pedido que espera resposta.
  it('o botão e o painel falam do pedido pendente, não de solicitar acesso', () => {
    expect(ROTULO_PEDIDO_PENDENTE).toBe('Ver pedido de acesso pendente');
    expect(TEXTO_PEDIDO_PENDENTE).toMatch(/Marketing/);
    expect(TEXTO_PEDIDO_PENDENTE).toMatch(/sua resposta/);
    const fonte = readFileSync(new URL('../../src/os/portal/Portal.tsx', import.meta.url), 'utf8');
    expect(fonte).not.toMatch(/Solicitar acesso/i);
    expect(fonte).toContain('ROTULO_PEDIDO_PENDENTE');
    expect(fonte).toContain('TEXTO_PEDIDO_PENDENTE');
  });
});
