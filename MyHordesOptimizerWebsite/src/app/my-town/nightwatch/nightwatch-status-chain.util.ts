import { NightwatchCitizenStateDTO, NightwatchPlanDTO, NightwatchWatcherDTO } from './nightwatch.types';

/** Goule forcée dans le plan. */
export const GHOUL_KEY: string = 'ghoul';
/** Goule retirée dans le plan, alors que la page citoyens la renseigne goule. */
export const NOT_GHOUL_KEY: string = 'notGhoul';

/** Statuts reportés d'un jour à l'autre, retirables par une marque de retrait. */
export const CARRIED_STATUSES: readonly string[] = [
    'drugged', 'drunk', 'thirsty', 'immune', 'terrorised', 'dehydrated', 'addict', 'infected', 'hungover', 'wounded', 'healed'
];

/** Bouclier du Gardien sanglé dans le dos : ni défense ni survie, un encombrant de plus ; absent = bouclier en main. */
export const STRAPPED_SHIELD_KEY: string = 'strappedShield';

/** Clés du plan qui ne dépendent pas du jour, gardées par une copie vers un autre jour. */
export const DAY_INDEPENDENT_KEYS: readonly string[] = ['dog', 'dogSteak', STRAPPED_SHIELD_KEY, GHOUL_KEY, NOT_GHOUL_KEY];

/** Statuts qui restent au lendemain tels quels. */
const PERSISTENT_STATUSES: readonly string[] = ['terrorised', 'addict', 'infected', 'wounded'];

/** Paires de statuts exclusifs : cocher l'un décoche l'autre. */
const EXCLUSIVE: Readonly<Record<string, string>> = { dog: 'dogSteak', dogSteak: 'dog', drunk: 'hungover', hungover: 'drunk' };

/**
 * Marque de retrait d'un statut reporté : `not` + clé en PascalCase.
 * @param {string} key Clé du statut.
 * @returns {string} Marque.
 */
