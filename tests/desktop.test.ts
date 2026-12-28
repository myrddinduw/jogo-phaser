import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parse } from 'yaml';

const raiz = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

interface Seguranca {
  CSP: string;
  MIME: Record<string, string>;
  caminhoSeguro(dist: string, url: string, host: string): string | null;
  linkExternoPermitido(url: string): boolean;
  permissaoPermitida(permissao: string): boolean;
}
interface Fuses { lerFuses(caminho: string): { versao: number; fio: string }; SENTINELA: string; INSPECT: number }
const carregar = (): Seguranca => require(path.join(raiz, 'desktop/seguranca.cjs')) as Seguranca;

describe('app desktop', () => {
  it('CSP do app: só self, wasm-unsafe-eval e nenhuma origem de rede', () => {
    const { CSP } = carregar();
    expect(CSP).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(CSP).toContain("connect-src 'self' blob: data:");
    expect(CSP).toContain("object-src 'none'");
    expect(CSP).not.toMatch(/https?:/);
  });

  it('caminhoSeguro serve index.html na raiz e arquivos de web/', () => {
    const { caminhoSeguro } = carregar();
    const dist = path.join(path.sep, 'app', 'web');
    expect(caminhoSeguro(dist, 'app://detetive/', 'detetive')).toBe(path.join(dist, 'index.html'));
    expect(caminhoSeguro(dist, 'app://detetive/assets/a.js?v=1#x', 'detetive')).toBe(path.join(dist, 'assets', 'a.js'));
  });

  it('caminhoSeguro recusa outro host, ../ codificado e caminho absoluto', () => {
    const { caminhoSeguro } = carregar();
    const dist = path.join(path.sep, 'app', 'web');
    expect(caminhoSeguro(dist, 'app://outro/x', 'detetive')).toBeNull();
    expect(caminhoSeguro(dist, 'app://detetive/%2e%2e/%2e%2e/etc/passwd', 'detetive')).toBeNull();
    expect(caminhoSeguro(dist, 'app://detetive/..%2f..%2fetc', 'detetive')).toBeNull();
    expect(caminhoSeguro(dist, 'app://detetive//etc/passwd', 'detetive')).toBeNull();
    expect(caminhoSeguro(dist, 'app://detetive/%2fetc%2fpasswd', 'detetive')).toBeNull();
    expect(caminhoSeguro(dist, 'app://detetive/..%5c..%5cetc', 'detetive')).toBeNull();
    expect(caminhoSeguro(dist, 'nao é url', 'detetive')).toBeNull();
  });

  it('só links https saem do app', () => {
    const { linkExternoPermitido } = carregar();
    expect(linkExternoPermitido('https://duckdb.org')).toBe(true);
    for (const u of ['http://x', 'file:///etc', 'javascript:alert(1)', 'app://detetive/', 'lixo']) {
      expect(linkExternoPermitido(u)).toBe(false);
    }
  });

  it('só a permissão de escrever na área de transferência é aceita', () => {
    const { permissaoPermitida } = carregar();
    expect(permissaoPermitida('clipboard-sanitized-write')).toBe(true);
    for (const p of ['media', 'notifications', 'geolocation', 'clipboard-read']) expect(permissaoPermitida(p)).toBe(false);
  });

  it('MIME cobre html, js, css, wasm e fontes', () => {
    const { MIME } = carregar();
    expect(MIME['.wasm']).toBe('application/wasm');
    expect(MIME['.html']).toMatch(/^text\/html/);
    expect(MIME['.js']).toMatch(/^text\/javascript/);
    expect(MIME['.woff2']).toBe('font/woff2');
  });

  it('package.json do desktop: versões do spike, alvos, fuses e sem publicar', () => {
    const pkg = JSON.parse(readFileSync(path.join(raiz, 'desktop/package.json'), 'utf8'));
    expect(pkg.main).toBe('main.cjs');
    expect(pkg.devDependencies).toEqual({ electron: '45.8.2', 'electron-builder': '26.18.0', playwright: '1.63.0' });
    expect(pkg.build.files).toEqual(['main.cjs', 'preload.cjs', 'seguranca.cjs', 'web/**', 'package.json']);
    expect(pkg.build.linux.target).toEqual(['AppImage', 'deb']);
    expect(pkg.build.win.target).toEqual(['nsis', 'zip']);
    expect(pkg.build.publish).toBeNull();
    expect(pkg.build.electronFuses).toEqual({
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableCookieEncryption: true,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true,
      enableNodeCliInspectArguments: false,
      grantFileProtocolExtraPrivileges: false,
    });
  });

  it('fuses.cjs lê o fio de fuses de um binário (sentinela, versão, tamanho, um byte por fuse)', () => {
    const { lerFuses, SENTINELA, INSPECT } = require(path.join(raiz, 'desktop/fuses.cjs')) as Fuses;
    const dir = mkdtempSync(path.join(tmpdir(), 'fuses-'));
    const bin = path.join(dir, 'electron');
    const fio = '01001110';
    writeFileSync(bin, Buffer.concat([Buffer.from('lixo\x00ELF'), Buffer.from(SENTINELA), Buffer.from([1, fio.length]), Buffer.from(fio), Buffer.from('resto')]));
    try {
      const f = lerFuses(bin);
      expect(f.versao).toBe(1);
      expect(f.fio).toBe(fio);
      expect(INSPECT).toBe(3);
      expect(f.fio[INSPECT]).toBe('0');
      writeFileSync(bin, 'sem sentinela');
      expect(() => lerFuses(bin)).toThrow(/sentinela/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fumaça: liga o inspect só numa cópia do pacote e confere que o original sai com ele desligado', () => {
    const fumaca = readFileSync(path.join(raiz, 'desktop/teste-fumaca.cjs'), 'utf8');
    expect(fumaca).toMatch(/require\('\.\/fuses\.cjs'\)/);
    expect(fumaca).toContain('copiaComInspect(');
    expect(fumaca).toMatch(/fio\[INSPECT\] === '0'/);
    const fuses = readFileSync(path.join(raiz, 'desktop/fuses.cjs'), 'utf8');
    expect(fuses).toContain('FuseV1Options.EnableNodeCliInspectArguments]: true');
    expect(fuses).toContain('cpSync');
  });

  it('fumaça: apagar a cópia no fim repete no Windows (DLL presa) e, se falhar, só avisa', () => {
    const fumaca = readFileSync(path.join(raiz, 'desktop/teste-fumaca.cjs'), 'utf8');
    expect(fumaca).toMatch(/maxRetries: \d+, retryDelay: \d+/);
    expect(fumaca).toMatch(/finally\(\(\) => \{\s*apagarPasta\(COPIA\)/);
    expect(fumaca).not.toMatch(/fs\.rmSync\((COPIA|PERFIL)/);
  });

  const exeLinux = path.join(raiz, 'desktop/release/linux-unpacked/detetive-de-dados');
  it.skipIf(!existsSync(exeLinux))('pacote Linux já gerado: o binário publicado tem o inspect desligado e os fuses do package.json', () => {
    const { lerFuses } = require(path.join(raiz, 'desktop/fuses.cjs')) as Fuses;
    const { fio } = lerFuses(exeLinux);
    // ordem do fio (FuseV1Options): runAsNode, cookieEncryption, nodeOptions, nodeCliInspect, asarIntegrity, onlyLoadAppFromAsar
    expect(fio.slice(0, 6)).toBe('010011');
    expect(fio[7]).toBe('0'); // grantFileProtocolExtraPrivileges
  });

  it('pacote enxuto: só os idiomas pt-BR e en-US do Chromium e asar sem unpack', () => {
    const pkg = JSON.parse(readFileSync(path.join(raiz, 'desktop/package.json'), 'utf8'));
    expect(pkg.build.electronLanguages).toEqual(['pt-BR', 'en-US']);
    expect(pkg.build.asar).toBe(true);
    expect(pkg.build.asarUnpack).toBeUndefined();
  });

  it('scripts/desktop.sh tira do pacote o DuckDB "mvp" (wasm e worker) e os mapas .map', () => {
    const script = readFileSync(path.join(raiz, 'scripts/desktop.sh'), 'utf8');
    const linhas = script.split('\n').filter((l) => !/^\s*#/.test(l));
    expect(linhas.some((l) => /rm -f .*desktop\/web\/assets\/duckdb-mvp-\*\.wasm/.test(l))).toBe(true);
    expect(linhas.some((l) => /rm -f .*desktop\/web\/assets\/duckdb-browser-mvp\.worker-\*\.js/.test(l))).toBe(true);
    expect(linhas.some((l) => /find desktop\/web -name '\*\.map' -delete/.test(l))).toBe(true);
  });

  it('main.cjs: janela escondida até ready-to-show, com cor de fundo, sem menu e com o endurecimento', () => {
    const main = readFileSync(path.join(raiz, 'desktop/main.cjs'), 'utf8');
    expect(main).toContain('show: false');
    expect(main).toMatch(/backgroundColor: '#[0-9a-f]{6}'/);
    expect(main).toContain("win.once('ready-to-show'");
    expect(main).toContain('Menu.setApplicationMenu(null)');
    for (const t of ['contextIsolation: true', 'nodeIntegration: false', 'sandbox: true', 'webSecurity: true', 'codeCache: true']) {
      expect(main).toContain(t);
    }
  });

  it('workflow do desktop: push na main e em computador-banco e manual, sem publicar e sem segredos', () => {
    const texto = readFileSync(path.join(raiz, '.github/workflows/desktop.yml'), 'utf8');
    const wf = parse(texto);
    expect(wf.on.push.branches).toEqual(['main', 'computador-banco']);
    expect('workflow_dispatch' in wf.on).toBe(true);
    expect(wf.permissions.contents).toBe('read');
    const sistemas = Object.values(wf.jobs).flatMap((j) =>
      ((j as { strategy?: { matrix?: { include?: { os: string }[] } } }).strategy?.matrix?.include ?? []).map((m) => m.os),
    );
    expect(sistemas).toEqual(expect.arrayContaining(['ubuntu-latest', 'windows-latest']));
    expect(texto).not.toContain('secrets.');
    expect(texto).not.toContain('--publish always');
    expect(texto).toContain('actions/upload-artifact');
  });

  it('workflow do desktop: actions fixadas por SHA de 40 caracteres', () => {
    const wf = parse(readFileSync(path.join(raiz, '.github/workflows/desktop.yml'), 'utf8'));
    const usos = Object.values(wf.jobs).flatMap((j) => ((j as { steps?: { uses?: string }[] }).steps ?? []).flatMap((s) => (s.uses ? [s.uses] : [])));
    expect(usos.length).toBeGreaterThan(0);
    for (const u of usos) expect(u).toMatch(/@[0-9a-f]{40}\b/);
  });

  it('empacotamento sem publicar: todo electron-builder do workflow e de scripts/desktop.sh leva --publish never', () => {
    const wf = parse(readFileSync(path.join(raiz, '.github/workflows/desktop.yml'), 'utf8'));
    const runs = Object.values(wf.jobs).flatMap((j) => ((j as { steps?: { run?: string }[] }).steps ?? []).map((s) => s.run ?? ''));
    const empacota = runs.filter((r) => /electron-builder|scripts\/desktop\.sh/.test(r));
    expect(empacota.length).toBeGreaterThan(0);
    const script = readFileSync(path.join(raiz, 'scripts/desktop.sh'), 'utf8');
    const chamadas = [...runs, script].flatMap((t) => t.split('\n')).filter((l) => /(^|[\s;&|])electron-builder\s/.test(l) && !/^\s*#/.test(l));
    expect(chamadas.length).toBeGreaterThan(0);
    for (const l of chamadas) expect(l).toMatch(/--publish never\b/);
    // o workflow empacota pelo script (que tem --publish never) ou chama o electron-builder com a opção
    for (const r of empacota) expect(/scripts\/desktop\.sh/.test(r) || /--publish never\b/.test(r)).toBe(true);
  });
});
