/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
/** Exposto pelo preload do app Electron (desktop/); ausente no navegador. */
interface Window {
  detetiveDesktop?: { readonly plataforma: 'desktop'; readonly versao: string };
}
