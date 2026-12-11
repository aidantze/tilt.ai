import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    server: { port: 3000 },
    build: {
        outDir: 'build',
        rollupOptions: {
            // Charts in their own cached file; page-level lazy loading comes in PR 9.
            output: {
                manualChunks: (id) => (/node_modules\/(echarts|zrender)\//.test(id) ? 'echarts' : undefined),
            },
        },
        chunkSizeWarningLimit: 750, // ECharts (~230 KB gzipped) until PR 9 lazy-loads it
    },
    test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}', 'netlify/**/*.test.ts'] },
});
