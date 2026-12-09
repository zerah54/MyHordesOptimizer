import { NightwatchItemDefDTO, NightwatchReferentialDTO, NightwatchStateDTO } from './nightwatch.types';
import { PlannedBuildings } from './nightwatch-planned-buildings.util';

/** Contexte de calcul : référentiel et état de la ville. */
export interface NightwatchContext {
    referential: NightwatchReferentialDTO;
    town_is_panda: boolean;
    round_path_level: number;
    has_guard_room: boolean;
    has_sprinkler: boolean;
    built_building_uids: ReadonlySet<string>;
}

const GUARD_ROOM_UID: string = 'small_watchmen_#02';
const SPRINKLER_UID: string = 'small_sprinkler_#00';
const GAZSPRAY_UID: string = 'small_gazspray_#00';
const CATAPULT_UID: string = 'small_catapult3_#00';
const WOUND_RATIO: number = 0.2;
const TERROR_RATIO: number = 0.1;
const PANDA_WOUND_RATIO: number = 0.3;
const PANDA_TERROR_RATIO: number = 0.2;
const GAZSPRAY_TERROR_BONUS: number = 0.1;

/** Objets qui empêchent la terreur, dans le sac ou le coffre (`prevent_terror`). */
export const TERROR_PROOF_ITEM_UIDS: ReadonlySet<string> = new Set<string>(['lilboo_#00', 'chudol_#00']);

/** Chantiers du contexte de calcul. */
export type BuildingFlags = Pick<NightwatchContext, 'built_building_uids' | 'has_guard_room' | 'has_sprinkler' | 'round_path_level'>;

/** Chantiers de l'état réel de la ville. */
export type NightwatchBuildingState = Pick<NightwatchStateDTO, 'builtBuildingUids' | 'hasGuardRoom' | 'hasSprinkler' | 'roundPathLevel'>;

/**
 * Chantiers pris en compte : ceux prévus par les Chantiers pour le jour de la veille, sinon l'état réel de la ville.
 * @param {NightwatchBuildingState} state État réel.
 * @param {PlannedBuildings | null} planned Chantiers au soir du jour d'après les Chantiers ; nul = inconnu.
 * @returns {BuildingFlags} Chantiers du contexte.
 */
export function buildingFlags(state: NightwatchBuildingState, planned: PlannedBuildings | null): BuildingFlags {
    if (planned === null) {
        return {
            built_building_uids: new Set<string>(state.builtBuildingUids), has_guard_room: state.hasGuardRoom, has_sprinkler: state.hasSprinkler,
            round_path_level: state.roundPathLevel
        };
    }
    return {
        built_building_uids: planned.built_uids, has_guard_room: planned.built_uids.has(GUARD_ROOM_UID), has_sprinkler: planned.built_uids.has(SPRINKLER_UID),
        round_path_level: planned.round_path_level
    };
}

/** Données d'un veilleur nécessaires au calcul ; `items_broken[id]` = unités cassées de `items[id]`. */
export interface WatcherInput {
    items: Record<number, number>;
    items_broken: Record<number, number>;
    statuses: string[];
    is_ghoul: boolean;
    past_watches: number;
    is_pro: boolean;
    hero_bonus: number;
    baths: number;
}

export type PlannedWatcher = WatcherInput & { user_id: number };
export type RealWatcher = WatcherInput & { user_id: number };

/** Palier de survie affiché (seuils du jeu : 15, 30, 45, 60, 75, 90 %). */
export type SurvivalTier = 'certain' | 't15' | 't30' | 't45' | 't60' | 't75' | 't90' | 'dire';

/** Alerte sur un veilleur ; le plafond de veilleurs est une alerte du plan, affichée par l'onglet Plan. */
export interface WatcherAlert {
    kind: 'unknown_item' | 'risk_above_zero' | 'dies_before_attack' | 'may_die_before_attack';
    item_id?: number;
}

const GHOUL_KEY: string = 'ghoul';
const TIER_THRESHOLDS: readonly [number, SurvivalTier][] = [
    [0.15, 't15'], [0.3, 't30'], [0.45, 't45'], [0.6, 't60'], [0.75, 't75'], [0.9, 't90']
];

