import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

interface Servidor {
  lerRegras(toml: string): { para: string; valores: Record<string, string> }[];
  cabecalhosDe(regras: { para: string; valores: Record<string, string> }[], caminho: string): Record<string, string>;
}
const srv = (): Servidor => require(path.join(raiz, 'scripts/servidor-netlify.cjs')) as Servidor;
const regras = () => srv().lerRegras(readFileSync(path.join(raiz, 'netlify.toml'), 'utf8'));
const diretivas = (csp: string) => new Map(csp.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
  const [nome, ...fontes] = d.split(/\s+/);
  return [nome, fontes] as const;
}));

describe('netlify.toml: cabeçalhos de segurança', () => {
  it('lerRegras entende [[headers]] com for e [headers.values]', () => {
    const r = srv().lerRegras('[build]\n  publish = "dist"\n\n[[headers]]\n  for = "/a/*"\n  [headers.values]\n    X-Um = "1"\n    X-Dois = "a; b"\n');
    expect(r).toEqual([{ para: '/a/*', valores: { 'X-Um': '1', 'X-Dois': 'a; b' } }]);
  });

  it('cabecalhosDe junta todas as regras que casam com o caminho', () => {
    const { cabecalhosDe } = srv();
    const rs: { para: string; valores: Record<string, string> }[] = [{ para: '/*', valores: { A: '1' } }, { para: '/assets/*', valores: { B: '2' } }];
    expect(cabecalhosDe(rs, '/')).toEqual({ A: '1' });
    expect(cabecalhosDe(rs, '/assets/x.js')).toEqual({ A: '1', B: '2' });
    expect(cabecalhosDe(rs, '/assetsx')).toEqual({ A: '1' });
  });

  it('todas as páginas: CSP, frame-ancestors/X-Frame-Options, nosniff e Referrer-Policy', () => {
    const h = srv().cabecalhosDe(regras(), '/');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    const d = diretivas(h['Content-Security-Policy']);
    expect(d.get('default-src')).toEqual(["'self'"]);
    // DuckDB-WASM: o .wasm compila no worker (wasm-unsafe-eval), o worker vem do próprio site; nada de unsafe-eval.
    expect(d.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(d.get('worker-src')).toEqual(["'self'", 'blob:']);
    // Supabase (opcional) é a única origem de rede fora do site.
    expect(d.get('connect-src')).toEqual(["'self'", 'blob:', 'data:', 'https://*.supabase.co']);
    expect(d.get('font-src')).toEqual(["'self'", 'data:']);
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'none'"]);
    expect(h['Content-Security-Policy']).not.toMatch(/'unsafe-eval'|\*(?!\.supabase\.co)/);
  });

  it('a CSP do site é a do app desktop mais o Supabase no connect-src', () => {
    const { CSP } = require(path.join(raiz, 'desktop/seguranca.cjs')) as { CSP: string };
    const site = diretivas(srv().cabecalhosDe(regras(), '/')['Content-Security-Policy']);
    const app = diretivas(CSP);
    expect([...site.keys()].sort()).toEqual([...app.keys()].sort());
    for (const [nome, fontes] of app) {
      if (nome === 'connect-src') expect(site.get(nome)).toEqual([...fontes, 'https://*.supabase.co']);
      else expect(site.get(nome)).toEqual(fontes);
    }
  });

  it('assets com hash seguem com cache longo e também levam a CSP', () => {
    const h = srv().cabecalhosDe(regras(), '/assets/index-abc.js');
    expect(h['Cache-Control']).toBe('public, max-age=31536000, immutable');
    expect(h['Content-Security-Policy']).toBeTruthy();
  });

  it('e2e: o smoke roda sobre o servidor com os cabeçalhos do netlify.toml e recusa violação de CSP', () => {
    const e2e = readFileSync(path.join(raiz, 'scripts/e2e.sh'), 'utf8');
    expect(e2e).toMatch(/servidor-netlify\.cjs/);
    const smoke = readFileSync(path.join(raiz, 'tests/e2e/smoke.cjs'), 'utf8');
    expect(smoke).toContain('Content Security Policy');
  });
});
