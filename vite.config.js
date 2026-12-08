import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: false,
    // Firebase Auth + Firestore is ~690 kB minified (~170 kB gzip) and only loads on the app screens.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: an app update doesn't re-download Firebase or Leaflet.
        manualChunks: {
          react: ["react", "react-dom"],
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          map: ["leaflet"],
          motion: ["framer-motion"],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    exclude: ["tests/**/*.rules.test.js"],
  },
});
