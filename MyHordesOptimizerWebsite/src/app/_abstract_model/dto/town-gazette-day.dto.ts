import { CauseOfDeathDTO } from './cause-of-death.dto';

export interface GazetteEvolutionDTO {
    buildingUid: string;
    level: number;
}

export interface GazetteDeathDTO {
    userId: number;
    name: string;
    causeOfDeath: CauseOfDeathDTO | null;
}

export interface TownGazetteDayDTO {
    day: number;
    attack: number | null;
    defense: number | null;
    waterLost: number | null;
    captured: boolean;
    evolutions: GazetteEvolutionDTO[];
    evolutionsSinceDay: number | null;
    regenDirection: string | null;
    regenLevel: number | null;
    regenRate: number | null;
    deaths: GazetteDeathDTO[];
}
