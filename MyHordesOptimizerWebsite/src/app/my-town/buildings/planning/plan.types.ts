/** Poche de budget : citoyens bannis ou non-bannis. */
export type PlanPool = 'banned' | 'regular';

/** Mode de budget d'une proposition : simple (ouvriers + reste d'expédition) ou détaillé (PA citoyen par citoyen). */
export type PlanBudgetMode = 'simple' | 'detailed';

/** Palier de PA de base du mode simple : repas à 6 PA (b6) ou à 7 PA (b7). */
export type BasePaTier = 'b6' | 'b7';

/** Nature d'une étape : construire un chantier ou le réparer. */
export type PlanStepKind = 'build' | 'repair';

/** Nature d'une tâche personnelle ; `repair` = réparer des objets (consigne de poche, une ligne pour toute la poche). */
export type PlanTaskKind = 'home' | 'homeUpgrade' | 'action' | 'free' | 'repair';

/** Kit d'une réparation d'objets : rouge réutilisable (remis en état à l'atelier) ou vert à usage unique. */
export type PlanRepairKit = 'red' | 'green';

/** Façon de traiter un chantier : terminer (ou réparer entièrement), laisser à une cible, réparer pour passer la nuit. */
export type PlanStepMode = 'finish' | 'leave' | 'survive';

/**
 * Étape d'un programme sur un chantier. En mode `leave`, `targetRemaining` = PA restants (construction)
 * ou PV manquants (réparation) après l'étape.
 */
export interface PlanStepDTO {
    buildingId: number;
    kind: PlanStepKind;
    mode?: PlanStepMode | null;
    targetRemaining: number;
    note?: string | null;
}

/** Consigne textuelle insérée dans un programme. */
export interface PlanInstructionDTO {
    kind: 'instruction';
    text: string;
}

/** Consigne globale de poche : tâche (même forme que les consignes individuelles) posée une fois pour toute la poche. */
export interface PlanTaskItemDTO {
    kind: 'task';
    task: PlanTaskDTO;
    note?: string | null;
    budgetPa?: number | null;
    /** Maison, amélioration ou action : copie figée pour chaque citoyen de la poche (clé = userId) ; absent = calcul direct. */
    frozen?: Record<string, PlanFrozenTargetDTO> | null;
}

/** Copie d'une consigne de poche figée pour un citoyen ; `level` jamais nul (entier côté API), absent hors maison. */
export interface PlanFrozenTargetDTO {
    level?: number;
    /** Action : utilisations prévues, absentes = une. */
    count?: number | null;
    pa: number;
    /** Consigne omise pour ce citoyen : jamais affichée ni comptée. */
    omitted?: boolean | null;
}

/** Élément d'un programme : étape de chantier, consigne texte ou tâche de poche. */
export type PlanItemDTO = PlanStepDTO | PlanInstructionDTO | PlanTaskItemDTO;

/** Consigne individuelle d'un citoyen et son coût : maison, amélioration (`ref` = clé `HomeEnum`), action de chantier (`ref` = clé d'action) ou libre. */
export interface PlanTaskDTO {
    /** Identifiant stable (clé des coches « fait »), unique pour un citoyen. */
    id?: string | null;
    kind: PlanTaskKind;
    ref?: string | null;
    level?: number | null;
    /** Action de chantier utilisable plusieurs fois par jour (fouilles des galeries du Fouineur) : utilisations prévues ; absent = une. */
    count?: number | null;
    label?: string | null;
    pa: number;
    /** Réparation : kit utilisé, absent = rouge. */
    kit?: PlanRepairKit | null;
    /** Réparation au kit rouge : une scie est portée à l'atelier, absent = oui. */
    saw?: boolean | null;
}

/** Saisies propres à un citoyen dans une proposition. */
export interface PlanCitizenDTO {
    userId: number;
    basePaOverride?: number | null;
    tasks: PlanTaskDTO[];
    /** Mode simple : le citoyen travaille sur les chantiers. */
    worker?: boolean;
    /** Goule simulée dans ce plan (malus de PA) ; absent ou nul = état renseigné dans la page citoyens. */
    ghoul?: boolean | null;
    /** Bannissement simulé dans ce plan ; absent ou nul = état réel du citoyen. */
    banned?: boolean | null;
}

