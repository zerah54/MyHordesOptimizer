import { Property } from '../../../../../_abstract_model/enum/property.enum';
import { Cell } from '../../../../../_abstract_model/types/cell.class';
import { Item } from '../../../../../_abstract_model/types/item.class';
import { ItemCountShort } from '../../../../../_abstract_model/types/item-count-short.class';
import { DUMP_TRANSFORMATIONS, DumpUpgrades, dumpUpgradesOf, NO_DUMP, trashValue } from './trash-value.pipe';

/**
 * Objet du référentiel.
 * @param {number} id Identifiant.
 * @param {string} uid Uid du jeu.
 * @param {Property[]} properties Propriétés.
 * @returns {Item} Objet.
 */
function item(id: number, uid: string, properties: Property[] = []): Item {
    return Object.assign(new Item(), { id, uid, properties });
}

/**
 * Case portant les objets donnés.
 * @param {Partial<ItemCountShort>[]} items Objets au sol.
 * @returns {Cell} Case.
 */
function cellWith(...items: Partial<ItemCountShort>[]): Cell {
    return Object.assign(new Cell(), { items: items.map((short: Partial<ItemCountShort>): ItemCountShort => Object.assign(new ItemCountShort(), { is_broken: false, ...short })) });
}

const WEAPON: Item = item(1, 'knife_#00', [Property.WEAPON]);
const WEAPON_AND_DEFENCE: Item = item(2, 'chain_#00', [Property.WEAPON, Property.DEFENCE]);
const WOOD: Item = item(3, 'wood2_#00', [Property.RESSOURCE]);
const TEKEL: Item = item(4, 'tekel_#00', [Property.DEFENCE]);
const USELESS: Item = item(5, 'water_#00', [Property.IS_WATER]);
const PIG: Item = item(6, 'pet_pig_#00', [Property.PET]);
const ANGRY_KITTEN: Item = item(7, 'angryc_#00', [Property.PET, Property.WEAPON]);
const DUBIOUS_MEAT: Item = item(8, 'undef_#00', [Property.FOOD]);
const FLESH: Item = item(9, 'flesh_#00');
const EMPTY_PILEGUN: Item = item(10, 'pilegun_empty_#00');
const PILEGUN: Item = item(11, 'pilegun_#00', [Property.WEAPON]);
const EMPTY_WATERGUN: Item = item(12, 'watergun_empty_#00');
const WATERGUN: Item = item(13, 'watergun_3_#00', [Property.WEAPON]);
const CAN: Item = item(14, 'can_#00');
const OPEN_CAN: Item = item(15, 'can_open_#00', [Property.FOOD]);
const ITEMS: Item[] = [WEAPON, WEAPON_AND_DEFENCE, WOOD, TEKEL, USELESS, PIG, ANGRY_KITTEN, DUBIOUS_MEAT, FLESH, EMPTY_PILEGUN, PILEGUN, EMPTY_WATERGUN, WATERGUN, CAN, OPEN_CAN];

/**
 * Évolutions de la Décharge, sans transformation sauf celles demandées.
 * @param {Partial<DumpUpgrades>} upgrades Valeurs qui diffèrent de la Décharge non construite.
 * @returns {DumpUpgrades} Évolutions.
 */
function dumpWith(upgrades: Partial<DumpUpgrades>): DumpUpgrades {
    return { ...NO_DUMP, ...upgrades };
}

/**
 * Défense apportée par une case.
 * @param {Cell} cell Case.
 * @param {DumpUpgrades} dump Évolutions de la Décharge.
 * @returns {number} Défense.
 */
function defense(cell: Cell, dump: DumpUpgrades): number {
    return trashValue(cell, 'def', ITEMS, dump);
}

