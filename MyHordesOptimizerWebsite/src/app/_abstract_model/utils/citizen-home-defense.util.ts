import { FORTIFIED_HOMES_BONUS } from '../../my-town/buildings/planning/defense-rules.const';
import { HomeEnum } from '../enum/home.enum';
import { JobEnum } from '../enum/job.enum';
import { Property } from '../enum/property.enum';
import { Citizen } from '../types/citizen.class';
import { HomeWithValue } from '../types/home.class';
import { Item } from '../types/item.class';

/** Objets comptant double dans item_defense (calculate_home_def), en plus du tag 'defence'. */
const DOUBLE_WEIGHT_ITEM_UIDS: readonly string[] = ['soul_blue_#00', 'soul_blue_#01', 'soul_red_#00'];

/**
 * Reconstruit la défense de maison d'un citoyen à partir des composantes connues :
 * baseDef + renfort/clôture (citoyens héroïques uniquement) + Barricades à clouer posées + objets de défense en coffre.
 * Best-effort : d'additionalDefense, seules les Barricades saisies à la main sont reprises, et temporaryDefense n'est pas
 * reconstructible — le résultat est un plancher, jamais un plafond.
 * @param {Citizen} citizen Citoyen.
 * @param {boolean} [fortified_homes] Chantier « Habitations fortifiées » construit : +4 pour tout citoyen.
 * @returns {number} Défense de maison reconstituée.
 */
export function computeReconstructedHomeDefense(citizen: Citizen, fortified_homes: boolean = false): number {
    const isHeroic: boolean = citizen.job?.key !== JobEnum.CITIZEN.key;
    const jobDefense: number = isHeroic ? 2 + (citizen.job?.key === JobEnum.GUARDIAN.key ? 1 : 0) : 0;
    const upgradesDefense: number = isHeroic ? computeUpgradesDefense(citizen) : 0;
    const itemDefense: number = computeItemDefense(citizen);
    const barricades: number | boolean | undefined = homeContentValue(citizen, HomeEnum.BARRICADES);
    const barricadesDefense: number = typeof barricades === 'number' ? Math.max(0, barricades) : 0;
    return (citizen.house_defense ?? 0) + (fortified_homes ? FORTIFIED_HOMES_BONUS : 0) + jobDefense + upgradesDefense + barricadesDefense + itemDefense;
}

function computeUpgradesDefense(citizen: Citizen): number {
    const renfortLevelValue: number | boolean | undefined = homeContentValue(citizen, HomeEnum.HOUSE_DEFENSE);
    const renfortLevel: number = Math.max(0, typeof renfortLevelValue === 'number' ? renfortLevelValue : 0);
    const hasFence: boolean = !!homeContentValue(citizen, HomeEnum.HAS_FENCE);
    return reinforcementDefense(renfortLevel) + (hasFence ? FENCE_DEFENSE : 0);
}

/** Défense de la clôture d'un héros (`calculate_home_def`). */
export const FENCE_DEFENSE: number = 3;

/**
 * Défense des renforts d'un héros selon leur niveau (`calculate_home_def`) : +1 par niveau jusqu'à 6, +2 au-delà.
 * @param {number} level Niveau des renforts.
 * @returns {number} Défense.
 */
export function reinforcementDefense(level: number): number {
    return level <= 6 ? level : 6 + 2 * (level - 6);
}

function homeContentValue(citizen: Citizen, element: HomeEnum): number | boolean | undefined {
    const entry: HomeWithValue | undefined = citizen.home?.content
        ?.find((content: HomeWithValue) => content.element?.key === element.key);
    return entry?.value;
}

function computeItemDefense(citizen: Citizen): number {
    const items: Item[] = citizen.chest?.items ?? [];
    // Le jeu écarte les objets de défense cassés, mais compte les âmes cassées ou non.
    return items.reduce((total: number, item: Item) => {
        if (!item.is_broken && item.properties.some((property: Property) => property?.key === Property.DEFENCE.key)) {
            return total + 1;
        }
        if (DOUBLE_WEIGHT_ITEM_UIDS.includes(item.uid)) {
            return total + 2;
        }
        return total;
    }, 0);
}
