import { defineConfig } from "vite";

export default defineConfig({
  base: "/pixelmon/",

  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },

  build: {
    cssCodeSplit: false,
  },
});
