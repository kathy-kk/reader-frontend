/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EXTRACT_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
