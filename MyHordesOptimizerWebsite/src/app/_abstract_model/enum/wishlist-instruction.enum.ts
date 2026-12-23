import { Item } from '../types/item.class';
import { Recipe } from '../types/recipe.class';
import { CommonEnum, CommonEnumData } from './_common.enum';

/** Ce que la consigne demande : ouvrir un contenant, assembler ou recharger un objet. */
type WishlistInstructionKind = 'open' | 'assemble' | 'reload';

interface WishlistInstructionData extends CommonEnumData {
    label: string;
    kind: WishlistInstructionKind;
}

/** Recettes ajoutées par l'API pour les actions de recharge (piles, eau). */
const RELOAD_RECIPE_NAME: RegExp = /^(load|fill)_/;

/** Consigne facultative d'une ligne de la liste de courses. */
export class WishlistInstruction extends CommonEnum {
    public static readonly OPEN_OUTSIDE: WishlistInstruction = new WishlistInstruction('open_outside', { label: $localize`Ouvrir dehors`, kind: 'open' });
    public static readonly DO_NOT_OPEN: WishlistInstruction = new WishlistInstruction('do_not_open', { label: $localize`Ne pas ouvrir`, kind: 'open' });
    public static readonly ASSEMBLE_OUTSIDE: WishlistInstruction = new WishlistInstruction('assemble_outside', { label: $localize`Assembler dehors`, kind: 'assemble' });
    public static readonly DO_NOT_ASSEMBLE: WishlistInstruction = new WishlistInstruction('do_not_assemble', { label: $localize`Ne pas assembler`, kind: 'assemble' });
    public static readonly RELOAD_OUTSIDE: WishlistInstruction = new WishlistInstruction('reload_outside', { label: $localize`Recharger dehors`, kind: 'reload' });
    public static readonly DO_NOT_RELOAD: WishlistInstruction = new WishlistInstruction('do_not_reload', { label: $localize`Ne pas recharger`, kind: 'reload' });

    /**
     * Le constructeur privé empêche la création d'autres instances de cette classe.
     *
     * @param {string} key
     * @param {WishlistInstructionData} value
     */
    private constructor(public override key: string, public override value: WishlistInstructionData) {
        super(key, value);
    }

    /** Consignes qui ont un sens pour l'objet ; vide s'il ne s'ouvre, ne s'assemble ni ne se recharge dehors. */
    public static forItem(item: Item): WishlistInstruction[] {
        const kinds: Set<WishlistInstructionKind> = new Set();
        if (item.opened_with !== null) kinds.add('open');
        if (item.reload_charges !== null) kinds.add('reload');
        item.recipes.forEach((recipe: Recipe): void => {
            if (RELOAD_RECIPE_NAME.test(recipe.name)) {
                kinds.add('reload');
            } else if (recipe.type === 'Recipe::ManualAnywhere' || recipe.type === 'Recipe::ManualOutside') {
                kinds.add('assemble');
            }
        });
        return WishlistInstruction.getAllValues<WishlistInstruction>()
            .filter((instruction: WishlistInstruction): boolean => kinds.has(instruction.value.kind));
    }

    protected getLabel(): string {
        return this.value.label;
    }
}
