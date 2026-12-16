import { Pipe, PipeTransform } from '@angular/core';

import { Property } from '../../../../../_abstract_model/enum/property.enum';
import { Cell } from '../../../../../_abstract_model/types/cell.class';
import { Item } from '../../../../../_abstract_model/types/item.class';
import { MapOptions } from '../../../map.component';

/** Décharge. */
const DUMP_UID: string = 'small_trash_#00';
/** Décharge humidifiée : +1 point par objet jeté. */
const HUMIDIFIED_DUMP_UID: string = 'small_trash_#06';
/** Boucherie : permet de découper les animaux. */
const BUTCHERY_UID: string = 'item_meat_#00';

/** Catégorie d'objets jetables à la Décharge. */
interface DumpCategory {
    /** Propriété d'objet qui rend l'objet jetable. */
    property: string;
    /** Objets jetables dans la catégorie sans en avoir la propriété. */
    added_uids: readonly string[];
    /** Défense ajoutée à chaque objet à partir de `level`. */
    bonus: number;
    /** Niveau d'évolution de la Décharge requis pour le bonus. */
    level: number;
}

/** Recopie de `DumpUpgradesCheckListener::getDumpItemDef` (jeu), dans son ordre : la dernière catégorie qui correspond donne la valeur. */
const DUMP_CATEGORIES: readonly DumpCategory[] = [
    { property: 'weapon', added_uids: ['machine_gun_#00', 'gun_#00', 'chair_basic_#00', 'machine_1_#00', 'machine_2_#00', 'machine_3_#00', 'pc_#00'], bonus: 5, level: 1 },
    { property: 'defence', added_uids: [], bonus: 2, level: 2 },
    { property: 'food', added_uids: [], bonus: 3, level: 1 },
    { property: 'pet', added_uids: ['tekel_#00', 'pet_dog_#00'], bonus: 6, level: 2 },
    { property: 'wood', added_uids: ['wood_bad_#00', 'wood2_#00'], bonus: 1, level: 3 },
    { property: 'metal', added_uids: ['metal_bad_#00', 'metal_#00'], bonus: 1, level: 3 }
];

/** Transformation qu'un objet peut subir avant d'être jeté. */
export type DumpTransformationKind = 'can' | 'cut' | 'battery' | 'water';

/** Objet transformé en `count` exemplaires de `to`, d'après les actions du jeu (`ActionDataService`). */
export interface DumpTransformation {
    kind: DumpTransformationKind;
    from: string;
    to: string;
    count: number;
}

/** Ouverture des conserves, découpe à la Boucherie, recharge en pile, remplissage en eau (le Jerrygun en Jerrycan). */
export const DUMP_TRANSFORMATIONS: readonly DumpTransformation[] = [
    { kind: 'can', from: 'can_#00', to: 'can_open_#00', count: 1 },
    { kind: 'cut', from: 'pet_chick_#00', to: 'undef_#00', count: 2 },
    { kind: 'cut', from: 'pet_rat_#00', to: 'undef_#00', count: 2 },
    { kind: 'cut', from: 'pet_pig_#00', to: 'undef_#00', count: 4 },
    { kind: 'cut', from: 'pet_snake_#00', to: 'meat_#00', count: 4 },
    { kind: 'cut', from: 'pet_cat_#00', to: 'meat_#00', count: 2 },
    { kind: 'cut', from: 'tekel_#00', to: 'meat_#00', count: 2 },
    { kind: 'cut', from: 'pet_dog_#00', to: 'meat_#00', count: 2 },
    { kind: 'cut', from: 'angryc_#00', to: 'flesh_#00', count: 2 },
    { kind: 'battery', from: 'pilegun_empty_#00', to: 'pilegun_#00', count: 1 },
    { kind: 'battery', from: 'pilegun_up_empty_#00', to: 'pilegun_up_#00', count: 1 },
    { kind: 'battery', from: 'big_pgun_empty_#00', to: 'big_pgun_#00', count: 1 },
    { kind: 'battery', from: 'mixergun_empty_#00', to: 'mixergun_#00', count: 1 },
    { kind: 'battery', from: 'chainsaw_empty_#00', to: 'chainsaw_#00', count: 1 },
    { kind: 'battery', from: 'taser_empty_#00', to: 'taser_#00', count: 1 },
    { kind: 'battery', from: 'lpoint_#00', to: 'lpoint4_#00', count: 1 },
    { kind: 'water', from: 'watergun_empty_#00', to: 'watergun_3_#00', count: 1 },
    { kind: 'water', from: 'watergun_opt_empty_#00', to: 'watergun_opt_5_#00', count: 1 },
    { kind: 'water', from: 'jerrygun_off_#00', to: 'jerrygun_#00', count: 1 }
];

/** Évolutions de la Décharge qui changent la défense apportée, et transformations à simuler. */
export interface DumpUpgrades {
    /** Niveau d'évolution, 0 si la Décharge n'est pas construite. */
    level: number;
    humidified: boolean;
    butchery: boolean;
    /** Animaux comptés découpés, quand cela rapporte plus. */
    cut_animals: boolean;
    /** Armes à piles comptées chargées. */
    load_batteries: boolean;
    /** Armes à eau comptées remplies. */
    fill_water: boolean;
}

