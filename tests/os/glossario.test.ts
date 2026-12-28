import { describe, expect, it } from 'vitest';
import { GLOSSARIO, buscarVerbetes } from '../../src/os/manual/glossario';

const PEDIDOS = [
  'D-1', 'Lote', 'Job', 'Reprocessar', 'Partição', 'Granularidade', 'Data-base (foto do mês)', 'Safra', 'Over90', 'Roll rate',
  'Dono do dado', 'Quarentena', 'Homologação e produção', 'Mudança com plano de volta (rollback)', 'Chamado', 'SLA',
];

describe('Manual: glossário do banco', () => {
  it('tem os verbetes pedidos, sem repetir, na ordem do trabalho', () => {
    expect(GLOSSARIO.map((v) => v.termo)).toEqual(PEDIDOS);
  });

  it('verbetes curtos: até duas frases e 220 caracteres', () => {
    for (const v of GLOSSARIO) {
      expect(v.definicao.length, v.termo).toBeLessThanOrEqual(220);
      expect(v.definicao.split(/[.!?](?:\s|$)/).filter((f) => f.trim()).length, v.termo).toBeLessThanOrEqual(2);
      expect(v.definicao.trim().endsWith('.'), v.termo).toBe(true);
    }
  });

  it('sem norma, sem algarismo (nem de artigo) e sem flexão de gênero para quem joga', () => {
    const norma = /\b(art\.|artigo|resolu[çc][ãa]o|circular|lei|norma|regulament|bacen|banco central)/i;
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|fica|é|foi)\s+(?:\w+\s+)?\w+[ao]\b|[a-zà-ú]o\(a\)|\b(?:pront|sozinh|obrigad|conectad|atent)[ao]s?\b/i;
    for (const v of GLOSSARIO) {
      expect(v.definicao.match(norma)?.[0] ?? '', v.termo).toBe('');
      expect(v.definicao.match(/\d/)?.[0] ?? '', v.termo).toBe('');
      expect(v.definicao.match(flexao)?.[0] ?? '', v.termo).toBe('');
    }
    expect(flexao.test('você está pronta')).toBe(true);
  });

  it('busca por termo e definição, sem acento e sem caixa', () => {
    expect(buscarVerbetes('particao').map((v) => v.termo)).toContain('Partição');
    expect(buscarVerbetes('ROLLBACK').map((v) => v.termo)).toContain('Mudança com plano de volta (rollback)');
    expect(buscarVerbetes('d-1').map((v) => v.termo)).toContain('D-1');
    expect(buscarVerbetes('  ')).toHaveLength(GLOSSARIO.length);
    expect(buscarVerbetes('xyzzy-nada')).toHaveLength(0);
  });
});
