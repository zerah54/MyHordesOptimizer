import { Pipe, PipeTransform } from '@angular/core';

import { Item } from '../../_abstract_model/types/item.class';
import { ItemCountShort } from '../../_abstract_model/types/item-count-short.class';
import { sortBagItems, sortItemCounts } from './inventory-order.util';

/** Objets d'un sac dans l'ordre du jeu. */
@Pipe({ name: 'bagOrder' })
export class BagOrderPipe implements PipeTransform {
    /**
     * @param {readonly Item[] | null | undefined} items Objets du sac.
     * @returns {Item[]} Objets triés.
     */
    public transform(items: readonly Item[] | null | undefined): Item[] {
        return sortBagItems(items ?? []);
    }
}

/** Lignes d'objets (sol d'une case) dans l'ordre du jeu. */
@Pipe({ name: 'inventoryOrder' })
export class InventoryOrderPipe implements PipeTransform {
    /**
     * @param {readonly ItemCountShort[]} counts Lignes d'objets.
     * @param {readonly Item[]} catalog Objets du jeu.
     * @returns {ItemCountShort[]} Lignes triées.
     */
    public transform(counts: readonly ItemCountShort[], catalog: readonly Item[]): ItemCountShort[] {
        return sortItemCounts(counts, catalog);
    }
}