/** Budget et chantiers figés à la validation d'une proposition. */
export interface ValidatedBudgetDTO {
    validatedAt: string;
    pools: Record<PlanPool, { budget: number; cost: number }>;
    steps: { buildingId: number; kind: PlanStepKind; pool: PlanPool; paCost: number; invested: number; life?: number }[];
}

/** Source du calcul automatique d'une ligne ville : Coin sieste, dés, cartes, guitare. */
export type TownLineSource = 'rest' | 'dice' | 'cards' | 'guitar';

/** Ligne de budget de la ville : positive = PA ajoutés, négative = PA retirés. */
export interface PlanTownLineDTO {
    label: string;
    pool: PlanPool;
    pa: number;
    /** Source dont les PA sont calculés ; absente = ligne libre. */
    source?: TownLineSource | null;
    /** Vrai si la valeur saisie remplace le calcul de la source. */
    manual?: boolean | null;
}

/** Programmes de chantiers de chaque poche, dans l'ordre d'exécution. */
export interface PlanProgramsDTO {
    banned: PlanItemDTO[];
    regular: PlanItemDTO[];
}

/** Source de défense hors chantiers (objets défensifs, chiens, etc.). */
export interface PlanDefenseSourceDTO {
    label: string;
    pa: number;
    def: number;
    qty: number;
}

/** Perte prévue cette nuit : chantier laissé détruire (perdu dès le lendemain) ou bonus d'évolution perdu (la nuit même). */
export type PlanLossKind = 'destroyed' | 'bonus';

/** Perte prévue sur un chantier construit. */
export interface PlanLossDTO {
    buildingId: number;
    kind: PlanLossKind;
}

/** Contenu d'une proposition de plan. */
export interface BuildingPlanContentDTO {
    attackOverride: number | null;
    allowedOverflow: number;
    eveningVoteBuildingId: number | null;
    /** Second chantier voté le soir, compté seulement si le Brasier Sacrificiel est construit (absent des plans antérieurs). */
    eveningSecondVoteBuildingId?: number | null;
    /** Gestion des bannis activée à la main sur cette proposition. */
    manageBanned: boolean;
    /** Ville prévue en chaos ce jour (jour à venir) ; vaut aussi pour les jours suivants. */
    chaos?: boolean;
    basePa: number;
    /** Mode de budget ; absent = détaillé. */
    budgetMode?: PlanBudgetMode | null;
    /** Palier de PA de base du mode simple. */
    basePaTier?: BasePaTier | null;
    /** Mode simple : PA restants des expéditions, ajoutés au budget de la poche normale. */
    expeditionRab?: number;
    /** Mode simple : budget figé à la validation. */
    validatedBudget?: ValidatedBudgetDTO | null;
    citizens: PlanCitizenDTO[];
    townLines: PlanTownLineDTO[];
    programs: PlanProgramsDTO;
    defenseSources: PlanDefenseSourceDTO[];
    instructions: string | null;
    planTiers: Record<string, number>;
    /** Pertes prévues cette nuit ; absent dans une proposition enregistrée avant leur ajout. */
    losses?: PlanLossDTO[];
    /** Proposition simulée par jour précédent (clé = jour) : absent = retenue, nul = aucun programme, sinon id ; voir `basePlanOf`. */
    basePlans?: Record<string, number | null> | null;
}

/** Proposition de plan d'un jour. */
export interface BuildingPlanDTO {
    id: number;
    day: number;
    name: string;
    isEffective: boolean;
    version: number;
    authorId: number;
    authorName: string | null;
    content: BuildingPlanContentDTO;
    lastUpdateInfo: unknown | null;
}

/** Droits de l'utilisateur sur les plans de la ville. */
export interface BuildingPlanAccessDTO {
    isCitizen: boolean;
    canEdit: boolean;
}

/** Réponse de lecture : propositions, valeurs d'objets (par identifiant) et version des réglages. */
export interface BuildingPlansDTO {
    access: BuildingPlanAccessDTO;
    plans: BuildingPlanDTO[];
    itemValues: Record<string, number>;
    settingsVersion: number;
}

/** Requête de création (sans `id`) ou de modification (avec `id` et `version`) d'une proposition. */
export interface BuildingPlanRequestDTO {
    id?: number | null;
    day: number;
    name: string;
    version?: number | null;
    content: BuildingPlanContentDTO;
}

/** Requête d'enregistrement des valeurs d'objets. */
export interface BuildingPlanSettingsRequestDTO {
    itemValues: Record<string, number>;
    version?: number | null;
}

