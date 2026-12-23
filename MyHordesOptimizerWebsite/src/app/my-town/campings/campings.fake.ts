import { JobEnum } from '../../_abstract_model/enum/job.enum';
import { CampingBonus } from '../../_abstract_model/types/camping-bonus.class';
import { Cell } from '../../_abstract_model/types/cell.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import {
    CampingCamperNightDTO,
    CampingDayDTO,
    CampingNightDTO,
    CampingPlanContentDTO,
    CampingSimulationDTO,
    CampingSpotCamperDTO,
    CampingSpotDTO,
    CampingSpotNightDTO,
    CampingStockDTO
} from './campings.types';

/** Données de test de la page Campings. */

const EMPTY_STOCK: CampingStockDTO = { planned: 0, bags: 0, chests: 0, bank: 0, map: 0 };

export function fakeCamper(user_id: number, overrides: Partial<CampingSpotCamperDTO> = {}): CampingSpotCamperDTO {
    return { userId: user_id, tomb: false, objects: null, vest: null, instructions: null, ...overrides };
}

export function fakeSpot(id: number, camper_ids: readonly number[] = [], overrides: Partial<CampingSpotDTO> = {}): CampingSpotDTO {
    return {
        id, x: id, y: 0, label: null, isDone: false, previousImprovement: null, improvements: 0, defenseObjects: 0, zombies: null, instructions: null,
        campers: camper_ids.map((user_id: number): CampingSpotCamperDTO => fakeCamper(user_id)), ...overrides
    };
}

export function fakeContent(spots: readonly CampingSpotDTO[] = []): CampingPlanContentDTO {
    return { phare: null, devastated: null, night: true, spots };
}

export function fakeCamperNight(user_id: number, overrides: Partial<CampingCamperNightDTO> = {}): CampingCamperNightDTO {
    return {
        userId: user_id, isDead: false, campings: 0, plannedNights: 0, objects: 0, vest: false, recluseLevel: null,
        odds: { probability: 72, boundedProbability: 72, maxProbability: 90, label: { fr: 'Correct' } }, ...overrides
    };
}

export function fakeSpotNight(spot: CampingSpotDTO, overrides: Partial<CampingSpotNightDTO> = {}): CampingSpotNightDTO {
    return {
        spotId: spot.id, distance: 5, zombies: 0, capacity: 0, previousImprovement: 0, previousImprovementSource: 'None', improvement: 0, nextImprovement: 0,
        refusedImprovements: 0, expectedSurvivors: 0, bestOrder: [], bestExpectedSurvivors: 0, hints: [],
        campers: spot.campers.map((camper: CampingSpotCamperDTO): CampingCamperNightDTO => fakeCamperNight(camper.userId)), ...overrides
    };
}

export function fakeNight(day: number, spots: readonly CampingSpotNightDTO[], overrides: Partial<CampingNightDTO> = {}): CampingNightDTO {
    return {
        day, phare: false, devastated: false, isTownDevastated: false, campersCount: 0, expectedSurvivors: 0, campersBelowCap: 0, actionPoints: 0,
        campItems: EMPTY_STOCK, defenseObjects: EMPTY_STOCK, spots, ...overrides
    };
}

/** Jour enregistré du scénario 1 (ou `simulation_id`), avec un calcul par lieu. */
export function fakeDay(day: number, content: CampingPlanContentDTO, version: number = 1, spot_nights?: readonly CampingSpotNightDTO[], simulation_id: number = 1): CampingDayDTO {
    return {
        plan: { id: simulation_id * 100 + day, simulationId: simulation_id, day, version, content },
        night: fakeNight(day, spot_nights ?? content.spots.map((spot: CampingSpotDTO): CampingSpotNightDTO => fakeSpotNight(spot)))
    };
}

export function fakeSimulation(id: number, name: string, is_retained: boolean = false): CampingSimulationDTO {
    return { id, name, isRetained: is_retained };
}

export function fakeCitizen(id: number, name: string, job: JobEnum = JobEnum.GUARDIAN, is_dead: boolean = false): Citizen {
    return Object.assign(new Citizen(), { id, name, job, is_dead });
}

export function fakeCell(x: number, ruin_id: number | undefined, overrides: Partial<Cell> = {}): Cell {
    return Object.assign(new Cell(), { x, y: 0, displayed_x: x, displayed_y: -3, nb_km: x, ruin_id, is_town: false, ...overrides });
}

export function fakeRuin(id: number, label: string, overrides: Partial<Ruin> = {}): Ruin {
    return Object.assign(new Ruin(), { id, label: { fr: label }, ...overrides });
}

/** Points de base d'une case : 5 dans le désert, 1 de plus par km. */
export function fakeBonus(): CampingBonus {
    return Object.assign(new CampingBonus(), { desert_bonus: 5, dist_chances: Array.from({ length: 20 }, (_: unknown, distance: number): number => distance) });
}
