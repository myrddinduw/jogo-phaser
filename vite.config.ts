import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { pluginConteudoYaml } from './src/content/pluginYaml.ts';

// Testes que sobem o DuckDB em Node (importam tests/node/duckNode) rodam isolados, um processo por arquivo: cada banco ocupa
// centenas de MB de memória do wasm e não pode sobrar para o arquivo seguinte. Os demais (lógica pura, textos, telas
// sem banco) dividem o processo entre arquivos (isolate: false), o que poupa reimportar os mesmos módulos em cada um.
const TESTES = readdirSync('tests', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => `tests/${f.replace(/\\/g, '/')}`);
const COM_BANCO = TESTES.filter((f) => /node\/duckNode['.]/.test(readFileSync(f, 'utf8')));

export default defineConfig({
  base: './',
  plugins: [pluginConteudoYaml(), react()],
  server: { host: true, port: 5173 },
  build: {
    outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000,
    // O pacote `yaml` não tem efeito colateral ao importar: o que o navegador não usa (só os testes leem YAML em texto;
    // o jogo recebe o conteúdo já lido pelo pluginConteudoYaml) sai do pacote.
    rollupOptions: { treeshake: { moduleSideEffects: (id: string) => !/[\\/]node_modules[\\/]yaml[\\/]/.test(id) } },
  },
  optimizeDeps: { exclude: ['@duckdb/duckdb-wasm'] },
  test: {
    environment: 'node',
    testTimeout: 60000,
    hookTimeout: 60000,
    projects: [
      { extends: true, test: { name: 'banco', include: COM_BANCO } },
      { extends: true, test: { name: 'logica', include: ['tests/**/*.test.ts'], exclude: COM_BANCO, isolate: false } },
    ],
  },
});
