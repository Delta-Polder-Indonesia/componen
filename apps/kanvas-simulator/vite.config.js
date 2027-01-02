import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    plugins: [react()],
    server: {
        host: '0.0.0.0',
        port: 5173,
        allowedHosts: true,
        fs: {
            // App JSX memakai CSS simulasi statis dan material dari packages/ di root repo.
            allow: [path.resolve(rootDir, '../..')],
        },
    },
    preview: {
        host: '0.0.0.0',
        port: 4173,
    },
    build: {
        outDir: 'dist',
    },
});
