import { beforeEach, describe, expect, it, vi } from 'vitest';

import { state } from '../state';
import { fetcher } from '../utils/fetch';
import { getRecipes } from './recipes';

vi.mock('../utils/fetch', () => ({ fetcher: vi.fn() }));
vi.mock('../utils/notifications', () => ({ addError: vi.fn() }));

/** `texts.ts` appelle `getScriptInfo()` au chargement du module (cf. camping.spec.ts) */
vi.mock('../utils/version', () => ({
    convertResponsePromiseToError: (): Promise<never> => Promise.reject(new Error('mock: not used by this spec')),
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getOrigin: (): string => 'script',
    isScript: (): boolean => true
}));

describe('getRecipes', () => {
    beforeEach(() => {
        state.recipes = undefined;
        vi.mocked(fetcher).mockReset();
    });

    it('deux appels simultanés partagent la même requête', async () => {
        vi.mocked(fetcher).mockResolvedValue({ status: 200, json: (): Promise<unknown[]> => Promise.resolve([]) } as unknown as Response);

        const [first, second]: unknown[] = await Promise.all([getRecipes(), getRecipes()]);

        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(first).toBe(second);
    });

    it('relance une requête après un échec', async () => {
        vi.mocked(fetcher).mockRejectedValueOnce(new Error('réseau'));
        await expect(getRecipes()).rejects.toThrow('réseau');

        vi.mocked(fetcher).mockResolvedValue({ status: 200, json: (): Promise<unknown[]> => Promise.resolve([]) } as unknown as Response);
        await getRecipes();

        expect(fetcher).toHaveBeenCalledTimes(2);
    });
});
