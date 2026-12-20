/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_GAME_TITLE?: string;
  readonly VITE_DEBUG_PHYSICS?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
