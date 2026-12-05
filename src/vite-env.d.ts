/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BUILDER_ADDRESS?: string;
  readonly VITE_BUILDER_FEE_BPS?: string;
  readonly VITE_HL_REFERRAL_CODE?: string;
  readonly VITE_LIGHTER_REF_URL?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_WC_PROJECT_ID?: string;
  readonly VITE_PRIVY_APP_ID?: string;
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
  ethereum?: {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    on?: (event: string, cb: (...args: unknown[]) => void) => void;
    removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
    isMetaMask?: boolean;
    isRabby?: boolean;
    isPhantom?: boolean;
    isCoinbaseWallet?: boolean;
  };
}

declare module "qrcode" {
  export function toDataURL(text: string, options?: Record<string, unknown>): Promise<string>;
}
