import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { state } from '../state';
import { getToken } from './token';
import { resolveCurrentTownDay } from './town-day';

vi.mock('./token', () => ({ getToken: vi.fn() }));

const clock_html: string = '<div class="game-clock"><span class="day-number">Jour 12</span></div>';

describe('resolveCurrentTownDay', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        vi.mocked(getToken).mockReset();
        state.mh_user = { townDetails: { townId: 7, day: 11 } } as unknown as typeof state.mh_user;
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('prend le jour de l\'horloge du jeu plutôt que celui, périmé, de mh_user', async () => {
        document.body.innerHTML = clock_html;

        expect(await resolveCurrentTownDay()).toBe(12);
        expect(getToken).not.toHaveBeenCalled();
    });

    it('attend l\'horloge quand elle s\'affiche après l\'appel', async () => {
        const day: Promise<number | undefined> = resolveCurrentTownDay();
        document.body.innerHTML = clock_html;

        expect(await day).toBe(12);
        expect(getToken).not.toHaveBeenCalled();
    });

    it('sans horloge, rafraîchit mh_user (jeton forcé) et prend son jour', async () => {
        vi.useFakeTimers();
        vi.mocked(getToken).mockImplementation((): Promise<void> => {
            state.mh_user = { townDetails: { townId: 7, day: 12 } } as unknown as typeof state.mh_user;
            return Promise.resolve();
        });

        const day: Promise<number | undefined> = resolveCurrentTownDay();
        await vi.advanceTimersByTimeAsync(3001);

        expect(await day).toBe(12);
        expect(getToken).toHaveBeenCalledWith(true);
    });
});