/** Décharge non construite : 1 point par objet. */
export const NO_DUMP: DumpUpgrades = { level: 0, humidified: false, butchery: false, cut_animals: false, load_batteries: false, fill_water: false };

/**
 * Évolutions de la Décharge d'après les chantiers construits ; inconnus, ils sont supposés non construits.
 * @param {ReadonlyMap<string, number> | null} levels Niveau par uid des chantiers construits.
 * @returns {DumpUpgrades} Évolutions.
 */
export function dumpUpgradesOf(levels: ReadonlyMap<string, number> | null): DumpUpgrades {
    if (levels === null) return NO_DUMP;
    return { ...NO_DUMP, level: levels.get(DUMP_UID) ?? 0, humidified: levels.has(HUMIDIFIED_DUMP_UID), butchery: levels.has(BUTCHERY_UID) };
}

/**
 * Défense d'un objet jeté à la Décharge, comme le jeu la calcule.
 * @param {Item} item Objet.
 * @param {DumpUpgrades} dump Évolutions de la Décharge.
 * @returns {number} Défense, 0 si l'objet n'est pas jetable.
 */
export function dumpItemDefense(item: Item, dump: DumpUpgrades): number {
    let defense: number = 0;
    for (const category of DUMP_CATEGORIES) {
        if (item.properties.some((property: Property | undefined): boolean => property?.key === category.property) || category.added_uids.includes(item.uid)) {
            defense = 1 + (dump.level >= category.level ? category.bonus : 0);
        }
    }
    return defense > 0 && dump.humidified ? defense + 1 : defense;
}

/**
 * Transformation simulée pour l'objet, selon les options.
 * @param {string} uid Uid de l'objet.
 * @param {DumpUpgrades} dump Évolutions et transformations demandées.
 * @returns {DumpTransformation | undefined} Transformation, aucune si elle n'est pas demandée.
 */
function enabledTransformation(uid: string, dump: DumpUpgrades): DumpTransformation | undefined {
    const transformation: DumpTransformation | undefined = DUMP_TRANSFORMATIONS.find((candidate: DumpTransformation): boolean => candidate.from === uid);
    if (!transformation) return undefined;
    switch (transformation.kind) {
        case 'can': return transformation;
        case 'cut': return dump.cut_animals ? transformation : undefined;
        case 'battery': return dump.load_batteries ? transformation : undefined;
        case 'water': return dump.fill_water ? transformation : undefined;
    }
}

/**
 * Objets jetés et défense apportée pour un exemplaire, transformé si cela rapporte plus.
 * @param {Item} item Objet.
 * @param {Item[]} items Référentiel des objets.
 * @param {DumpUpgrades} dump Évolutions et transformations demandées.
 * @returns {{ count: number, defense: number }} Objets jetables et défense.
 */
function dumpOutcome(item: Item, items: Item[], dump: DumpUpgrades): { count: number, defense: number } {
    const defense: number = dumpItemDefense(item, dump);
    const outcome: { count: number, defense: number } = { count: defense > 0 ? 1 : 0, defense };
    const transformation: DumpTransformation | undefined = enabledTransformation(item.uid, dump);
    const target: Item | undefined = transformation ? items.find((candidate: Item): boolean => candidate.uid === transformation.to) : undefined;
    if (!transformation || !target) return outcome;
    const transformed_defense: number = dumpItemDefense(target, dump) * transformation.count;
    return transformed_defense > defense ? { count: transformation.count, defense: transformed_defense } : outcome;
}

/**
 * Valeur « décharge » d'une zone : nombre d'objets jetables, ou défense qu'ils apporteraient.
 * @param {Cell} cell Zone.
 * @param {MapOptions['trash_mode']} mode Nombre d'objets ou défense.
 * @param {Item[]} items Référentiel des objets.
 * @param {DumpUpgrades} dump Évolutions et transformations demandées.
 * @returns {number} Valeur.
 */
export function trashValue(cell: Cell, mode: MapOptions['trash_mode'], items: Item[], dump: DumpUpgrades): number {
    if (!cell) return 0;

    let value: number = 0;
    for (const short_item of cell.items) {
        if (short_item.is_broken) continue;
        const item: Item | undefined = items.find((candidate: Item): boolean => candidate.id === short_item.item_id);
        if (!item) continue;
        const outcome: { count: number, defense: number } = dumpOutcome(item, items, dump);
        value += (mode === 'def' ? outcome.defense : outcome.count) * short_item.count;
    }
    return value;
}

@Pipe({
    name: 'trashValue'
})
export class TrashValuePipe implements PipeTransform {
    public transform(cell: Cell, mode: MapOptions['trash_mode'], items: Item[], dump: DumpUpgrades): number {
        return trashValue(cell, mode, items, dump);
    }
}
