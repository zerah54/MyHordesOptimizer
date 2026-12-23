import { GhoulDayMealsDTO, GhoulDTO, GhoulMealKey, GhoulSettingsDTO, GhoulTownStateDTO } from '../../../_abstract_model/dto/ghoul.dto';

// Règles du jeu : NightlyHandler.php (mort testée avant la hausse de la nuit) et InventoryAwareController.php.

/** Au-delà de cette voracité, la goule meurt de faim à l'attaque. */
export const GHOUL_MAX_SAFE_VORACITY: number = 40;

const NIGHT_INCREASE: number = 25;
const NIGHT_INCREASE_CHAOS: number = 15;

/** Au plus trois nuits sans manger pour dépasser 40 (15 par nuit depuis 0), plus une marge. */
const DAYS_UNTIL_STARVING: number = 5;

/** Repas proposés, dans l'ordre d'affichage. */
export const GHOUL_MEAL_KEYS: readonly GhoulMealKey[] = ['hmeat', 'cadaver', 'bone_meat', 'devour', 'corpse', 'protection'];

/** Objets mangés : ils prennent le repas du jour, donc un seul par jour. */
const DAILY_MEALS: ReadonlySet<GhoulMealKey> = new Set<GhoulMealKey>(['hmeat', 'cadaver', 'bone_meat']);

/** Points de voracité retirés par chaque repas. */
export const GHOUL_MEAL_REDUCTIONS: Readonly<Record<GhoulMealKey, number>> = {
    hmeat: 15,
    cadaver: 30,
    bone_meat: 10,
    devour: 65,
    corpse: 10,
    protection: 0
};

/** Voracité d'une goule un jour donné. */
export interface GhoulDay {
    day: number;
    /** Voracité au matin. */
    before: number;
    /** Voracité après les repas du jour. */
    after: number;
    meals: readonly GhoulMealKey[];
    /** Au-dessus du seuil et sans protection : la goule ne passe pas la nuit. */
    starving: boolean;
}

export interface GhoulTimeline {
    days: ReadonlyMap<number, GhoulDay>;
    /** Jour à la fin duquel la goule meurt de faim, d'après les repas saisis ; nul si le suivi s'arrête avant. */
    death_day: number | null;
    /** Premier jour passé où la goule aurait dû mourir : il manque un repas dans la saisie. */
    missing_day: number | null;
}

/** Ville au jour affiché. */
export interface GhoulTownContext {
    today: number;
    settings: GhoulSettingsDTO;
    state: GhoulTownStateDTO;
}

/**
 * Ajoute ou retire un repas ; un repas du jour remplace le précédent.
 * @param {readonly GhoulMealKey[]} meals Repas du jour.
 * @param {GhoulMealKey} meal Repas basculé.
 * @returns {GhoulMealKey[]} Repas, dans l'ordre d'affichage.
 */
export function toggleMeal(meals: readonly GhoulMealKey[], meal: GhoulMealKey): GhoulMealKey[] {
    const removed: boolean = meals.includes(meal);
    return GHOUL_MEAL_KEYS.filter((key: GhoulMealKey): boolean => {
        if (key === meal) {
            return !removed;
        }
        return meals.includes(key) && (removed || !DAILY_MEALS.has(meal) || !DAILY_MEALS.has(key));
    });
}

/**
 * L'état réel de la ville ce jour-là est-il connu ? Le chaos est définitif : un jour normal vaut pour les précédents,
 * un jour de chaos pour les suivants.
 * @param {number} day Jour.
 * @param {GhoulTownStateDTO} state État enregistré de la ville.
 * @returns {boolean} Vrai s'il est connu, donc non modifiable.
 */
export function isTownStateKnown(day: number, state: GhoulTownStateDTO): boolean {
    return (state.lastNormalDay !== null && day <= state.lastNormalDay) || (state.chaosDay !== null && day >= state.chaosDay);
}

/**
 * Premier jour de chaos ou de dévastation retenu : la prévision tant que l'état réel de ce jour n'est pas connu, l'état réel sinon.
 * @param {GhoulTownContext} town Ville.
 * @returns {number | null} Jour, nul si aucun n'est connu ni prévu.
 */
export function effectiveChaosDay(town: GhoulTownContext): number | null {
    const planned: number | null = town.settings.chaosDay;
    return planned !== null && !isTownStateKnown(planned, town.state) ? planned : town.state.chaosDay;
}

/**
 * Déroule la voracité d'une goule jour par jour, jusqu'à sa mort de faim ou la fin du suivi.
 * Un dépassement dans le passé n'arrête pas le calcul : la goule a survécu, c'est la saisie qui est incomplète.
 * @param {GhoulDTO} ghoul Goule.
 * @param {GhoulTownContext} town Ville.
 * @returns {GhoulTimeline} Jours calculés.
 */
export function ghoulTimeline(ghoul: GhoulDTO, town: GhoulTownContext): GhoulTimeline {
    const meals_by_day: Map<number, GhoulMealKey[]> = new Map<number, GhoulMealKey[]>(
        ghoul.days.map((entry: GhoulDayMealsDTO): [number, GhoulMealKey[]] => [entry.day, entry.meals]));
    const last_day: number = ghoul.endDay ?? Math.max(town.today, ghoul.startDay, ...meals_by_day.keys()) + DAYS_UNTIL_STARVING;
    const chaos_day: number | null = effectiveChaosDay(town);
    const days: Map<number, GhoulDay> = new Map<number, GhoulDay>();
    let missing_day: number | null = null;
    let before: number = 0;

    for (let day: number = ghoul.startDay; day <= last_day; day++) {
        const meals: readonly GhoulMealKey[] = GHOUL_MEAL_KEYS.filter((key: GhoulMealKey): boolean => meals_by_day.get(day)?.includes(key) === true);
        const eaten: number = meals.reduce((total: number, meal: GhoulMealKey): number => total + GHOUL_MEAL_REDUCTIONS[meal], 0);
        const after: number = Math.max(0, before - eaten);
        const starving: boolean = after > GHOUL_MAX_SAFE_VORACITY && !meals.includes('protection');
        days.set(day, { day, before, after, meals, starving });
        if (starving && day >= town.today) {
            return { days, death_day: day, missing_day };
        }
        // Le dernier jour suivi est celui de la mort ou de la guérison : y dépasser le seuil n'a rien d'anormal.
        if (starving && missing_day === null && day !== ghoul.endDay) {
            missing_day = day;
        }
        before = after + (chaos_day !== null && day >= chaos_day ? NIGHT_INCREASE_CHAOS : NIGHT_INCREASE);
    }
    return { days, death_day: null, missing_day };
}
