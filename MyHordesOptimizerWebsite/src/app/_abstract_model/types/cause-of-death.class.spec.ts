import { CauseOfDeath } from './cause-of-death.class';

describe('CauseOfDeath', (): void => {
    it('gives the small icon matching the cause', (): void => {
        expect(new CauseOfDeath({ dtype: 1 }).getSmallIcon()).toBe('pictos/r_dwater.gif');
        expect(new CauseOfDeath({ dtype: 17 }).getSmallIcon()).toBe('item/item_trapma.gif');
    });

    it('gives the crow for deaths executed by an admin or the game', (): void => {
        [2, 9, 20, 21].forEach((dtype: number): void => {
            expect(new CauseOfDeath({ dtype }).getSmallIcon()).toBe('emotes/crow.gif');
        });
    });

    it('gives no icon for an unknown cause', (): void => {
        expect(new CauseOfDeath({ dtype: 10 }).getSmallIcon()).toBeNull();
        expect(new CauseOfDeath({ dtype: 999 }).getSmallIcon()).toBeNull();
    });
});
