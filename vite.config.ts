import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Use relative paths for Electron (file:// protocol) production builds
  base: './',
  server: {
    host: "::",
    port: 8080,
    // ✅ Allow ngrok and localhost access
    allowedHosts: [
      "disciplinary-christeen-mangily.ngrok-free.dev", // your current ngrok URL
      "localhost",
    ],
    proxy: {
      '/socket.io': {
        // target: 'https://backend.meadowdejalsa.in',
        target: 'http://localhost:3002',
        ws: true,
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
}));