describe('trashValue', (): void => {
    it('compte les objets jetables, une seule fois chacun', (): void => {
        const cell: Cell = cellWith({ item_id: WEAPON.id, count: 2 }, { item_id: WEAPON_AND_DEFENCE.id, count: 3 }, { item_id: USELESS.id, count: 4 });
        expect(trashValue(cell, 'nb', ITEMS, NO_DUMP)).toBe(5);
    });

    it('ignore les objets cassés, que le jeu ne laisse pas jeter', (): void => {
        const cell: Cell = cellWith({ item_id: WEAPON.id, count: 2, is_broken: true }, { item_id: WEAPON.id, count: 1 });
        expect(trashValue(cell, 'nb', ITEMS, NO_DUMP)).toBe(1);
        expect(defense(cell, NO_DUMP)).toBe(1);
    });

    it('donne 1 point par objet tant que la Décharge n\'a pas évolué', (): void => {
        expect(defense(cellWith({ item_id: WEAPON.id, count: 2 }), NO_DUMP)).toBe(2);
    });

    it('ajoute le bonus de la catégorie à partir du niveau requis', (): void => {
        const cell: Cell = cellWith({ item_id: WEAPON.id, count: 2 });
        expect(defense(cell, dumpWith({ level: 1 }))).toBe(12);
        expect(defense(cellWith({ item_id: TEKEL.id, count: 1 }), dumpWith({ level: 1 }))).toBe(1);
        expect(defense(cellWith({ item_id: TEKEL.id, count: 1 }), dumpWith({ level: 2 }))).toBe(7);
    });

    it('ajoute 1 point par objet avec la Décharge humidifiée', (): void => {
        expect(defense(cellWith({ item_id: WEAPON.id, count: 2 }), dumpWith({ level: 1, humidified: true }))).toBe(14);
        expect(defense(cellWith({ item_id: USELESS.id, count: 2 }), dumpWith({ level: 1, humidified: true }))).toBe(0);
    });

    it('retient la dernière catégorie qui correspond, dans l\'ordre du jeu', (): void => {
        // Arme puis défense : la défense l'emporte, son bonus n'arrive qu'au niveau 2.
        expect(defense(cellWith({ item_id: WEAPON_AND_DEFENCE.id, count: 1 }), dumpWith({ level: 1 }))).toBe(1);
        expect(defense(cellWith({ item_id: WEAPON_AND_DEFENCE.id, count: 1 }), dumpWith({ level: 2 }))).toBe(3);
    });

    it('compte toujours les conserves comme ouvertes', (): void => {
        expect(trashValue(cellWith({ item_id: CAN.id, count: 2 }), 'nb', ITEMS, NO_DUMP)).toBe(2);
        expect(defense(cellWith({ item_id: CAN.id, count: 2 }), dumpWith({ level: 1 }))).toBe(8);
    });

    it('découpe les animaux seulement si demandé et si c\'est plus avantageux', (): void => {
        const pig: Cell = cellWith({ item_id: PIG.id, count: 1 });
        expect(defense(pig, dumpWith({ level: 2 }))).toBe(7);
        expect(defense(pig, dumpWith({ level: 2, cut_animals: true }))).toBe(16);
        expect(trashValue(pig, 'nb', ITEMS, dumpWith({ level: 2, cut_animals: true }))).toBe(4);
        // La découpe ne donne que 2 objets sans catégorie : l'animal entier vaut plus.
        const angry: Cell = cellWith({ item_id: ANGRY_KITTEN.id, count: 1 });
        expect(defense(angry, dumpWith({ level: 2, cut_animals: true }))).toBe(7);
        expect(trashValue(angry, 'nb', ITEMS, dumpWith({ level: 2, cut_animals: true }))).toBe(1);
    });

    it('recharge les armes à piles et remplit les armes à eau indépendamment', (): void => {
        const cell: Cell = cellWith({ item_id: EMPTY_PILEGUN.id, count: 1 }, { item_id: EMPTY_WATERGUN.id, count: 1 });
        expect(defense(cell, dumpWith({ level: 1 }))).toBe(0);
        expect(defense(cell, dumpWith({ level: 1, load_batteries: true }))).toBe(6);
        expect(defense(cell, dumpWith({ level: 1, fill_water: true }))).toBe(6);
        expect(defense(cell, dumpWith({ level: 1, load_batteries: true, fill_water: true }))).toBe(12);
    });

    it('prend les objets ajoutés à une catégorie sans en avoir la propriété', (): void => {
        expect(trashValue(cellWith({ item_id: WOOD.id, count: 3 }), 'nb', ITEMS, NO_DUMP)).toBe(3);
        expect(defense(cellWith({ item_id: WOOD.id, count: 3 }), dumpWith({ level: 2 }))).toBe(3);
    });
});

describe('dumpUpgradesOf', (): void => {
    it('suppose la Décharge non construite quand l\'état des chantiers est inconnu', (): void => {
        expect(dumpUpgradesOf(null)).toEqual(NO_DUMP);
    });

    it('lit la Boucherie', (): void => {
        expect(dumpUpgradesOf(new Map<string, number>([['item_meat_#00', 0]])).butchery).toBe(true);
    });

    it('lit le niveau de la Décharge et la Décharge humidifiée', (): void => {
        expect(dumpUpgradesOf(new Map<string, number>([['small_trash_#00', 2], ['small_trash_#06', 0]]))).toEqual(dumpWith({ level: 2, humidified: true }));
        expect(dumpUpgradesOf(new Map<string, number>([['small_trash_#00', 1]]))).toEqual(dumpWith({ level: 1 }));
        expect(dumpUpgradesOf(new Map<string, number>())).toEqual(NO_DUMP);
    });
});

describe('DUMP_TRANSFORMATIONS', (): void => {
    it('ne transforme chaque objet que d\'une seule façon', (): void => {
        const sources: string[] = DUMP_TRANSFORMATIONS.map((transformation: { from: string }): string => transformation.from);
        expect(new Set(sources).size).toBe(sources.length);
    });
});
