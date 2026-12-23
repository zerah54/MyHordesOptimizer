import {availableParallelism} from 'node:os';

import {defineConfig} from 'vitest/config';

export default defineConfig({
    test: {
        // Au-delà, les processus se gênent : 19 s à 8, 30 s à 28
        maxWorkers: Math.min(8, availableParallelism()),
        // Les fichiers d'un même processus partagent leur fenêtre : une doublure oubliée fuirait dans les suivants
        restoreMocks: true,
        unstubGlobals: true,
    },
});
