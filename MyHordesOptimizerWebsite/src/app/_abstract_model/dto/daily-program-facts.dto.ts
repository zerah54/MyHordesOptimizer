import { CitizenDTO } from './citizen.dto';
import { CitizenExpeditionDTO } from './citizen-expedition.dto';

/** Faits du jour qui décident de l'affichage de « Mon programme ». */
export interface DailyProgramFactsDTO {
    isCitizen: boolean;
    hasEffectivePlan: boolean;
    isPlaced: boolean;
    /** A sa place dans la nuit de camping retenue pour ce jour. */
    isCamper: boolean;
    openPlaces: CitizenExpeditionDTO[];
    me: CitizenDTO | null;
}