/**
 * Clés de statuts effectives : statuts du plan, plus `ghoul` si le citoyen l'est (compté une seule fois).
 * @param input veilleur
 * @returns clés dédoublonnées
 */
function effectiveStatuses(input: WatcherInput): Set<string> {
    const keys: Set<string> = new Set<string>(input.statuses);
    if (input.is_ghoul) {
        keys.add(GHOUL_KEY);
    }
    return keys;
}

/**
 * Fatigue d'un veilleur selon ses veilles passées.
 * @param input veilleur
 * @param ref référentiel
 * @returns fatigue ; au-delà de la table, le jeu lit une case inexistante : fatigue nulle
 */
function fatigue(input: WatcherInput, ref: NightwatchReferentialDTO): number {
    const table: number[] = input.is_pro ? ref.fatiguePro : ref.fatigue;
    const watches: number = Number.isFinite(input.past_watches) ? Math.max(0, Math.floor(input.past_watches)) : 0;
    return table[watches] ?? 0;
}

/**
 * Défense d'une unité intacte d'un objet.
 * @param item_id identifiant de l'objet
 * @param ctx contexte de calcul
 * @returns défense ; 0 si objet inconnu ou Armurerie absente (sauf objet essentiel)
 */
export function itemDefense(item_id: number, ctx: NightwatchContext): number {
    const ref: NightwatchReferentialDTO = ctx.referential;
    const def: NightwatchItemDefDTO | undefined = ref.items[item_id];
    if (def === undefined) {
        return 0;
    }
    if (!def.isEssential && !ctx.built_building_uids.has(ref.itemDefenseRequiresBuildingUid)) {
        return 0;
    }
    let defense: number = def.defense;
    for (const bonus of ref.defenseBonuses) {
        if (ctx.built_building_uids.has(bonus.buildingUid) && bonus.idItems.includes(item_id)) {
            defense = Math.floor(defense * (1 + bonus.factor));
        }
    }
    return defense;
}

/**
 * Risque de mort brut, calculé comme le jeu et dans son ordre (même arithmétique flottante) : base + fatigue arrondies au centième, bains,
 * objets, goule, statuts, corps de garde, ronde niveau 3, arroseurs, doublement panda, bonus héroïque.
 * @param input veilleur
 * @param ctx contexte de calcul
 * @returns fraction, éventuellement négative
 */
function rawDeathChance(input: WatcherInput, ctx: NightwatchContext): number {
    const ref: NightwatchReferentialDTO = ctx.referential;
    const baths: number = Number.isFinite(input.baths) ? Math.max(0, input.baths) : 0;
    let chance: number = Math.round(Math.min(1, Math.max(0, ref.baseRisk + fatigue(input, ref))) * 100) / 100;

    if (chance > ref.baseRisk) {
        chance = Math.max(ref.baseRisk, chance - baths * ref.bathBonus);
    }

    let items_impact: number = 0;
    for (const key of Object.keys(input.items)) {
        const id: number = Number(key);
        const def: NightwatchItemDefDTO | undefined = ref.items[id];
        let impact: number = 0;
        for (let unit: number = def === undefined ? 0 : (def.cumulative ? input.items[id] : Math.min(1, input.items[id])); unit > 0; unit--) {
            impact += def?.watchImpact ?? 0;
        }
        items_impact += impact;
    }
    chance -= items_impact;

    const statuses: Set<string> = effectiveStatuses(input);
    if (statuses.has(GHOUL_KEY)) {
        chance += ref.statuses[GHOUL_KEY]?.deathRisk ?? 0;
    }
    for (const status of statuses) {
        const penalty: number = status === GHOUL_KEY ? 0 : ref.statuses[status]?.deathRisk ?? 0;
        if (penalty !== 0) {
            chance += penalty;
        }
    }

    if (ctx.has_guard_room) {
        chance -= ref.guardRoomBonus;
    }
    if (ctx.round_path_level === 3) {
        chance -= ref.roundPathLevel3Bonus;
    }
    if (ctx.has_sprinkler) {
        chance += ref.sprinklerMalus;
    }
    if (ctx.town_is_panda && chance >= 0) {
        chance += chance;
    }
    return chance - input.hero_bonus;
}

