import { beforeEach, describe, expect, it, vi } from 'vitest';

import { state } from '../state';
import { fetcher } from '../utils/fetch';
import { getEstimations, getRefinedAttack, saveEstimations } from './estimations';

vi.mock('../utils/fetch', () => ({ fetcher: vi.fn() }));
/** `getScriptInfo()` est appelée au chargement de modules importés ; jsdom n'a ni `GM_info` ni `browser`/`chrome`. */
vi.mock('../utils/version', async (importOriginal: () => Promise<object>) => ({
    ...await importOriginal(),
    getOrigin: (): string => 'script',
    isScript: (): boolean => true,
    getScriptInfo: (): { name: string; version: string; updateURL: string } => ({ name: 'MHO', version: '0.0.0', updateURL: 'about:blank' })
}));
vi.mock('../utils/notifications', () => ({ addError: vi.fn() }));
const fetcherMock: ReturnType<typeof vi.fn> = fetcher as unknown as ReturnType<typeof vi.fn>;

function jsonResponse(status: number, body: unknown): Response {
    return { status, json: () => Promise.resolve(body) } as unknown as Response;
}

describe('getRefinedAttack', () => {
    beforeEach(() => {
        fetcherMock.mockReset();
        state.api_url = 'https://api.test';
        state.mh_user = { townDetails: { townId: 42 } } as unknown as typeof state.mh_user;
    });

    it('renvoie la plage d\'un affinage valide', async () => {
        fetcherMock.mockResolvedValue(jsonResponse(200, { status: 'Valid', attackMin: 3736, attackMax: 3757 }));

        expect(await getRefinedAttack(16)).toEqual({ min: 3736, max: 3757 });
        expect(fetcherMock.mock.calls[0][0]).toBe('https://api.test/AttaqueEstimation/Refinement/16?townId=42');
    });

    it('renvoie null sans affinage, s\'il est à relancer ou si l\'appel échoue', async () => {
        fetcherMock.mockResolvedValueOnce(jsonResponse(200, { status: 'None', attackMin: null, attackMax: null }));
        expect(await getRefinedAttack(16)).toBeNull();
        fetcherMock.mockResolvedValueOnce(jsonResponse(200, { status: 'Invalid', attackMin: 3736, attackMax: 3757 }));
        expect(await getRefinedAttack(16)).toBeNull();
        fetcherMock.mockRejectedValueOnce(new Error('réseau'));
        expect(await getRefinedAttack(16)).toBeNull();
    });
});

describe('getEstimations', () => {
    beforeEach(() => {
        fetcherMock.mockReset();
        state.api_url = 'https://api.test';
        state.mh_user = { townDetails: { townId: 42, day: 5 } } as unknown as typeof state.mh_user;
        document.body.innerHTML = '<div class="game-clock"><span class="day-number">Jour 5</span></div>';
    });

    it('rejette si un calcul d\'attaque est rejeté', async (): Promise<void> => {
        fetcherMock
            .mockResolvedValueOnce(jsonResponse(200, { day: 5 }))
            .mockResolvedValueOnce(jsonResponse(200, { result: { min: 1, max: 2 } }))
            .mockRejectedValueOnce(new Error('calcul'));

        await expect(getEstimations()).rejects.toThrow('calcul');
    });
});

describe('jour des estimations', () => {
    beforeEach(() => {
        fetcherMock.mockReset();
        state.api_url = 'https://api.test';
        /** `mh_user` encore à la veille, l'horloge du jeu déjà au jour 6 */
        state.mh_user = { townDetails: { townId: 42, day: 5 } } as unknown as typeof state.mh_user;
        document.body.innerHTML = '<div class="game-clock"><span class="day-number">Jour 6</span></div>';
        fetcherMock.mockImplementation((url: string, options?: { method?: string }): Promise<Response> => {
            if (options?.method === 'POST') return Promise.resolve({ status: 200, text: (): Promise<string> => Promise.resolve('') } as unknown as Response);
            if (url.includes('/Estimations/')) return Promise.resolve(jsonResponse(200, { day: +url.split('/Estimations/')[1].split('?')[0], estim: {}, planif: {} }));
            return Promise.resolve(jsonResponse(200, { result: { min: 1, max: 2 } }));
        });
    });

    it('lit les estimations et les attaques du jour de l\'horloge', async () => {
        await getEstimations();

        const urls: string[] = fetcherMock.mock.calls.map((call: unknown[]): string => call[0] as string);
        expect(urls).toContain('https://api.test/AttaqueEstimation/Estimations/6?townId=42');
        expect(urls).toContain('https://api.test/attaqueEstimation/attackCalculation?day=6&townId=42');
        expect(urls).toContain('https://api.test/attaqueEstimation/attackCalculation?day=7&townId=42');
    });

    it('enregistre sur le jour de l\'horloge, pas sur celui de mh_user', async () => {
        await saveEstimations({ percent: 50, value: { min: 10, max: 20 } }, undefined);

        const post: unknown[] = fetcherMock.mock.calls.find((call: unknown[]): boolean => (call[1] as { method?: string } | undefined)?.method === 'POST') as unknown[];
        expect(JSON.parse((post[1] as { body: string }).body).day).toBe(6);
    });

    it('rejette au lieu de rester en attente quand la lecture échoue', async () => {
        fetcherMock.mockRejectedValueOnce(new Error('réseau'));

        await expect(saveEstimations({ percent: 50, value: { min: 10, max: 20 } }, undefined)).rejects.toThrow('réseau');
    });
});
