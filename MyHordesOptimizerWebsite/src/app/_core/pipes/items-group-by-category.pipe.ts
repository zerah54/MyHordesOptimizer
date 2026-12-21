import { Pipe, PipeTransform } from '@angular/core';
import moment from 'moment';

import { Category } from '../../_abstract_model/types/category.class';
import { Item } from '../../_abstract_model/types/item.class';
import { compareInventoryItems } from '../../_shared/inventory/inventory-order.util';
import { groupBy } from '../utilities/array.util';
import { localizedLabel, normalizeString } from '../utilities/string.utils';


@Pipe({
    name: 'itemsGroupByCategory'
})
export class ItemsGroupByCategoryPipe implements PipeTransform {

    private locale: string = moment.locale();

    /**
     * Regroupe les objets par catégorie, catégories dans l'ordre du jeu.
     * @param {Item[]} items Objets (non modifiés : le tri porte sur une copie).
     * @param {'inventory'} order_by `inventory` : objets dans l'ordre de la banque du jeu ; sinon par libellé.
     * @returns {CategoryWithItem[]} Groupes.
     */
    public transform(items: Item[], order_by?: 'inventory'): CategoryWithItem[] {
        const sorted_items: Item[] = [...items].sort((item_a: Item, item_b: Item) => {
            return normalizeString(localizedLabel(item_a.label, this.locale))
                .localeCompare(normalizeString(localizedLabel(item_b.label, this.locale)));
        });
        const items_by_categories: Item[][] = groupBy(sorted_items, (item: Item) => item.category.id_category);

        let categories: CategoryWithItem[] = items_by_categories.map((items_for_category: Item[]): CategoryWithItem => {
            return {
                category: items_for_category[0].category,
                items: items_for_category
            };
        });
        // Une catégorie sans `ordering` donne un NaN qui neutralise la comparaison : le groupe
        // orphelin restait alors en tête, devant toutes les vraies catégories. Il passe en fin de
        // liste — il n'est pas masqué pour autant, c'est le symptôme d'objets vides à l'import.
        categories = categories.sort((category_a: CategoryWithItem, category_b: CategoryWithItem) => {
            const ordering_a: number = Number.isFinite(category_a.category?.ordering) ? category_a.category.ordering : Number.MAX_SAFE_INTEGER;
            const ordering_b: number = Number.isFinite(category_b.category?.ordering) ? category_b.category.ordering : Number.MAX_SAFE_INTEGER;
            return ordering_a - ordering_b;
        });

        if (order_by === 'inventory') {
            categories.forEach((category: CategoryWithItem): void => {
                category.items.sort((item_a: Item, item_b: Item): number => compareInventoryItems(item_a, item_b) || item_b.bank_count - item_a.bank_count);
            });
        }
        return categories;
    }
}

interface CategoryWithItem {
    category: Category;
    items: Item[];
}
