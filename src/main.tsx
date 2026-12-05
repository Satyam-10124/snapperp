import React from "react";
import ReactDOM from "react-dom/client";
import { PrivyProvider } from "@privy-io/react-auth";
import { arbitrum, base } from "viem/chains";
import { App } from "./App";
import "./index.css";

const PRIVY_APP_ID = (import.meta.env.VITE_PRIVY_APP_ID as string | undefined) || "";

const rootEl = document.getElementById("root")!;
const tree = PRIVY_APP_ID ? (
  <PrivyProvider
    appId={PRIVY_APP_ID}
    config={{
      loginMethods: ["email", "google", "apple", "passkey", "wallet"],
      appearance: {
        theme: "light",
        accentColor: "#16122B",
        walletChainType: "ethereum-only",
        showWalletLoginFirst: false,
      },
      embeddedWallets: {
        ethereum: {
          createOnLogin: "all-users",
        },
        showWalletUIs: false,
      },
      defaultChain: arbitrum,
      supportedChains: [arbitrum, base],
    }}
  >
    <App />
  </PrivyProvider>
) : (
  <App />
);

ReactDOM.createRoot(rootEl).render(<React.StrictMode>{tree}</React.StrictMode>);
