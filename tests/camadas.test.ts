import { describe, expect, it } from 'vitest';
import { CAMADAS, camadaDaTabela } from '../src/data/camadas';
import { generateAurora } from '../src/data/aurora';

describe('camadas de dados', () => {
  it('CAMADAS na ordem bruta, tratada, analítica e controle, com prefixo e medalhão', () => {
    expect(CAMADAS.map((c) => [c.id, c.prefixo, c.nome, c.medalhao])).toEqual([
      ['bruta', 'bruta_', 'Bruta', 'bronze'],
      ['tratada', 'tratada_', 'Tratada', 'prata'],
      ['analitica', 'analitica_', 'Analítica', 'ouro'],
      ['controle', 'controle_', 'Controle', null],
    ]);
    for (const c of CAMADAS) expect(c.resumo.trim().length).toBeGreaterThan(0);
  });

  it('resumos sem flexão de gênero (aparecem no Portal): nada de "pronta para"', () => {
    for (const c of CAMADAS) expect(c.resumo, c.id).not.toMatch(/\bpront[ao]s?\b/i);
    expect(CAMADAS.find((c) => c.id === 'analitica')!.resumo).toBe('Agregada para painel e relatório.');
  });

  it('camadaDaTabela pelo prefixo; tabela sem prefixo é null', () => {
    expect(camadaDaTabela('bruta_pix_carga')).toBe('bruta');
    expect(camadaDaTabela('tratada_parcelas')).toBe('tratada');
    expect(camadaDaTabela('analitica_pix_diario')).toBe('analitica');
    expect(camadaDaTabela('controle_cargas')).toBe('controle');
    expect(camadaDaTabela('clientes')).toBeNull();
    expect(camadaDaTabela('cartoes_transacoes')).toBeNull();
    expect(camadaDaTabela('bruta')).toBeNull();
    expect(camadaDaTabela('BRUTA_x')).toBeNull();
  });

  it('as 10 antigas não têm camada e toda tabela nova tem', () => {
    const db = generateAurora(1);
    expect(db).toHaveLength(19);
    for (const t of db.slice(0, 10)) expect(camadaDaTabela(t.name), t.name).toBeNull();
    for (const t of db.slice(10)) expect(camadaDaTabela(t.name), t.name).not.toBeNull();
  });
});
