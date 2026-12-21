import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { state } from '../state';
import { fetcher } from '../utils/fetch';
import { loadMyExpeditions, myExpeditionsKey } from './expeditions';

vi.mock('../utils/fetch', () => ({ fetcher: vi.fn() }));
vi.mock('../utils/notifications', () => ({ addError: vi.fn() }));
vi.mock('../utils/version', () => ({
    convertResponsePromiseToError: (): Promise<never> => Promise.reject(new Error('mock')),
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' })
}));
const fetcherMock: ReturnType<typeof vi.fn> = fetcher as unknown as ReturnType<typeof vi.fn>;

describe('loadMyExpeditions', (): void => {
    beforeEach((): void => {
        fetcherMock.mockReset();
        fetcherMock.mockResolvedValue({ status: 200, json: (): Promise<unknown[]> => Promise.resolve([]) } as unknown as Response);
        state.api_url = 'https://api.test';
        state.mh_user = { id: 42, townDetails: { townId: 7, day: 5 } } as unknown as typeof state.mh_user;
        state.my_expeditions_key = undefined;
    });

    afterEach((): void => {
        document.body.innerHTML = '';
    });

    it('demande le jour de l\'horloge du jeu quand mh_user a encore la veille', async (): Promise<void> => {
        document.body.innerHTML = '<div class="game-clock"><span class="day-number">Jour 6</span></div>';

        await loadMyExpeditions();

        expect(fetcherMock.mock.calls[0][0]).toBe('https://api.test/expeditions/me/6');
        expect(myExpeditionsKey()).toBe('7:6');
        expect(state.my_expeditions_key).toBe('7:6');
    });

    it('prend le jour de mh_user sans horloge sur la page', async (): Promise<void> => {
        await loadMyExpeditions();

        expect(fetcherMock.mock.calls[0][0]).toBe('https://api.test/expeditions/me/5');
        expect(myExpeditionsKey()).toBe('7:5');
    });
});
