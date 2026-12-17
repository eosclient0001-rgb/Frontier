import { defineConfig } from "vite";

export default defineConfig({
    base: "./",
    server: {
        host: "0.0.0.0",
        port: 5183,
        strictPort: false,
        allowedHosts: true,
        hmr: false
    },
    preview: {
        host: "0.0.0.0",
        port: 5183,
        allowedHosts: true
    },
    build: {
        target: "es2022",
        chunkSizeWarningLimit: 2000
    }
});
