import { Category } from '../../_abstract_model/types/category.class';
import { Item } from '../../_abstract_model/types/item.class';
import { ItemsGroupByCategoryPipe } from './items-group-by-category.pipe';

/** Objet minimal d'une catégorie donnée. */
function createItem(id: number, label: string, category: Category, overrides: Partial<Item> = {}): Item {
    return Object.assign(new Item(), { id, uid: `item_${id}`, img: `img_${id}`, label: { fr: label }, category, inventory_order: id, bank_count: 1, ...overrides });
}

describe('ItemsGroupByCategoryPipe', () => {
    const rsc: Category = Object.assign(new Category(), { id_category: 1, ordering: 0, label: { fr: 'Ressources' } });
    const misc: Category = Object.assign(new Category(), { id_category: 2, ordering: 7, label: { fr: 'Divers' } });
    const pipe: ItemsGroupByCategoryPipe = new ItemsGroupByCategoryPipe();

    it('trie par libellé sans ordre demandé', () => {
        const items: Item[] = [createItem(1, 'Zinc', rsc), createItem(2, 'Acier', rsc)];
        expect(pipe.transform(items)[0].items.map((item: Item): string => item.label['fr'])).toEqual(['Acier', 'Zinc']);
    });

    it("suit l'ordre des inventaires du jeu, puis la quantité décroissante, catégories par ordering", () => {
        const items: Item[] = [
            createItem(1, 'Divers', misc),
            createItem(2, 'Acier', rsc, { inventory_order: 50 }),
            createItem(3, 'Zinc', rsc, { inventory_order: 10 }),
            createItem(4, 'Bois cassé', rsc, { inventory_order: 30, bank_count: 1, is_broken: true }),
            createItem(4, 'Bois', rsc, { inventory_order: 30, bank_count: 5 })
        ];
        const groups: { category: Category, items: Item[] }[] = pipe.transform(items, 'inventory');
        expect(groups.map((group: { category: Category }): number => group.category.id_category)).toEqual([1, 2]);
        expect(groups[0].items.map((item: Item): string => item.label['fr'])).toEqual(['Zinc', 'Bois', 'Bois cassé', 'Acier']);
    });
});
