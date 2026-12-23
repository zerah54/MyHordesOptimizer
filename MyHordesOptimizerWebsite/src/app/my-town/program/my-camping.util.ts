import {
    CampingCamperNightDTO,
    CampingNightDTO,
    CampingPlanDTO,
    CampingPlansDTO,
    CampingSimulationDTO,
    CampingSpotDTO,
    CampingSpotNightDTO
} from '../campings/campings.types';
import { rankOf, spotOfCamper } from '../campings/campings.util';

/** Ma place dans une nuit de camping. */
export interface MyCampingPlace {
    readonly spot: CampingSpotDTO;
    /** Rang dans l'ordre de cachette, à partir de 0. */
    readonly rank: number;
}

/**
 * Nuit retenue pour la ville : celle du scénario retenu, ou celle déjà passée, commune à tous.
 * @param {CampingPlansDTO} plans Scénarios et plans de la ville.
 * @param {number} day Jour.
 * @returns {CampingPlanDTO | null} Nuit, nulle si rien n'est prévu ce jour-là.
 */
export function retainedNight({ plans, simulations, townDay: town_day }: CampingPlansDTO, day: number): CampingPlanDTO | null {
    const retained_id: number | null = retainedSimulationId(simulations);
    return plans.find((plan: CampingPlanDTO): boolean => plan.day === day && (day < town_day || plan.simulationId === retained_id)) ?? null;
}

export function retainedSimulationId(simulations: readonly CampingSimulationDTO[]): number | null {
    return simulations.find((simulation: CampingSimulationDTO): boolean => simulation.isRetained)?.id ?? null;
}

export function myCampingPlace(plan: CampingPlanDTO, user_id: number): MyCampingPlace | null {
    const spot: CampingSpotDTO | null = spotOfCamper(plan.content, user_id);
    return spot === null ? null : { spot, rank: rankOf(spot, user_id) };
}

/** Calcul de la nuit pour un campeur ; nul s'il manque. */
export function camperNight(night: CampingNightDTO | null, user_id: number): CampingCamperNightDTO | null {
    return night?.spots.flatMap((spot: CampingSpotNightDTO): readonly CampingCamperNightDTO[] => spot.campers)
        .find((camper: CampingCamperNightDTO): boolean => camper.userId === user_id) ?? null;
}
