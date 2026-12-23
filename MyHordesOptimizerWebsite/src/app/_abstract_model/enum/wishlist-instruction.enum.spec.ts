import { Item } from '../types/item.class';
import { Recipe } from '../types/recipe.class';
import { WishlistInstruction } from './wishlist-instruction.enum';

describe('WishlistInstruction.forItem', (): void => {
    function keysOf(extra: Partial<Item>): string[] {
        return WishlistInstruction.forItem(Object.assign(new Item(), extra)).map((instruction: WishlistInstruction): string => instruction.key);
    }

    function recipe(name: string, type: Recipe['type']): Recipe {
        return Object.assign(new Recipe(), { name, type });
    }

    it('ne propose rien pour un objet ordinaire ou transformable en ville seulement', (): void => {
        expect(keysOf({})).toEqual([]);
        expect(keysOf({ recipes: [recipe('ws001', 'Recipe::WorkshopType'), recipe('com015', 'Recipe::ManualInside')] })).toEqual([]);
    });

    it('propose d\'ouvrir un contenant, même sans outil requis', (): void => {
        expect(keysOf({ opened_with: [] })).toEqual(['open_outside', 'do_not_open']);
    });

    it('distingue assemblage et recharge parmi les recettes faisables dehors', (): void => {
        expect(keysOf({ recipes: [recipe('com006', 'Recipe::ManualAnywhere')] })).toEqual(['assemble_outside', 'do_not_assemble']);
        expect(keysOf({ recipes: [recipe('load_pilegun', 'Recipe::ManualAnywhere')] })).toEqual(['reload_outside', 'do_not_reload']);
    });
});
