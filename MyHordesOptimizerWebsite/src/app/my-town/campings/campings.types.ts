import { CampingOddsDTO } from '../../_abstract_model/dto/camping-odds.dto';
import { UpdateInfoDTO } from '../../_abstract_model/dto/update-info.dto';

/** Limite de l'API : campeurs d'un même lieu. */
export const MAX_SPOT_CAMPERS: number = 16;
/** Points d'aménagement d'une amélioration : le jeu compte en points, les joueurs en améliorations. */
export const POINTS_PER_IMPROVEMENT: number = 5;

/** Campeur d'un lieu ; un citoyen n'est que dans un lieu du plan. */
export interface CampingSpotCamperDTO {
    readonly userId: number;
    readonly tomb: boolean;
    /** Objets de camping portés ; nul = ceux du sac. */
    readonly objects: number | null;
    /** Tenue de camouflage portée ; nul = d'après le sac. */
    readonly vest: boolean | null;
    readonly instructions: string | null;
}

/** Lieu de camping : une case et ses campeurs, dans l'ordre où ils se cachent. */
export interface CampingSpotDTO {
    readonly id: number;
    /** Case, dans le repère de la carte (`Cell.x`, `Cell.y`). */
    readonly x: number;
    readonly y: number;
    /** Nom du groupe ; nul = nom de la case. */
    readonly label: string | null;
    /** Préparation du lieu terminée. */
    readonly isDone: boolean;
    /** Aménagement au début du jour, en points ; nul = déduit de la case et des nuits précédentes. */
    readonly previousImprovement: number | null;
    /** Améliorations simples prévues. */
    readonly improvements: number;
    /** Objets de défense à installer. */
    readonly defenseObjects: number;
    /** Zombies sur la case ; nul = nombre connu de la carte. */
    readonly zombies: number | null;
    readonly instructions: string | null;
    readonly campers: readonly CampingSpotCamperDTO[];
}

/** Hypothèses de la nuit. */
export interface CampingSettingsDTO {
    /** Phare construit ; nul = état réel de la ville. */
    readonly phare: boolean | null;
    /** Dévastation prévue, tant que l'état réel de la ville ce jour-là n'est pas connu. */
    readonly devastated: boolean | null;
    /** Les campeurs se cachent de nuit (à partir de 19 h). */
    readonly night: boolean;
}

export interface CampingPlanContentDTO extends CampingSettingsDTO {
    readonly spots: readonly CampingSpotDTO[];
}

/** Scénario de camping massif : une suite de nuits, dont un seul est retenu pour la ville. */
export interface CampingSimulationDTO {
    readonly id: number;
    readonly name: string;
    readonly isRetained: boolean;
}

export interface CampingPlanDTO {
    readonly id: number;
    /** Nul pour une nuit passée dont le scénario a été supprimé. */
    readonly simulationId: number | null;
    readonly day: number;
    readonly version: number;
    readonly content: CampingPlanContentDTO;
    readonly lastUpdateInfo?: UpdateInfoDTO | null;
}

/** Nuit supprimée d'un scénario. */
export interface CampingDeletedDayDTO {
    readonly simulationId: number;
    readonly day: number;
}

export interface CampingPlansDTO {
    readonly access: { readonly isCitizen: boolean; readonly canEdit: boolean };
    /** Jour courant de la ville : les jours précédents ne se modifient plus. */
    readonly townDay: number;
    readonly simulations: readonly CampingSimulationDTO[];
    /** Nuits passées retenues, communes à tous les scénarios, puis celles de chaque scénario à partir du jour courant. */
    readonly plans: readonly CampingPlanDTO[];
}

/** Objets prévus dans le plan, face à ceux de la ville. */
export interface CampingStockDTO {
    readonly planned: number;
    readonly bags: number;
    readonly chests: number;
    readonly bank: number;
    /** Au sol, dans le désert. */
    readonly map: number;
}

/** Origine de l'aménagement de départ : inconnu, saisi sur la case de la carte, reste des nuits du plan, saisi dans le plan. */
export type CampingImprovementSource = 'None' | 'Cell' | 'Plan' | 'Manual';

export interface CampingCamperNightDTO {
    readonly userId: number;
    /** Mort : hors du calcul. */
    readonly isDead: boolean;
    /** Campings déjà faits avant cette nuit, `plannedNights` compris. */
    readonly campings: number;
    /** Nuits du plan antérieures à celle-ci où le citoyen campe. */
    readonly plannedNights: number;
    readonly objects: number;
    readonly vest: boolean;
    /** Niveau de Repos ; nul = inconnu. */
    readonly recluseLevel: number | null;
    /** Nul pour un mort. */
    readonly odds: CampingOddsDTO | null;
}

