import { CitizenDTO } from './citizen.dto';
import { ItemCountShortDTO } from './item-count-short.dto';
import { UpdateInfoDTO } from './update-info.dto';

export interface CellDTO {
    cellId: number;
    x: number;
    y: number;
    displayX: number;
    displayY: number;
    isTown: boolean;
    isVisitedToday: boolean;
    isNeverVisited: boolean;
    dangerLevel: number;
    idRuin: number;
    isDryed: boolean;
    nbZombie: number;
    nbZombieKilled: number;
    nbHero: number;
    isRuinCamped: boolean;
    isRuinDryed: boolean;
    nbRuinDig: number;
    totalSucces: number;
    averagePotentialRemainingDig: number;
    maxPotentialRemainingDig: number;
    /** Zone excavée par un fouineur (capacité héroïque) ; null tant que MHO ne l'a pas relevé. */
    isExcavated: boolean | null;
    /** Niveau d'abondance de la zone relevé par un fouineur, de 0 (épuisée) à 3 (abondante) */
    scavZoneLevel: number | null;
    /** Niveau d'exploration de la zone relevé par un éclaireur, de 0 à 3 */
    scoutZoneLevel: number | null;
    /** Nombre de passages d'éclaireur sur la zone (0 à 15) ; absent ou null s'il n'a pas été saisi */
    scoutVisits?: number | null;
    /** Estimation bruitée du nombre de zombies, issue du radar d'un éclaireur voisin */
    scoutEstimationZombie: number | null;
    /** Borne basse du nombre réel de zombies déduite de l'estimation */
    scoutEstimationMin: number | null;
    /** Borne haute du nombre réel de zombies déduite de l'estimation */
    scoutEstimationMax: number | null;
    /** Fraîcheur propre à l'estimation, à comparer à lastUpdateInfo */
    scoutEstimationLastUpdateInfo: UpdateInfoDTO | null;
    lastUpdateInfo: UpdateInfoDTO;
    items: ItemCountShortDTO[];
    citizens: CitizenDTO[];
    nbKm: number;
    nbPa: number;
    zoneRegen?: string;
    note: string;
    nbRuinSuccess: number;
    nbERuinBlue: number;
    nbERuinYellow: number;
    nbERuinViolet: number;
    /** Aménagement de la zone pour le camping, au jour de la ville ; absent ou null si rien n'a été saisi. */
    campImprovementLevel?: number | null;
    /** Jour de la dernière saisie de l'aménagement. */
    campImprovementDay?: number | null;
}

/** Radar du fouineur : true signifie que la case voisine est épuisée */
export interface ScavNextCellsDTO {
    north: boolean | null;
    south: boolean | null;
    east: boolean | null;
    west: boolean | null;
}

/** Radar de l'éclaireur : estimation du nombre de zombies sur la case voisine */
export interface ScoutNextCellsDTO {
    north: number | null;
    south: number | null;
    east: number | null;
    west: number | null;
}

export interface SaveCellDTO {
    x: number;
    y: number;
    isDryed: boolean;
    scavZoneLevel: number | null;
    scoutZoneLevel: number | null;
    /** null = inconnu : l'API efface le nombre enregistré */
    scoutVisits: number | null;
    scavNextCells: ScavNextCellsDTO | null;
    scoutNextCells: ScoutNextCellsDTO | null;
    nbZombie: number;
    nbZombieKilled: number;
    isRuinCamped: boolean;
    items: ItemCountShortDTO[];
    /** Citoyens placés sur la case. */
    citizens: number[];
    /** Citoyens retirés de la case : position inconnue s'ils y sont encore. */
    removedCitizens: number[];
    note: string;
    nbRuinDig: number;
    isRuinDryed: boolean;
    nbRuinSuccess: number;
    nbERuinBlue: number;
    nbERuinYellow: number;
    nbERuinViolet: number;
}