function removalMark(key: string): string {
    return `not${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}

/**
 * Statut retiré par une marque, `null` si la clé n'en est pas une.
 * @param {string} key Clé du plan.
 * @returns {string | null} Statut retiré.
 */
function markedStatus(key: string): string | null {
    const marked: string = key.length > 3 && key.startsWith('not') ? `${key.charAt(3).toLowerCase()}${key.slice(4)}` : '';
    return marked !== '' && removalMark(marked) === key ? marked : null;
}

/**
 * Goule retenue pour un veilleur : la saisie du plan l'emporte sur l'état de la page citoyens.
 * @param {readonly string[]} statuses Statuts du veilleur dans le plan.
 * @param {boolean} real Goule d'après la page citoyens.
 * @returns {boolean} Vrai si goule.
 */
export function plannedGhoul(statuses: readonly string[], real: boolean): boolean {
    return statuses.includes(GHOUL_KEY) ? true : statuses.includes(NOT_GHOUL_KEY) ? false : real;
}

/**
 * Statuts de l'état réel d'un citoyen pris en compte par la veille.
 * @param {NightwatchCitizenStateDTO | undefined} citizen Citoyen.
 * @returns {string[]} Clés, dans l'ordre de `CARRIED_STATUSES`.
 */
export function realStatuses(citizen: NightwatchCitizenStateDTO | undefined): string[] {
    if (citizen === undefined) {
        return [];
    }
    const flags: Record<string, boolean> = {
        drugged: citizen.isDrugged, drunk: citizen.isDrunk, thirsty: citizen.isThirsty, immune: citizen.isImmune, terrorised: citizen.isTerrorised,
        dehydrated: citizen.isDehydrated, addict: citizen.isAddict, infected: citizen.isInfected, hungover: citizen.isHungOver, wounded: citizen.isWounded,
        healed: citizen.isHealed
    };
    return CARRIED_STATUSES.filter((key: string): boolean => flags[key] === true);
}

/**
 * Statuts du lendemain d'après les règles de la nuit du jeu ; on suppose que le joueur boit et que le dépendant se drogue.
 * @param {readonly string[]} statuses Statuts effectifs du jour.
 * @param {boolean} is_ghoul Goule.
 * @returns {string[]} Statuts reportés, dans l'ordre de `CARRIED_STATUSES`.
 */
export function nightTransition(statuses: readonly string[], is_ghoul: boolean): string[] {
    const next: Set<string> = new Set<string>(statuses.filter((key: string): boolean => PERSISTENT_STATUSES.includes(key)));
    if (statuses.includes('drunk')) {
        next.add('hungover');
    }
    if (next.has('wounded') && !is_ghoul) {
        next.add('infected');
    }
    if (is_ghoul) {
        next.delete('infected');
    }
    if (next.has('addict')) {
        next.add('drugged');
    }
    return CARRIED_STATUSES.filter((key: string): boolean => next.has(key));
}

/**
 * Statuts effectifs d'un veilleur : base moins les retraits, plus les ajouts du plan (clés goule et marques exclues).
 * @param {readonly string[]} base Statuts reportés.
 * @param {readonly string[]} plan_statuses Statuts du veilleur dans le plan.
 * @returns {string[]} Base puis ajouts, sans doublon.
 */
export function plannedStatuses(base: readonly string[], plan_statuses: readonly string[]): string[] {
    const removed: Set<string> = new Set<string>(plan_statuses.map(markedStatus).filter((key: string | null): key is string => key !== null));
    const result: Set<string> = new Set<string>(base.filter((key: string): boolean => !removed.has(key)));
    for (const key of plan_statuses) {
        if (key !== GHOUL_KEY && markedStatus(key) === null) {
            result.add(key);
        }
    }
    return Array.from(result);
}

/**
 * Statuts du plan après avoir coché ou décoché un statut : marque pour un statut reporté, clé pour un ajout.
 * @param {readonly string[]} base Statuts reportés.
 * @param {readonly string[]} plan_statuses Statuts du veilleur dans le plan.
 * @param {string} key Statut coché ou décoché.
 * @returns {string[]} Nouveaux statuts du plan.
 */
export function toggledStatuses(base: readonly string[], plan_statuses: readonly string[], key: string): string[] {
    const uncheck: (statuses: string[], status: string) => string[] = (statuses: string[], status: string): string[] => {
        const kept: string[] = statuses.filter((candidate: string): boolean => candidate !== status);
        return base.includes(status) && !kept.includes(removalMark(status)) ? [...kept, removalMark(status)] : kept;
    };
    const check: (statuses: string[], status: string) => string[] = (statuses: string[], status: string): string[] => {
        const kept: string[] = statuses.filter((candidate: string): boolean => candidate !== removalMark(status));
        return base.includes(status) || kept.includes(status) ? kept : [...kept, status];
    };
    let next: string[] = [...plan_statuses];
    if (plannedStatuses(base, next).includes(key)) {
        next = uncheck(next, key);
        if (key === 'wounded' && base.includes('wounded') && !plannedStatuses(base, next).includes('healed')) {
            next = check(next, 'healed');
        }
        return next;
    }
    const other: string | undefined = EXCLUSIVE[key];
    if (other !== undefined && plannedStatuses(base, next).includes(other)) {
        next = uncheck(next, other);
    }
    return check(next, key);
}

/**
 * Statuts reportés d'un citoyen à un jour, de l'état réel du jour courant aux propositions des jours suivants ; la goule saisie vaut pour les nuits suivantes.
 * @param {readonly NightwatchPlanDTO[]} plans Une proposition par jour ; les jours passés sont ignorés.
 * @param {number} day Jour considéré (jour courant ou à venir).
 * @param {number} user_id Citoyen.
 * @param {number} current_day Jour courant.
 * @param {readonly string[]} real_base Statuts réels du citoyen.
 * @param {boolean} real_ghoul Goule d'après la page citoyens.
 * @returns {string[]} Base du jour.
 */
export function chainBase(plans: readonly NightwatchPlanDTO[], day: number, user_id: number, current_day: number, real_base: readonly string[],
                          real_ghoul: boolean): string[] {
    let base: string[] = [...real_base];
    let ghoul: boolean = real_ghoul;
    for (let d: number = current_day; d < day; d++) {
        const watcher: NightwatchWatcherDTO | undefined = plans.find((plan: NightwatchPlanDTO): boolean => plan.day === d)?.content.watchers
            .find((candidate: NightwatchWatcherDTO): boolean => candidate.userId === user_id);
        const statuses: readonly string[] = watcher?.statuses ?? [];
        ghoul = plannedGhoul(statuses, ghoul);
        base = nightTransition(plannedStatuses(base, statuses), ghoul);
    }
    return base;
}
