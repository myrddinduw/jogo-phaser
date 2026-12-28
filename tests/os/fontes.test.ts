import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

describe('fontes do AuroraOS', () => {
  it('as licenças OFL das duas fontes estão em public/licencas e citadas no CREDITS.md', () => {
    const creditos = ler('public/assets/CREDITS.md');
    for (const [arquivo, nome] of [['OFL-Inter.txt', 'Inter'], ['OFL-JetBrainsMono.txt', 'JetBrains Mono'], ['OFL-PixelifySans.txt', 'Pixelify Sans']]) {
      expect(existsSync(new URL(`../../public/licencas/${arquivo}`, import.meta.url))).toBe(true);
      const licenca = ler(`public/licencas/${arquivo}`);
      expect(licenca).toContain('SIL Open Font License');
      expect(licenca).toContain(nome);
      expect(creditos).toContain(`licencas/${arquivo}`);
      expect(creditos).toContain(nome);
    }
    expect(creditos).toContain('SIL Open Font License');
  });

  it('Pixelify Sans (títulos do Clássico) vem do próprio pacote, sem rede: woff2 em src/os/fontes e @font-face só dentro do AuroraOS', () => {
    const fontes = ler('src/os/fontes.ts');
    expect(fontes).toContain("'./fontes/pixelify.css'");
    const css = ler('src/os/fontes/pixelify.css');
    for (const peso of ['400', '700']) {
      const arq = `pixelify-sans-latin-${peso}-normal.woff2`;
      expect(css).toContain(`url('./${arq}')`);
      expect(css).toContain(`font-weight: ${peso}`);
      const bytes = readFileSync(new URL(`../../src/os/fontes/${arq}`, import.meta.url));
      expect(bytes.subarray(0, 4).toString('latin1')).toBe('wOF2');
    }
    expect(css).not.toMatch(/https?:/);
    expect(ler('src/os/os.css')).toContain("'Pixelify Sans'");
  });

  it('fontes.ts carrega Inter 400/600/700 e JetBrains Mono 400 do pacote, e o CSS desliga as ligaduras do código', () => {
    const fontes = ler('src/os/fontes.ts');
    for (const p of ['@fontsource/inter/400.css', '@fontsource/inter/600.css', '@fontsource/inter/700.css', '@fontsource/jetbrains-mono/400.css'])
      expect(fontes).toContain(`'${p}'`);
    const css = ler('src/os/os.css');
    expect(css).toContain('font-variant-ligatures: none');
    expect(css).toContain('.cm-content');
  });
});
