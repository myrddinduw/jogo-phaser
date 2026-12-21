/**
 * Trava o DuckDB depois de carregar o Banco Aurora (emenda 20/12): sem arquivos, sem rede, sem extensões,
 * e ninguém muda a configuração depois. Conferido no DuckDB 1.5.4 (WASM, Node e navegador).
 */
export const LOCKDOWN_SQL = [
  'SET enable_external_access = false;',
  'SET autoinstall_known_extensions = false;',
  'SET autoload_known_extensions = false;',
  'SET lock_configuration = true;',
].join('\n');
