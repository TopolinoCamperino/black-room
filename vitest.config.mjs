import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
    plugins: [vue()],
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./tests/setup.js'],
        include: [
            'src/**/*.{test,spec}.{js,ts}',
            'tests/**/*.{test,spec}.{js,ts}'
        ]
    }
});
