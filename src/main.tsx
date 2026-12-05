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
      loginMethods: ["email", "google", "telegram", "wallet"],
      appearance: {
        theme: "light",
        accentColor: "#2B2118",
        walletChainType: "ethereum-only",
      },
      embeddedWallets: {
        ethereum: {
          createOnLogin: "users-without-wallets",
        },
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
