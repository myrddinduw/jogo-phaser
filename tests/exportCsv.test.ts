import { describe, expect, it, vi } from 'vitest';
import { baixarTexto, copyCsv, csvFileName, downloadCsv } from '../src/ui/exportCsv';

describe('exportar CSV', () => {
  it('nome do arquivo com a data', () => {
    expect(csvFileName('2026-12-20')).toBe('detetive-historico-2026-12-20.csv');
  });

  it('baixar: cria um Blob com BOM (para o Excel), clica num <a download> e libera a URL', async () => {
    const a = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const doc = { createElement: vi.fn(() => a), body: { appendChild: vi.fn() } };
    let blob: Blob | undefined;
    const url = { createObjectURL: vi.fn((b: Blob) => { blob = b; return 'blob:x'; }), revokeObjectURL: vi.fn() };
    expect(downloadCsv('a,b\r\n1,2', 'h.csv', { doc, url })).toBe(true);
    expect(a.download).toBe('h.csv');
    expect(a.href).toBe('blob:x');
    expect(a.click).toHaveBeenCalled();
    expect(blob!.type).toContain('text/csv');
    expect(new Uint8Array(await blob!.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
    expect((await blob!.text()).replace(/^\uFEFF/, '')).toBe('a,b\r\n1,2');
  });

  it('baixar: devolve false se o navegador não deixa', () => {
    const doc = { createElement: () => { throw new Error('bloqueado'); }, body: { appendChild: () => {} } };
    expect(downloadCsv('x', 'h.csv', { doc, url: { createObjectURL: () => 'u', revokeObjectURL: () => {} } })).toBe(false);
  });

  it('copiar: sem BOM; false quando a área de transferência falha ou não existe', async () => {
    const writeText = vi.fn(async () => {});
    expect(await copyCsv('a,b', { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('a,b');
    expect(await copyCsv('a,b', { writeText: async () => { throw new Error('negado'); } })).toBe(false);
    expect(await copyCsv('a,b', undefined)).toBe(false);
  });
});

describe('baixar texto', () => {
  it('baixarTexto usa o tipo e o nome dados e devolve false se o navegador recusar', async () => {
    const a = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const doc = { createElement: vi.fn(() => a), body: { appendChild: vi.fn() } };
    let blob: Blob | undefined;
    const url = { createObjectURL: vi.fn((b: Blob) => { blob = b; return 'blob:y'; }), revokeObjectURL: vi.fn() };
    expect(baixarTexto('{"a":1}', 'p.json', 'application/json', { doc, url })).toBe(true);
    expect(a.download).toBe('p.json');
    expect(a.href).toBe('blob:y');
    expect(a.click).toHaveBeenCalled();
    expect(blob!.type).toContain('application/json');
    expect(await blob!.text()).toBe('{"a":1}');
    const recusa = { createElement: () => { throw new Error('bloqueado'); }, body: { appendChild: () => {} } };
    expect(baixarTexto('x', 'p.json', 'application/json', { doc: recusa, url })).toBe(false);
  });
});
