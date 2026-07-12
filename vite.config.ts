import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import electron from "vite-plugin-electron/simple";
import { notBundle } from "vite-plugin-electron/plugin";

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    electron({
      main: {
        entry: "electron/main.ts",
        vite: {
          // rollupOptions.external mainly covers production builds; dev mode
          // bundles CJS/native deps by default regardless, so notBundle() is
          // needed to actually keep uiohook-napi out of the dev bundle too.
          plugins: [command === "serve" && notBundle()],
          build: {
            rollupOptions: {
              external: ["uiohook-napi"],
            },
          },
        },
      },
      preload: { input: "electron/preload.ts" },
    }),
  ],
}));