/** Ressource requise par un chantier de la ville. */
export interface TownBuildingResourceDTO {
    itemId: number;
    count: number;
}

/** État synchronisé d'un chantier de la ville. */
export interface TownBuildingStateDTO {
    buildingId: number;
    isBuilt: boolean;
    paCurrent: number | null;
    apRemaining: number | null;
    life: number | null;
    maxLife: number | null;
    def: number | null;
    level: number | null;
    difficulty: number | null;
    resources: TownBuildingResourceDTO[];
}

/** Défense de la ville telle que rapportée par la dernière mise à jour des outils. */
export interface TownDefenseStateDTO {
    total: number | null;
    base: number | null;
    buildings: number | null;
    upgrades: number | null;
    items: number | null;
    itemsMul: number | null;
    citizenHomes: number | null;
    citizenGuardians: number | null;
    watchmen: number | null;
    souls: number | null;
    temp: number | null;
    cadavers: number | null;
    bonus: number | null;
}

/** État synchronisé de la ville : chantiers et défense. */
export interface BuildingPlanStateDTO {
    buildings: TownBuildingStateDTO[];
    defense: TownDefenseStateDTO | null;
}

/**
 * Mode de budget d'une proposition.
 * @param {BuildingPlanContentDTO} content Contenu de la proposition.
 * @returns {PlanBudgetMode} Mode du contenu ; détaillé si absent.
 */
export function budgetModeOf(content: BuildingPlanContentDTO): PlanBudgetMode {
    return content.budgetMode === 'simple' ? 'simple' : 'detailed';
}

/**
 * Proposition appliquée un jour précédent selon les plans de base : absente ou id introuvable = proposition retenue, nul = aucune.
 * @param {readonly BuildingPlanDTO[]} plans Propositions de la ville.
 * @param {number} day Jour précédent.
 * @param {Record<string, number | null> | null | undefined} base_plans Plans de base de la proposition affichée.
 * @returns {BuildingPlanDTO | null} Proposition appliquée ce jour, nulle si aucune.
 */
export function basePlanOf(plans: readonly BuildingPlanDTO[], day: number, base_plans: Record<string, number | null> | null | undefined): BuildingPlanDTO | null {
    const chosen: number | null | undefined = base_plans?.[day];
    if (chosen === null) {
        return null;
    }
    const of_day: BuildingPlanDTO[] = plans.filter((plan: BuildingPlanDTO): boolean => plan.day === day);
    return of_day.find((plan: BuildingPlanDTO): boolean => plan.id === chosen)
        ?? of_day.find((plan: BuildingPlanDTO): boolean => plan.isEffective)
        ?? null;
}

/**
 * Contenu d'une proposition vide, aux valeurs par défaut de l'API.
 * @returns {BuildingPlanContentDTO} Contenu vide (19 PA de base).
 */
export function emptyPlanContent(): BuildingPlanContentDTO {
    return {
        attackOverride: null,
        allowedOverflow: 0,
        eveningVoteBuildingId: null,
        eveningSecondVoteBuildingId: null,
        manageBanned: false,
        basePa: 19,
        citizens: [],
        townLines: [],
        programs: { banned: [], regular: [] },
        defenseSources: [],
        instructions: null,
        planTiers: {},
        losses: []
    };
}

/**
 * Vrai pour une étape de chantier (construction ou réparation), faux pour une consigne.
 * @param {PlanItemDTO} item Élément du programme.
 * @returns {boolean} Vrai pour une étape de chantier.
 */
export function isBuildingStep(item: PlanItemDTO): item is PlanStepDTO {
    return item.kind === 'build' || item.kind === 'repair';
}

/**
 * Tâche de poche (consigne globale).
 * @param {PlanItemDTO} item Élément du programme.
 * @returns {boolean} Vrai pour une tâche de poche.
 */
export function isPoolTask(item: PlanItemDTO): item is PlanTaskItemDTO {
    return item.kind === 'task';
}

/**
 * Mode d'une étape ; une étape enregistrée avant les modes est déduite de sa cible.
 * @param {PlanStepDTO} step Étape.
 * @returns {PlanStepMode} Mode effectif.
 */
export function stepMode(step: PlanStepDTO): PlanStepMode {
    return step.mode ?? (step.targetRemaining === 0 ? 'finish' : 'leave');
}
