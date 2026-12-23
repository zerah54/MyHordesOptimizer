/** Repas ou protection d'une goule un jour donné. */
export type GhoulMealKey = 'cadaver' | 'hmeat' | 'bone_meat' | 'devour' | 'corpse' | 'protection';

export interface GhoulSettingsDTO {
    /** Premier jour prévu en chaos ou dévasté ; nul = aucun. Sans effet sur les jours dont l'état réel est connu. */
    chaosDay: number | null;
}

/** État réel de la ville, enregistré à la première mise à jour de chaque jour. */
export interface GhoulTownStateDTO {
    /** Dernier jour connu sans chaos ni dévastation ; vaut aussi pour les jours précédents. */
    lastNormalDay: number | null;
    /** Premier jour connu en chaos ou dévasté ; vaut aussi pour les jours suivants. */
    chaosDay: number | null;
}

export interface GhoulDayMealsDTO {
    day: number;
    meals: GhoulMealKey[];
}

/** Jours suivis d'une goule. */
export interface GhoulRequestDTO {
    /** Jour de goulification : la voracité part de 0. */
    startDay: number;
    /** Dernier jour suivi (goule morte ou guérie) ; nul = suivi en cours. */
    endDay: number | null;
}

export interface GhoulDTO extends GhoulRequestDTO {
    userId: number;
    days: GhoulDayMealsDTO[];
}

/** Suivi des goules d'une ville, entièrement déclaratif. */
export interface GhoulTrackingDTO {
    settings: GhoulSettingsDTO;
    townState: GhoulTownStateDTO;
    ghouls: GhoulDTO[];
}