/**
 * Consigne qui découle du plan d'un lieu : objets de défense avant les améliorations simples (refusés à partir de 50 points) ou après si
 * tout ne passe que dans cet ordre, tombe et objets de camping au dernier qui se cache quand les campeurs sont interchangeables.
 */
export type CampingHint = 'DefenseObjectsFirst' | 'DefenseObjectsLast' | 'LastTakesTomb' | 'LastTakesObjects' | 'LastTakesTombAndObjects';

export interface CampingSpotNightDTO {
    readonly spotId: number;
    readonly distance: number;
    readonly zombies: number;
    /** Places dans le bâtiment : 0 sans bâtiment, -1 sans limite. */
    readonly capacity: number;
    /** Aménagement au début du jour, en points. */
    readonly previousImprovement: number;
    readonly previousImprovementSource: CampingImprovementSource;
    /** Aménagement de la nuit, une fois le prévu réalisé, en points. */
    readonly improvement: number;
    /** Aménagement restant le lendemain, en points. */
    readonly nextImprovement: number;
    /** Aménagements prévus que le jeu refusera (case déjà à 50 points). */
    readonly refusedImprovements: number;
    readonly expectedSurvivors: number;
    /** Ordre de cachette qui sauve plus de monde ; vide si l'ordre actuel est le meilleur. */
    readonly bestOrder: readonly number[];
    readonly bestExpectedSurvivors: number;
    readonly hints: readonly CampingHint[];
    readonly campers: readonly CampingCamperNightDTO[];
}

/** Calcul d'une nuit de camping. */
export interface CampingNightDTO {
    readonly day: number;
    readonly phare: boolean;
    readonly devastated: boolean;
    /** Ville réellement dévastée ce jour-là : le plan n'y change plus rien. */
    readonly isTownDevastated: boolean;
    readonly campersCount: number;
    readonly expectedSurvivors: number;
    /** Campeurs dont la chance n'atteint pas leur plafond. */
    readonly campersBelowCap: number;
    /** PA de camping : améliorations, objets de défense installés et tombes. */
    readonly actionPoints: number;
    readonly campItems: CampingStockDTO;
    readonly defenseObjects: CampingStockDTO;
    readonly spots: readonly CampingSpotNightDTO[];
}

/** Plan d'un jour et son calcul, renvoyés après chaque modification. */
export interface CampingDayDTO {
    readonly plan: CampingPlanDTO;
    readonly night: CampingNightDTO;
}

/** Lieu à enregistrer, sans ses campeurs ; `id` nul = ajout. */
export type CampingSpotRequestDTO = Omit<CampingSpotDTO, 'id' | 'campers'> & { readonly id: number | null };

/** Place et réglages d'un campeur ; `rank` nul = garder sa place, ou se cacher en dernier dans un nouveau lieu. */
export type CampingCamperRequestDTO = Omit<CampingSpotCamperDTO, 'userId'> & { readonly spotId: number; readonly rank: number | null };

/** But d'une proposition : tout le monde à son plafond pour le moins de PA, ou de même puis chaque case montée à 10,8 améliorations. */
export type CampingSuggestionGoal = 'Night' | 'NextNights';

/** Ce qu'il faut proposer, et les limites de toute la nuit, lieux non concernés compris. */
export interface CampingSuggestionRequestDTO {
    readonly goal: CampingSuggestionGoal;
    /** Seul lieu concerné ; nul = tous ceux qui ne sont pas prêts. */
    readonly spotId: number | null;
    readonly defenseObjects: number;
    readonly campItems: number;
    readonly campItemsPerCamper: number;
    /** PA à ne pas dépasser ; nul = sans limite. */
    readonly actionPoints: number | null;
}

/** Aménagements d'un lieu, tombes et objets de camping de ses campeurs. */
export interface CampingSpotEquipmentDTO extends Pick<CampingSpotDTO, 'improvements' | 'defenseObjects'> {
    readonly spotId: number;
    readonly campers: readonly Pick<CampingSpotCamperDTO, 'userId' | 'tomb' | 'objects'>[];
}

/** Équipement proposé pour une nuit ; rien n'est enregistré. */
export interface CampingSuggestionDTO {
    /** Version du plan dont part la proposition. */
    readonly version: number;
    readonly spots: readonly CampingSpotEquipmentDTO[];
    /** Calcul de la nuit avec la proposition. */
    readonly night: CampingNightDTO;
}

/** Équipement d'un lieu à enregistrer, avec ses consignes. */
export type CampingSpotEquipmentRequestDTO = CampingSpotEquipmentDTO & Pick<CampingSpotDTO, 'instructions'>;
