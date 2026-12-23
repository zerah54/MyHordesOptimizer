import { WishlistGroupDTO } from '../dto/wishlist-group.dto';
import { newGroupUid, WishlistGroup } from './wishlist-group.class';

describe('WishlistGroup', (): void => {
    const DTO: WishlistGroupDTO = { uid: 'g-1', name: 'Kit', priority: 2, zoneMin: 2, zoneXPa: 5, depot: 0, count: 3 };

    it('round-trips through the DTO', (): void => {
        const group: WishlistGroup = new WishlistGroup(DTO);

        expect(group.zone_x_pa).toBe(5);
        expect(group.zone_min).toBe(2);
        expect(group.do_not_bring_back).toBe(false);
        expect(group.modelToDto()).toEqual(DTO);
    });

    it('generates distinct non-empty uids', (): void => {
        const uid: string = newGroupUid();

        expect(uid.length).toBeGreaterThan(0);
        expect(newGroupUid()).not.toBe(uid);
    });
});