/**
 * Risque de mort d'un veilleur, tel que le jeu l'affiche.
 * @param input veilleur
 * @param ctx contexte de calcul
 * @returns fraction arrondie à 4 décimales, éventuellement négative
 */
export function deathRisk(input: WatcherInput, ctx: NightwatchContext): number {
    return Math.round(rawDeathChance(input, ctx) * 10000) / 10000;
}

/**
 * Défense d'un veilleur : 10 + statuts + objets intacts + discours rassurant.
 * @param input veilleur
 * @param ctx contexte de calcul
 * @param discourse_active vrai si un veilleur du plan porte le Discours rassurant
 * @returns défense
 */
export function watcherDefense(input: WatcherInput, ctx: NightwatchContext, discourse_active: boolean): number {
    let defense: number = 10;
    for (const status of effectiveStatuses(input)) {
        defense += ctx.referential.statuses[status]?.defense ?? 0;
    }
    for (const key of Object.keys(input.items)) {
        const id: number = Number(key);
        const intact: number = Math.max(0, input.items[id] - (input.items_broken[id] ?? 0));
        defense += intact * itemDefense(id, ctx);
    }
    return defense + (discourse_active ? ctx.referential.discourseDefense : 0);
}

/**
 * Palier de survie ; le risque négatif n'est pas borné avant comparaison.
 * @param risk fraction de risque
 * @returns palier
 */
export function survivalTier(risk: number): SurvivalTier {
    if (risk <= 0) {
        return 'certain';
    }
    for (const [threshold, tier] of TIER_THRESHOLDS) {
        if (risk <= threshold) {
            return tier;
        }
    }
    return 'dire';
}

/**
 * Plafond de veilleurs selon le Chemin de ronde.
 * @param ctx contexte de calcul
 * @returns plafond ; niveau absent du référentiel = niveau 0
 */
export function watcherCap(ctx: NightwatchContext): number {
    const caps: Record<number, number> = ctx.referential.watcherCapByRoundPathLevel;
    return caps[ctx.round_path_level] ?? caps[0] ?? 0;
}

/**
 * Défense de veille de la ville.
 * @param defenses défense de chaque veilleur
 * @returns somme
 */
export function townWatchDefense(defenses: number[]): number {
    return defenses.reduce((sum: number, d: number): number => sum + d, 0);
}

/**
 * Mort avant l'attaque (étape 1 de la nuit du jeu) : certaine si déshydraté (sauf goule) ou dépendant non drogué, une chance sur deux si infecté (sauf goule).
 * @param input veilleur
 * @returns alerte, `null` sans risque
 */
function deathBeforeAttack(input: WatcherInput): WatcherAlert | null {
    const statuses: ReadonlySet<string> = new Set<string>(input.statuses);
    if ((statuses.has('dehydrated') && !input.is_ghoul) || (statuses.has('addict') && !statuses.has('drugged'))) {
        return { kind: 'dies_before_attack' };
    }
    return statuses.has('infected') && !input.is_ghoul ? { kind: 'may_die_before_attack' } : null;
}

/**
 * Alertes d'un veilleur : mort avant l'attaque, objets inconnus du référentiel, risque > 0.
 * @param input veilleur
 * @param ctx contexte de calcul
 * @returns alertes
 */
export function watcherAlerts(input: WatcherInput, ctx: NightwatchContext): WatcherAlert[] {
    const before: WatcherAlert | null = deathBeforeAttack(input);
    const alerts: WatcherAlert[] = before === null ? [] : [before];
    for (const key of Object.keys(input.items)) {
        const id: number = Number(key);
        if (input.items[id] > 0 && ctx.referential.items[id] === undefined) {
            alerts.push({ kind: 'unknown_item', item_id: id });
        }
    }
    if (deathRisk(input, ctx) > 0) {
        alerts.push({ kind: 'risk_above_zero' });
    }
    return alerts;
}

/** Probabilités de la nuit d'un veilleur, ou chance qu'au moins un veilleur meure, soit blessé, soit terrorisé. */
export interface WatchOutcome {
    death: number;
    wound: number;
    terror: number;
}

/**
 * Chance de blessure ou de terreur du jeu, bornée et arrondie au centième.
 * @param survival_base 1 - (risque de base + fatigue)
 * @param ratio ratio de blessure ou de terreur
 * @returns chance
 */
