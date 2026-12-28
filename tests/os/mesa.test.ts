import { describe, expect, it } from 'vitest';
import { APPS, appsDaMesa } from '../../src/os/apps';
import { TIPOS_JANELA } from '../../src/os/janelas/tipos';

describe('ícones da mesa', () => {
  it('sem missões a mesa não mostra Portal, Pipeline e Servidor; com missões mostra, na ordem', () => {
    const base = ['correio', 'terminal', 'arquivos', 'manual', 'agenda', 'rh', 'predio', 'relatorio', 'perfil'];
    expect(appsDaMesa(false)).toEqual([...base, 'modelos', 'observatorio', 'caderno', 'paineis']);
    expect(appsDaMesa(true)).toEqual([...base, 'portal', 'pipeline', 'servidor', 'modelos', 'observatorio', 'caderno', 'paineis']);
    expect(appsDaMesa(true)).toEqual(TIPOS_JANELA.filter((t) => appsDaMesa(true).includes(t)));
    expect(TIPOS_JANELA.filter((t) => APPS[t].soComMissoes)).toEqual(['portal', 'pipeline', 'servidor']);
  });
  it('nivelamento e promocao nunca vão para a mesa', () => {
    for (const m of [false, true]) {
      expect(appsDaMesa(m)).not.toContain('nivelamento');
      expect(appsDaMesa(m)).not.toContain('promocao');
    }
  });
});
