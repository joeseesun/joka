/**
 * [INPUT]: depends on defineConfig from vite, @vitejs/plugin-react and @tailwindcss/vite
 * [OUTPUT]: exports the Vite config that builds the studio page into dist/
 * [POS]: frontend build config. `mygo dev` loads its dev server, `mygo build` embeds dist/.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // `mygo dev` loads this address (devUrl in mygo.config.ts).
    port: 5173,
    strictPort: true,
    // The dev app bundle and packaged builds are not the page's sources.
    watch: { ignored: ["**/.mygo/**", "**/build/**"] },
  },
});
