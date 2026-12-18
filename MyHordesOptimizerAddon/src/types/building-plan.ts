import type { I18nLabel } from './index';

export type PlanPool = 'banned' | 'regular';
export type PlanStepKind = 'build' | 'repair';
export type PlanStepMode = 'finish' | 'leave' | 'survive';
export type PlanTaskKind = 'home' | 'homeUpgrade' | 'action' | 'free' | 'repair';

export interface PlanStep {
    buildingId: number;
    kind: PlanStepKind;
    mode?: PlanStepMode | null;
    targetRemaining: number;
    note?: string | null;
}

export interface PlanInstruction {
    kind: 'instruction';
    text: string;
}

/** Consigne globale d'une poche, à sa place dans le programme. */
export interface PlanPoolTask {
    kind: 'task';
    task: PlanTask;
    note?: string | null;
    budgetPa?: number | null;
    /** Maison, amélioration ou action : copie figée pour chaque citoyen de la poche (clé = userId). */
    frozen?: Record<string, PlanFrozenTarget> | null;
}

/** Copie d'une consigne de poche figée pour un citoyen ; `level` sans objet hors maison. */
export interface PlanFrozenTarget {
    level?: number | null;
    /** Action : utilisations prévues, absentes = une. */
    count?: number | null;
    pa: number;
    /** Consigne omise pour ce citoyen : jamais affichée ni comptée. */
    omitted?: boolean | null;
}

export type PlanItem = PlanStep | PlanInstruction | PlanPoolTask;

export interface PlanTask {
    id?: string | null;
    kind: PlanTaskKind;
    ref?: string | null;
    level?: number | null;
    count?: number | null;
    label?: string | null;
    /** Réparation d'objets : kit rouge (défaut) ou vert. */
    kit?: 'red' | 'green' | null;
    /** Réparation au kit rouge : scie portée à l'atelier (absente = oui). */
    saw?: boolean | null;
    pa: number;
}

/** Contenu d'un plan : seuls les champs lus par le script. */
export interface PlanContent {
    eveningVoteBuildingId: number | null;
    eveningSecondVoteBuildingId?: number | null;
    /** `banned` : case « banni » du plan, absente = état du jeu. */
    citizens: { userId: number; tasks: PlanTask[]; banned?: boolean | null }[];
    programs: { banned: PlanItem[]; regular: PlanItem[] };
    instructions: string | null;
}

export interface ApiBuildingPlan {
    id: number;
    day: number;
    isEffective: boolean;
    content: PlanContent;
}

export interface ApiBuildingPlans {
    access: { isCitizen: boolean };
    plans: ApiBuildingPlan[];
}

export interface TownBuildingState {
    buildingId: number;
    isBuilt: boolean;
    apRemaining: number | null;
    life: number | null;
    maxLife: number | null;
}

export interface ApiBuildingRef {
    id: number;
    uid: string;
    label: I18nLabel;
    maxLife: number;
    parentId?: number | null;
    /** Rang d'affichage du jeu, non unique. */
    displayOrder?: number | null;
}
