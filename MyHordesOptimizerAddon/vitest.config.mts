import {availableParallelism} from 'node:os';

import {defineConfig} from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.spec.ts'],
        environment: 'jsdom',
        // Isole chaque fichier sans recharger jsdom à chaque fois : 3 s, contre 14 s avec le pool par défaut
        pool: 'vmThreads',
        maxWorkers: Math.min(8, availableParallelism()),
    },
});
