/** Planificateur de rendu interne de jsdom, commun à requestAnimationFrame et aux recalculs de style. */
interface RenderingScheduler {
    requestFrame(doc: unknown): void;
    requestStyleUpdate(): void;
}

const scheduler: RenderingScheduler | undefined = (globalThis as unknown as { jsdom?: { window: { _renderingScheduler?: RenderingScheduler } } })
    .jsdom?.window._renderingScheduler;
if (!scheduler) {
    throw new Error('Planificateur de rendu de jsdom introuvable : adapter test-setup.ts à la nouvelle version de jsdom');
}

const real_set_timeout: typeof globalThis.setTimeout = globalThis.setTimeout;

/**
 * Exécute l'action avec le vrai setTimeout. Armé sur une horloge simulée, le minuteur du planificateur ne se déclencherait
 * jamais et requestAnimationFrame resterait muet pour tous les tests suivants.
 */
function withRealTimeout(action: () => void): void {
    const current: typeof globalThis.setTimeout = globalThis.setTimeout;
    globalThis.setTimeout = real_set_timeout;
    try {
        action();
    } finally {
        globalThis.setTimeout = current;
    }
}

if (!Object.hasOwn(scheduler, 'requestFrame')) {
    const request_frame: (doc: unknown) => void = scheduler.requestFrame.bind(scheduler);
    const request_style_update: () => void = scheduler.requestStyleUpdate.bind(scheduler);
    scheduler.requestFrame = (doc: unknown): void => withRealTimeout((): void => request_frame(doc));
    scheduler.requestStyleUpdate = (): void => withRealTimeout(request_style_update);
}

// La fenêtre est commune à tous les fichiers d'un même processus : sans cela, un test hériterait du stockage du précédent
beforeEach((): void => {
    localStorage.clear();
    sessionStorage.clear();
});

export {};
