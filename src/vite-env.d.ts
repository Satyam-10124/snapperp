/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BUILDER_ADDRESS?: string;
  readonly VITE_BUILDER_FEE_BPS?: string;
  readonly VITE_HL_REFERRAL_CODE?: string;
  readonly VITE_LIGHTER_REF_URL?: string;
  readonly VITE_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  Telegram?: {
    WebApp?: {
      ready?: () => void;
      expand?: () => void;
    };
  };
}
