import { CitizenCapacity } from '../budget.util';
import { StepResult } from '../building-progress.util';
import { budgetModeOf, BuildingPlanContentDTO, isBuildingStep, isPoolTask, PlanCitizenDTO, PlanItemDTO, PlanPool, PlanTaskDTO } from '../plan.types';
import { CitizenRef, DayEvaluation } from '../plan-evaluation.util';
import { taskLabel } from '../planning-labels.util';

/** Avertissement affiché sur « Mon programme ». */
export type MyProgramNotice = 'pairs' | 'banned-forbidden' | 'over-committed';

/** Élément du programme d'un citoyen : étape évaluée, consigne ou consigne globale (copie du citoyen), dans l'ordre de sa section. */
export type MyProgramItem = { kind: 'step'; result: StepResult } | { kind: 'instruction'; text: string } | { kind: 'task'; task: PlanTaskDTO; note: string | null };

/** Ce qu'un citoyen doit faire un jour donné, extrait de l'évaluation du plan. */
export interface MyProgram {
    citizen: CitizenRef;
    capacity: CitizenCapacity;
    expeditionPa: number;
    tasks: PlanTaskDTO[];
    steps: StepResult[];
    items: MyProgramItem[];
    dayInstructions: string | null;
    /** Chantier à voter ce soir, nul sans consigne de vote. */
    voteBuildingId: number | null;
    /** Second chantier à voter ce soir (Brasier Sacrificiel construit), nul sinon. */
    secondVoteBuildingId: number | null;
    notices: MyProgramNotice[];
}

/**
 * Programme d'un citoyen : ses tâches, sa capacité, les consignes du jour et les éléments de sa poche
 * (réparations et consignes seules pour un banni sans BDE) ; banni selon la case du plan, sinon l'état du jeu.
 * @param {number | null} user_id Identifiant du joueur ; nul s'il n'est pas connecté.
 * @param {BuildingPlanContentDTO} content Contenu de la proposition.
 * @param {DayEvaluation} evaluation Évaluation du jour.
 * @param {CitizenRef[]} citizens Citoyens vivants de la ville.
 * @returns {MyProgram | null} Programme, ou nul si le joueur n'est pas un citoyen vivant de la ville.
 */
export function myProgram(user_id: number | null, content: BuildingPlanContentDTO, evaluation: DayEvaluation, citizens: CitizenRef[]): MyProgram | null {
    const citizen: CitizenRef | undefined = citizens.find((candidate: CitizenRef): boolean => candidate.userId === user_id);
    const capacity: CitizenCapacity | undefined = evaluation.capacities.find((candidate: CitizenCapacity): boolean => candidate.userId === user_id);
    if (user_id === null || citizen === undefined || capacity === undefined) {
        return null;
    }
    const pool: PlanPool = capacity.banned ? 'banned' : 'regular';
    const build_forbidden: boolean = capacity.banned && !evaluation.hasSlavery;
    const notices: MyProgramNotice[] = [];
    if (capacity.banned) {
        notices.push(evaluation.hasSlavery ? 'pairs' : 'banned-forbidden');
    }
    if (capacity.overCommitted) {
        notices.push('over-committed');
    }
    const own_tasks: PlanTaskDTO[] = content.citizens.find((entry: PlanCitizenDTO): boolean => entry.userId === user_id)?.tasks ?? [];
    const items: MyProgramItem[] = poolItems(content, evaluation, pool, build_forbidden, own_tasks);
    const global_ids: Set<string | null | undefined> = new Set<string | null | undefined>(
        content.programs[pool].flatMap((item: PlanItemDTO): (string | null | undefined)[] => (isPoolTask(item) ? [item.task.id] : [])));
    const day_instructions: string = (content.instructions ?? '').trim();
    return {
        citizen,
        capacity,
        expeditionPa: budgetModeOf(content) === 'simple' ? 0 : evaluation.expeditionPa.get(user_id) ?? 0,
        tasks: own_tasks.filter((task: PlanTaskDTO): boolean => !global_ids.has(task.id)),
        steps: items.flatMap((item: MyProgramItem): StepResult[] => (item.kind === 'step' ? [item.result] : [])),
        items,
        dayInstructions: day_instructions === '' ? null : day_instructions,
        voteBuildingId: content.eveningVoteBuildingId,
        secondVoteBuildingId: evaluation.secondVote === null ? null : (content.eveningSecondVoteBuildingId ?? null),
        notices
    };
}

/**
 * Éléments d'une poche dans l'ordre : étapes évaluées (réparations seules si la construction est interdite) et consignes non vides.
 * @param {BuildingPlanContentDTO} content Contenu de la proposition.
 * @param {DayEvaluation} evaluation Évaluation du jour.
 * @param {PlanPool} pool Poche du citoyen.
 * @param {boolean} build_forbidden Vrai pour un banni sans BDE.
 * @param {PlanTaskDTO[]} own_tasks Tâches du citoyen, dont les copies des consignes globales.
 * @returns {MyProgramItem[]} Éléments.
 */
function poolItems(content: BuildingPlanContentDTO, evaluation: DayEvaluation, pool: PlanPool, build_forbidden: boolean, own_tasks: PlanTaskDTO[]): MyProgramItem[] {
    const items: MyProgramItem[] = [];
    content.programs[pool].forEach((item: PlanItemDTO, index: number): void => {
        if (isPoolTask(item) && item.task.kind === 'repair') {
            const note: string = (item.note ?? '').trim();
            const label: string = taskLabel(item.task, new Map());
            items.push({ kind: 'instruction', text: note === '' ? label : `${label} — ${note}` });
            return;
        }
        if (isPoolTask(item)) {
            const copy: PlanTaskDTO | undefined = item.task.id === null || item.task.id === undefined ? undefined : own_tasks.find((task: PlanTaskDTO): boolean => task.id === item.task.id);
            if (copy !== undefined) {
                const note: string = (item.note ?? '').trim();
                items.push({ kind: 'task', task: copy, note: note === '' ? null : note });
            }
            return;
        }
        if (!isBuildingStep(item)) {
            if (item.text.trim() !== '') {
                items.push({ kind: 'instruction', text: item.text.trim() });
            }
            return;
        }
        const result: StepResult | undefined = evaluation.results.find((candidate: StepResult): boolean => candidate.pool === pool && candidate.index === index);
        if (result !== undefined && (!build_forbidden || result.step.kind === 'repair')) {
            items.push({ kind: 'step', result });
        }
    });
    return items;
}
