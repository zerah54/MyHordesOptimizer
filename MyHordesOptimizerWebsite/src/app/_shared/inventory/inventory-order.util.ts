import { Item } from '../../_abstract_model/types/item.class';
import { ItemCountShort } from '../../_abstract_model/types/item-count-short.class';

/**
 * Comparateur de l'ordre des inventaires du jeu (coffre, sol, banque…).
 * @param {Item} a Objet.
 * @param {Item} b Objet.
 * @returns {number} Négatif si `a` passe avant.
 */
export function compareInventoryItems(a: Item, b: Item): number {
    return a.inventory_order - b.inventory_order;
}

/**
 * Étape d'un objet dans un sac du jeu : encombrant porteur, encombrant, sac, puis le reste.
 * @param {Item} item Objet.
 * @returns {number} Étape, la plus petite d'abord.
 */
function bagStep(item: Item): number {
    const carrier: boolean = item.bag_capacity_bonus !== null;
    if (item.is_heaver) {
        return carrier ? 0 : 1;
    }
    return carrier ? 2 : 3;
}

/**
 * Objets dans l'ordre d'un inventaire du jeu.
 * @param {readonly T[]} items Objets.
 * @returns {T[]} Copie triée.
 */
export function sortInventoryItems<T extends Item>(items: readonly T[]): T[] {
    return [...items].sort(compareInventoryItems);
}

/**
 * Objets dans l'ordre d'un sac du jeu (`getBagSorter` de MyHordes, objets essentiels non distingués).
 * @param {readonly T[]} items Objets.
 * @returns {T[]} Copie triée.
 */
export function sortBagItems<T extends Item>(items: readonly T[]): T[] {
    return [...items].sort((a: T, b: T): number => bagStep(a) - bagStep(b) || compareInventoryItems(a, b));
}

/**
 * Lignes d'objets (sol d'une case) dans l'ordre du jeu, un même objet par quantité décroissante ; un objet hors catalogue va en dernier.
 * @param {readonly ItemCountShort[]} counts Lignes d'objets.
 * @param {readonly Item[]} catalog Objets du jeu.
 * @returns {ItemCountShort[]} Copie triée.
 */
export function sortItemCounts(counts: readonly ItemCountShort[], catalog: readonly Item[]): ItemCountShort[] {
    const order: Map<number, number> = new Map<number, number>(catalog.map((item: Item): [number, number] => [item.id, item.inventory_order]));
    const rank: (count: ItemCountShort) => number = (count: ItemCountShort): number => order.get(count.item_id) ?? Number.MAX_SAFE_INTEGER;
    return [...counts].sort((a: ItemCountShort, b: ItemCountShort): number => rank(a) - rank(b) || (a.item_id === b.item_id ? b.count - a.count : 0));
}
