import { Building } from '../../../_abstract_model/types/building.class';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { Item } from '../../../_abstract_model/types/item.class';
import { NightwatchItemDefDTO, NightwatchPlanDTO, NightwatchWatcherDTO } from '../../nightwatch/nightwatch.types';
import { BuildingPlanContentDTO, isBuildingStep, isPoolTask, PlanItemDTO, PlanPool, PlanRepairKit, PlanTaskDTO, TownBuildingStateDTO } from './plan.types';
import { ResourceCount } from './resources.util';

/** Uid de la Manufacture (−1 PA aux transformations de l'atelier). */
export const MANUFACTURE_UID: string = 'small_factory_#00';
/** Uid des kits : rouge réutilisable (cassé après usage, remis en état à l'atelier), vert à usage unique. */
export const REPAIR_KIT_UIDS: Readonly<Record<PlanRepairKit, string>> = { red: 'repair_kit_#00', green: 'repair_one_#00' };
/** PA d'une transformation à l'atelier sans scie ni Manufacture. */
const WORKSHOP_CONVERSION_PA: number = 3;

/** Manufacture vue par une consigne : identifiant et état en début de journée. */
export interface ManufactureRef {
    id: number;
    built: boolean;
}

/** Objets cassés en banque et dans les sacs. */
export interface BrokenItems {
    bank: number;
    bags: number;
}

/**
 * PA d'une réparation : 1, plus la remise en état du kit rouge à l'atelier.
 * @param {PlanRepairKit} kit Kit utilisé.
 * @param {boolean} saw Une scie est portée à l'atelier.
 * @param {boolean} manufacture Manufacture construite.
 * @returns {number} PA.
 */
export function repairUnitPa(kit: PlanRepairKit, saw: boolean, manufacture: boolean): number {
    return kit === 'green' ? 1 : 1 + WORKSHOP_CONVERSION_PA - (saw ? 1 : 0) - (manufacture ? 1 : 0);
}

/**
 * PA calculés d'une consigne « Réparer les objets » (kit rouge et scie par défaut).
 * @param {PlanTaskDTO} task Consigne.
 * @param {boolean} manufacture Manufacture construite ou terminée avant la consigne.
 * @returns {number} PA.
 */
export function repairTaskPa(task: PlanTaskDTO, manufacture: boolean): number {
    return (task.count ?? 0) * repairUnitPa(task.kit ?? 'red', task.saw ?? true, manufacture);
}

/**
 * Manufacture construite, ou terminée par une étape de la poche placée avant la consigne.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {PlanPool} pool Poche de la consigne.
 * @param {number} index Rang de la consigne dans le programme.
 * @param {ManufactureRef | null} manufacture Manufacture, nulle si la ville ne l'a pas.
 * @returns {boolean} Vrai si elle compte.
 */
export function manufactureBefore(content: BuildingPlanContentDTO, pool: PlanPool, index: number, manufacture: ManufactureRef | null): boolean {
    if (manufacture === null) {
        return false;
    }
    return manufacture.built || content.programs[pool].slice(0, index).some((item: PlanItemDTO): boolean =>
        isBuildingStep(item) && item.kind === 'build' && item.buildingId === manufacture.id && (item.mode ?? 'finish') === 'finish');
}

/**
 * Manufacture de la ville d'après le référentiel et l'état synchronisé.
 * @param {readonly Building[]} buildings Référentiel des chantiers.
 * @param {readonly TownBuildingStateDTO[]} states États synchronisés.
 * @returns {ManufactureRef | null} Référence, nulle si le référentiel ne la contient pas.
 */
export function manufactureRefOf(buildings: readonly Building[], states: readonly TownBuildingStateDTO[]): ManufactureRef | null {
    const building: Building | undefined = buildings.find((candidate: Building): boolean => candidate.uid === MANUFACTURE_UID);
    return building === undefined ? null : { id: building.id, built: states.some((state: TownBuildingStateDTO): boolean => state.buildingId === building.id && state.isBuilt) };
}

/**
 * Manufacture au début du jour suivant : construite si une poche du jour la termine.
 * @param {ManufactureRef | null} manufacture Manufacture au début du jour.
 * @param {BuildingPlanContentDTO} content Contenu du jour.
 * @returns {ManufactureRef | null} Manufacture le lendemain.
 */
export function manufactureAfter(manufacture: ManufactureRef | null, content: BuildingPlanContentDTO): ManufactureRef | null {
    if (manufacture === null || manufacture.built) {
        return manufacture;
    }
    const finished: boolean = (['banned', 'regular'] as const).some((pool: PlanPool): boolean =>
        manufactureBefore(content, pool, content.programs[pool].length, manufacture));
    return finished ? { ...manufacture, built: true } : manufacture;
}

/**
 * Kits verts consommés par les consignes de réparation des deux poches.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {number | null} green_kit_id Identifiant du kit vert, nul s'il est inconnu.
 * @returns {ResourceCount[]} Besoin, vide sans kit vert.
 */
export function repairKitNeeds(content: BuildingPlanContentDTO, green_kit_id: number | null): ResourceCount[] {
    const count: number = [...content.programs.banned, ...content.programs.regular]
        .reduce((sum: number, item: PlanItemDTO): number => sum + (isPoolTask(item) && item.task.kind === 'repair' && item.task.kit === 'green' ? item.task.count ?? 0 : 0), 0);
    return green_kit_id === null || count === 0 ? [] : [{ itemId: green_kit_id, count }];
}

/**
 * Objets cassés en banque.
 * @param {readonly Item[]} bank Objets de la banque.
 * @returns {number} Nombre.
 */
export function brokenInBank(bank: readonly Item[]): number {
    return bank.reduce((sum: number, item: Item): number => sum + (item.is_broken === true ? item.bank_count ?? 0 : 0), 0);
}

/**
 * Objets cassés dans les sacs des citoyens.
 * @param {readonly Citizen[]} citizens Citoyens.
 * @returns {number} Nombre.
 */
export function brokenInBags(citizens: readonly Citizen[]): number {
    return citizens.reduce((sum: number, citizen: Citizen): number => sum + (citizen.bag?.items ?? []).filter((item: Item): boolean => item.is_broken === true).length, 0);
}

/**
 * Objets à réparer après la veille (usage « repair » du référentiel) portés par les veilleurs de la proposition effective d'un jour.
 * @param {readonly NightwatchPlanDTO[]} plans Propositions de veille.
 * @param {number} day Jour de la veille.
 * @param {Readonly<Record<number, NightwatchItemDefDTO>>} items Référentiel des objets de veille.
 * @returns {number} Nombre, 0 sans proposition effective.
 */
export function nightwatchRepairCount(plans: readonly NightwatchPlanDTO[], day: number, items: Readonly<Record<number, NightwatchItemDefDTO>>): number {
    const plan: NightwatchPlanDTO | undefined = plans.find((candidate: NightwatchPlanDTO): boolean => candidate.day === day && candidate.isEffective);
    return (plan?.content.watchers ?? []).reduce((sum: number, watcher: NightwatchWatcherDTO): number =>
        sum + Object.entries(watcher.items).reduce((total: number, [id, count]: [string, number]): number => total + (items[Number(id)]?.usage === 'repair' ? count : 0), 0), 0);
}
