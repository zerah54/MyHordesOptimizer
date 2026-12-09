import { Item } from '../../_abstract_model/types/item.class';
import { ItemCountShort } from '../../_abstract_model/types/item-count-short.class';
import { sortBagItems, sortInventoryItems, sortItemCounts } from './inventory-order.util';

/**
 * Objet de test.
 * @param {number} id Identifiant.
 * @param {number} order Rang dans les inventaires du jeu.
 * @param {Partial<Item>} overrides Autres champs.
 * @returns {Item} Objet.
 */
function item(id: number, order: number, overrides: Partial<Item> = {}): Item {
    return Object.assign(new Item(), { id, uid: `item_${id}`, inventory_order: order, is_heaver: false, bag_capacity_bonus: null, ...overrides });
}

describe('inventory-order.util', (): void => {
    const wood: Item = item(1, 30);
    const suit: Item = item(2, 0);
    const can: Item = item(3, 50, { is_heaver: true });
    const bag: Item = item(4, 5, { bag_capacity_bonus: 2 });
    const cart: Item = item(5, 4, { is_heaver: true, bag_capacity_bonus: 3 });
    const unknown: Item = new Item();

    it('inventaire : rang du jeu, rang inconnu en dernier', (): void => {
        expect(sortInventoryItems([wood, unknown, can, suit, bag])).toEqual([suit, bag, wood, can, unknown]);
    });

    it('sac : encombrant porteur, encombrants, sacs, puis le reste, chacun au rang du jeu', (): void => {
        expect(sortBagItems([wood, bag, can, suit, cart])).toEqual([cart, can, bag, suit, wood]);
    });

    it('sol : rang du jeu, puis quantité décroissante ; objet hors catalogue en dernier', (): void => {
        const counts: ItemCountShort[] = [
            Object.assign(new ItemCountShort(), { item_id: 1, count: 1, is_broken: false }),
            Object.assign(new ItemCountShort(), { item_id: 99, count: 1, is_broken: false }),
            Object.assign(new ItemCountShort(), { item_id: 1, count: 4, is_broken: true }),
            Object.assign(new ItemCountShort(), { item_id: 2, count: 1, is_broken: false })
        ];
        expect(sortItemCounts(counts, [wood, suit]).map((count: ItemCountShort): string => `${count.item_id}x${count.count}`))
            .toEqual(['2x1', '1x4', '1x1', '99x1']);
    });
});
