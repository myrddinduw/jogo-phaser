import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateAurora } from '../src/data/aurora';
import { calcularSeries, conteudoDoModulo } from '../src/paineis/calculo';
import { SERIES } from '../src/paineis/dadosPaineis';
import { PARES_AB } from '../src/observatorio/dadosAB';

/**
 * As séries dos Painéis ficam escritas em src/paineis/dadosPaineis.ts para o celular não gerar o banco. Este teste
 * confere cada número contra o gerador (semente 1). Mudou o gerador? Rode
 * `GERAR_PAINEIS=1 npx vitest run tests/paineisDados.test.ts` para reescrever o arquivo e confira a diferença.
 */
describe('Painéis: séries pré-calculadas do Banco Aurora (semente 1)', () => {
  const db1 = generateAurora(1);
  const calculadas = calcularSeries(db1);

  it.skipIf(!process.env.GERAR_PAINEIS)('reescreve src/paineis/dadosPaineis.ts', () => {
    writeFileSync('src/paineis/dadosPaineis.ts', conteudoDoModulo(calculadas));
  });

  it('o módulo guardado é igual ao calculado pelo gerador', () => {
    expect(SERIES).toEqual(calculadas);
  });

  it('é determinístico e muda com a semente', () => {
    expect(calcularSeries(generateAurora(1))).toEqual(calculadas);
    expect(calcularSeries(generateAurora(2))).not.toEqual(calculadas);
  });

  it('bate com números já conferidos em outras telas', () => {
    // Clientes: 300 cadastros, 6 duplicados (mesmo CPF e nome) → 294 clientes.
    const seg = calculadas.segmentos['contagem|segmento'];
    expect(seg.tipo === 'valores' && seg.valores.reduce((a, b) => a + b, 0)).toBe(294);
    // Ofertas por campanha: as mesmas contagens do Observatório (um cliente por campanha).
    const camp = calculadas['taxa-geral']['taxa|campanha'];
    if (camp.tipo !== 'valores') throw new Error('série de valores');
    for (const par of PARES_AB) for (const lado of [par.a, par.b]) {
      const i = camp.rotulos.indexOf(lado.nome);
      expect(camp.contagens[i], lado.nome).toBe(lado.ofertas);
      expect(camp.valores[i] * lado.ofertas, lado.nome).toBeCloseTo(lado.aceitas, 3);
    }
    const geral = calculadas['taxa-geral']['taxa|nenhuma'];
    expect(geral.tipo === 'valores' && geral.contagens[0]).toBe(1197);
    // Transações: 12 meses de 2024; o total do ano é a soma dos meses.
    const mes = calculadas.mensal['soma-valor|mes'];
    const canal = calculadas.mensal['soma-valor|canal'];
    if (mes.tipo !== 'valores' || canal.tipo !== 'valores') throw new Error('série de valores');
    expect(mes.rotulos).toHaveLength(12);
    expect(mes.contagens.reduce((a, b) => a + b, 0)).toBe(6005);
    expect(mes.valores.reduce((a, b) => a + b, 0)).toBeCloseTo(canal.valores.reduce((a, b) => a + b, 0), 1);
  });
});
