/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where errors go (D-168); the build leaves Sentry off without it. */
  readonly VITE_SENTRY_DSN?: string;
  /** The release the build is, as the deploy names it. */
  readonly VITE_RELEASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
