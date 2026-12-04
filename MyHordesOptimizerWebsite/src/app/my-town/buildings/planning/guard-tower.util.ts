import { DailyActionEnum } from '../../../_abstract_model/enum/daily-action.enum';
import { JobEnum } from '../../../_abstract_model/enum/job.enum';
import { BuildingPlanContentDTO, PlanCitizenDTO, PlanTaskDTO } from './plan.types';

/** Uid de la Tour des gardiens. */
export const GUARD_TOWER_UID: string = 'small_watchmen_#00';
/** Défense temporaire maximale de la tour par jour (réglage par défaut des villes, `guard_tower.max_def`). */
export const GUARD_TOWER_MAX: number = 150;
/** Gain d'un passage : `guard_tower.per_use` pour un gardien, la moitié pour les autres. */
const GUARDIAN_GAIN: number = 10;
const OTHER_GAIN: number = 5;

/** Usage de la tour sur la journée, en défense brute (avant échelle). */
export interface GuardTowerUsage {
    /** Passages déjà faits (déjà dans la défense du jeu). */
    done: number;
    /** Passages prévus restants, bornés au plafond. */
    planned: number;
    max: number;
}

/** Citoyen vu par la tour : métier. */
interface GuardTowerCitizen {
    userId: number;
    jobKey?: string | null;
}

/**
 * Défense d'un passage à la tour.
 * @param {GuardTowerCitizen} citizen Citoyen.
 * @returns {number} 10 pour un gardien, 5 sinon (métier inconnu compris).
 */
function passageGain(citizen: GuardTowerCitizen): number {
    return citizen.jobKey === JobEnum.GUARDIAN.key ? GUARDIAN_GAIN : OTHER_GAIN;
}

/**
 * Passages faits et prévus à la tour : un prévu = consigne « Organiser les défenses » d'un citoyen qui ne l'a pas encore faite.
 * @param {BuildingPlanContentDTO} content Contenu (consignes réparties).
 * @param {GuardTowerCitizen[]} citizens Citoyens vivants.
 * @param {ReadonlySet<number>} done_ids Citoyens qui l'ont déjà faite ce jour.
 * @returns {GuardTowerUsage} Usage borné au plafond.
 */
export function guardTowerUsage(content: BuildingPlanContentDTO, citizens: GuardTowerCitizen[], done_ids: ReadonlySet<number>): GuardTowerUsage {
    const planned_ids: Set<number> = new Set<number>(content.citizens
        .filter((entry: PlanCitizenDTO): boolean => entry.tasks.some((task: PlanTaskDTO): boolean => task.kind === 'action' && task.ref === DailyActionEnum.HOME_DEFBUFF.key))
        .map((entry: PlanCitizenDTO): number => entry.userId));
    const sum = (keep: (citizen: GuardTowerCitizen) => boolean): number =>
        citizens.filter(keep).reduce((total: number, citizen: GuardTowerCitizen): number => total + passageGain(citizen), 0);
    const done: number = Math.min(GUARD_TOWER_MAX, sum((citizen: GuardTowerCitizen): boolean => done_ids.has(citizen.userId)));
    const planned: number = Math.min(GUARD_TOWER_MAX - done, sum((citizen: GuardTowerCitizen): boolean => planned_ids.has(citizen.userId) && !done_ids.has(citizen.userId)));
    return { done, planned, max: GUARD_TOWER_MAX };
}