function injuryChance(survival_base: number, ratio: number): number {
    return Math.round(Math.min(1, Math.max(0, 1 - survival_base * (1 - ratio))) * 100) / 100;
}

/**
 * Probabilité réelle d'un tirage du jeu (`mt_rand(0, 99) < 100 × c`) : le pourcentage est arrondi au point supérieur.
 * @param chance chance annoncée
 * @returns probabilité tirée
 */
function drawnChance(chance: number): number {
    if (chance >= 1) {
        return 1;
    }
    return chance <= 0 ? 0 : Math.ceil(100 * chance) / 100;
}

/** Chance de survie en pourcentage : plafonnée à [0 ; 100] et brute, comme sur le Camping. */
export interface SurvivalPercent {
    bounded: number;
    raw: number;
}

/**
 * Chance de survie affichable d'un risque brut, qui peut sortir de [0 ; 1].
 * @param risk risque de mort (fraction)
 * @returns survie plafonnée et brute, au centième
 */
export function survivalPercent(risk: number): SurvivalPercent {
    const raw: number = Math.round((100 - toPercent(risk)) * 100) / 100;
    return { bounded: Math.min(100, Math.max(0, raw)), raw };
}

/**
 * Probabilités de la nuit d'un veilleur, dans l'ordre du jeu : mort, puis, s'il survit à un débordement, un seul tirage
 * blessure ou terreur ; le choix sans effet (déjà blessé, déjà terrorisé, Lance-bêtes, Livre zen miniature, Figurine de Chuck) n'est pas redistribué.
 * @param input veilleur (statuts effectifs du jour)
 * @param ctx contexte de calcul
 * @param overflow vrai si l'attaque dépasse la défense de la ville hors veille
 * @param terror_proof vrai si le veilleur détient un objet qui empêche la terreur
 * @returns probabilités
 */
export function watchOutcome(input: WatcherInput, ctx: NightwatchContext, overflow: boolean, terror_proof: boolean): WatchOutcome {
    const death: number = drawnChance(rawDeathChance(input, ctx));
    if (!overflow) {
        return { death, wound: 0, terror: 0 };
    }
    const survival_base: number = 1 - (ctx.referential.baseRisk + fatigue(input, ctx.referential));
    const wound: number = injuryChance(survival_base, ctx.town_is_panda ? PANDA_WOUND_RATIO : WOUND_RATIO);
    const terror: number = injuryChance(survival_base, ctx.town_is_panda ? PANDA_TERROR_RATIO : TERROR_RATIO)
        + (ctx.built_building_uids.has(GAZSPRAY_UID) ? GAZSPRAY_TERROR_BONUS : 0);
    const wound_weight: number = Math.round(wound * 100);
    const terror_weight: number = Math.round(terror * 100);
    if (wound_weight + terror_weight <= 0) {
        return { death, wound: 0, terror: 0 };
    }
    const drawn: number = (1 - death) * drawnChance(wound + terror) / (wound_weight + terror_weight);
    const statuses: ReadonlySet<string> = new Set<string>(input.statuses);
    return {
        death,
        wound: statuses.has('wounded') ? 0 : drawn * wound_weight,
        terror: terror_proof || statuses.has('terrorised') || ctx.built_building_uids.has(CATAPULT_UID) ? 0 : drawn * terror_weight
    };
}

/**
 * Fraction en pourcentage, au centième.
 * @param fraction fraction (risque, probabilité)
 * @returns pourcentage
 */
export function toPercent(fraction: number): number {
    return Math.round(fraction * 10000) / 100;
}

/**
 * Chance qu'au moins un veilleur meure, soit blessé, soit terrorisé : tirages indépendants d'un veilleur à l'autre.
 * @param outcomes probabilités de chaque veilleur
 * @returns chances de la nuit
 */
export function nightOutcome(outcomes: readonly WatchOutcome[]): WatchOutcome {
    const none: (key: keyof WatchOutcome) => number = (key: keyof WatchOutcome): number =>
        outcomes.reduce((product: number, outcome: WatchOutcome): number => product * (1 - outcome[key]), 1);
    return { death: 1 - none('death'), wound: 1 - none('wound'), terror: 1 - none('terror') };
}
