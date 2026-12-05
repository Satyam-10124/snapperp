import React from "react";
import ReactDOM from "react-dom/client";
import { PrivyProvider } from "@privy-io/react-auth";
import { arbitrum, base, mainnet } from "viem/chains";
import { App } from "./App";
import { WC_PROJECT_ID } from "./lib/wallet";
import "./index.css";

const PRIVY_APP_ID = (import.meta.env.VITE_PRIVY_APP_ID as string | undefined) || "";
const APP_URL =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

const rootEl = document.getElementById("root")!;
const tree = PRIVY_APP_ID ? (
  <PrivyProvider
    appId={PRIVY_APP_ID}
    config={{
      loginMethods: ["email", "google", "passkey", "wallet"],
      appearance: {
        theme: "light",
        accentColor: "#0B2F2A",
        logo: `${APP_URL}/favicon.png`,
        landingHeader: "Sign in to SnapPerp",
        walletChainType: "ethereum-only",
        showWalletLoginFirst: false,
        walletList: [
          "detected_ethereum_wallets",
          "zerion",
          "rabby_wallet",
          "metamask",
          "phantom",
          "rainbow",
          "coinbase_wallet",
          "wallet_connect",
        ],
      },
      walletConnectCloudProjectId: WC_PROJECT_ID,
      embeddedWallets: {
        ethereum: {
          createOnLogin: "all-users",
        },
        showWalletUIs: false,
      },
      defaultChain: arbitrum,
      supportedChains: [mainnet, arbitrum, base],
    }}
  >
    <App />
  </PrivyProvider>
) : (
  <App />
);

ReactDOM.createRoot(rootEl).render(<React.StrictMode>{tree}</React.StrictMode>);
