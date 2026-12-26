import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// Public production values. Lovable's hosted build may not expose .env.production,
// so production builds get these values even when the variables are absent.
const PRODUCTION_SOLANA_DEFAULTS = {
  VITE_SOLANA_ENV: "mainnet",
  VITE_SOLANA_RPC_URL: "https://api.mainnet-beta.solana.com",
  VITE_SOLANA_RHOZE_MINT: "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump",
  VITE_SOLANA_TOKEN_PROGRAM_ID: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  VITE_SOLANA_RHOZE_DECIMALS: "6",
  VITE_SOLANA_TREASURY_WALLET: "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr",
  VITE_SOLANA_PAYOUT_WALLET: "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr",
  VITE_SOLANA_SOL_PAYMENTS_ENABLED: "false",
  VITE_SOLANA_RHOZE_PAYMENTS_ENABLED: "false",
  VITE_SOLANA_PAYMENTS_ENABLED: "false",
  VITE_SOLANA_CLAIMS_ENABLED: "false",
  VITE_SOLANA_ANCHORING_ENABLED: "false",
} as const;

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = mode === "production" ? loadEnv(mode, process.cwd(), "VITE_") : {};
  const productionSolanaDefine = mode === "production"
    ? Object.fromEntries(
        Object.entries(PRODUCTION_SOLANA_DEFAULTS).map(([key, fallback]) => [
          `import.meta.env.${key}`,
          JSON.stringify(env[key] ?? fallback),
        ]),
      )
    : {};

  return {
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    define: {
      global: "globalThis",
      ...productionSolanaDefine,
    },
  };
});
