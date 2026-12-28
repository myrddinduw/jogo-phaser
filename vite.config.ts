import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { pluginConteudoYaml } from './src/content/pluginYaml.ts';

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
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 60000, hookTimeout: 60000 },
});
