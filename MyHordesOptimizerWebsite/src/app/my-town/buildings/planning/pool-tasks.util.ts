import { dailyActionAp, dailyActionDefaultUses, DailyActionEnum, dailyActionMaxUses } from '../../../_abstract_model/enum/daily-action.enum';
import { HeroSkillLevels } from '../../../_abstract_model/types/hero-skill-levels';
import { cascadeAp, HomeUpgradeRef, upgradesAllowed } from './home-upgrades.util';
import {
    BuildingPlanContentDTO,
    isPoolTask,
    PlanCitizenDTO,
    PlanFrozenTargetDTO,
    PlanItemDTO,
    PlanPool,
    PlanTaskDTO,
    PlanTaskItemDTO,
    PlanTaskKind,
    PlanTownLineDTO
} from './plan.types';
import { CitizenRef, currentHomeLevel, HomeLevelRef } from './plan-evaluation.util';
import { taskLabel } from './planning-labels.util';
import { manufactureBefore, ManufactureRef, repairTaskPa } from './repair-task.util';
import { actionAllowedFor, upgradeAp } from './task-edit.util';

/** Ce qu'il faut pour répartir les consignes de poche sur les citoyens. */
export interface PoolTaskContext {
    citizens: readonly CitizenRef[];
    homes: ReadonlyMap<number, HomeLevelRef>;
    homeUpgrades: readonly HomeUpgradeRef[];
    chaos: boolean;
    /** Manufacture de la ville (PA des réparations au kit rouge) ; absente ou nulle = non construite. */
    manufacture?: ManufactureRef | null;
}

/**
 * Action d'une consigne.
 * @param {string | null | undefined} key Clé d'action.
 * @returns {DailyActionEnum | undefined} Action, absente si inconnue.
 */
export function taskAction(key: string | null | undefined): DailyActionEnum | undefined {
    return DailyActionEnum.getByKey<DailyActionEnum>(key ?? '');
}

/**
 * Action permise à un citoyen (Fouiller les déchets : bannis, ou tous en chaos) ; une action inconnue n'est pas filtrée.
 * @param {DailyActionEnum | undefined} action Action.
 * @param {CitizenRef | undefined} citizen Citoyen.
 * @param {boolean} chaos Ville en chaos.
 * @returns {boolean} Vrai si permise.
 */
export function taskActionAllowed(action: DailyActionEnum | undefined, citizen: CitizenRef | undefined, chaos: boolean): boolean {
    return action === undefined || actionAllowedFor(action, citizen?.banned === true, chaos);
}

/**
 * Utilisations prévues d'une action pour un citoyen : celles choisies dans la limite de ses possibilités, sinon celles proposées.
 * @param {DailyActionEnum} action Action.
 * @param {number | null | undefined} uses Utilisations choisies, nulles = celles proposées au citoyen.
 * @param {CitizenRef | undefined} citizen Citoyen.
 * @returns {number} Utilisations.
 */
export function taskUses(action: DailyActionEnum, uses: number | null | undefined, citizen: CitizenRef | undefined): number {
    const job_key: string | null = citizen?.jobKey ?? null;
    const hero_skills: HeroSkillLevels | null = citizen?.heroSkills ?? null;
    return uses === null || uses === undefined ? dailyActionDefaultUses(action, job_key, hero_skills) : Math.min(uses, dailyActionMaxUses(action, job_key, hero_skills));
}

/**
 * Améliorations permises à un citoyen : héros (métier inconnu = permis) dont l'habitation, actuelle ou visée, est au niveau 1 ou plus.
 * @param {CitizenRef | undefined} citizen Citoyen.
 * @param {readonly PlanTaskDTO[]} tasks Consignes du citoyen (propres et globales qui précèdent).
 * @returns {boolean} Vrai si permises.
 */
export function citizenUpgradesAllowed(citizen: CitizenRef | undefined, tasks: readonly PlanTaskDTO[]): boolean {
    return citizen?.heroic !== false && upgradesAllowed(tasks, currentHomeLevel(citizen, null));
}

/**
 * Niveau visé d'un travail de maison pour un citoyen : le niveau choisi, sinon le suivant du sien ; nul pour qui l'a déjà
 * atteint, dont le niveau suivant est inconnu, ou à qui l'amélioration est interdite (non-héros, sans habitation).
 * @param {PlanTaskKind} kind Type de consigne (`home` ou `homeUpgrade`).
 * @param {HomeUpgradeRef | undefined} upgrade Amélioration visée, absente pour l'habitation.
 * @param {number | null | undefined} target Niveau choisi, nul = niveau suivant de chacun.
 * @param {CitizenRef | undefined} citizen Citoyen.
 * @param {readonly PlanTaskDTO[]} own_tasks Consignes propres du citoyen.
 * @param {ReadonlyMap<number, HomeLevelRef>} homes Niveaux de maison du référentiel.
 * @returns {number | null} Niveau visé, nul s'il n'y a rien à faire.
 */
export function taskTargetLevel(
    kind: PlanTaskKind, upgrade: HomeUpgradeRef | undefined, target: number | null | undefined, citizen: CitizenRef | undefined,
    own_tasks: readonly PlanTaskDTO[], homes: ReadonlyMap<number, HomeLevelRef>
): number | null {
    const current: number | null = currentHomeLevel(citizen, upgrade?.key ?? null);
    if (kind === 'home' && (target === null || target === undefined)) {
        return current !== null && homes.has(current + 1) ? current + 1 : null;
    }
    if (upgrade !== undefined && !citizenUpgradesAllowed(citizen, own_tasks)) {
        return null;
    }
    const level: number | null = target ?? (upgrade === undefined ? null : Math.min((current ?? 0) + 1, upgrade.max_level));
    return level === null || (current !== null && current >= level) ? null : level;
}

/**
 * PA calculés d'une consigne pour un citoyen : selon son métier et ses utilisations pour une action, des niveaux manquants au
 * référentiel pour la maison et les améliorations, 0 pour une consigne libre.
 * @param {PlanTaskKind} kind Type de consigne.
 * @param {DailyActionEnum | undefined} action Action, pour une action.
 * @param {HomeUpgradeRef | undefined} upgrade Amélioration, pour une amélioration.
 * @param {number} level Niveau visé (travaux de maison).
 * @param {number | null} uses Utilisations prévues (action).
 * @param {CitizenRef | undefined} citizen Citoyen.
 * @param {ReadonlyMap<number, HomeLevelRef>} homes Niveaux de maison du référentiel.
 * @returns {number} PA.
 */
export function taskCalculatedPa(
    kind: PlanTaskKind, action: DailyActionEnum | undefined, upgrade: HomeUpgradeRef | undefined, level: number, uses: number | null,
    citizen: CitizenRef | undefined, homes: ReadonlyMap<number, HomeLevelRef>
): number {
    switch (kind) {
        case 'action':
            return action === undefined ? 0 : dailyActionAp(action, citizen?.jobKey ?? null, uses, citizen?.heroSkills ?? null);
        case 'homeUpgrade':
            return upgrade === undefined ? 0 : cascadeAp((value: number): number => upgradeAp(upgrade, value), currentHomeLevel(citizen, upgrade.key), level);
        case 'home':
            return cascadeAp((value: number): number => homes.get(value)?.ap ?? 0, currentHomeLevel(citizen, null), level);
        default:
            return 0;
    }
}

/**
 * Copie d'une consigne de poche pour un citoyen : celle figée pour lui s'il en a une (omise si figée omise), sinon calculée pour
 * lui (niveau, utilisations, PA ; libre : PA tels quels). Fouiller les déchets hors chaos reste omise pour un non-banni, gel ou non.
 * @param {PlanTaskDTO} task Consigne de la poche.
 * @param {CitizenRef} citizen Citoyen.
 * @param {readonly PlanTaskDTO[]} own_tasks Consignes du citoyen qui la précèdent (propres, puis globales).
 * @param {PoolTaskContext} context Contexte de répartition.
 * @param {Record<string, PlanFrozenTargetDTO> | null | undefined} frozen Copies figées de la consigne.
 * @returns {PlanTaskDTO | null} Copie, nulle si la consigne est omise pour ce citoyen.
 */
export function poolTaskFor(
    task: PlanTaskDTO, citizen: CitizenRef, own_tasks: readonly PlanTaskDTO[], context: PoolTaskContext, frozen?: Record<string, PlanFrozenTargetDTO> | null
): PlanTaskDTO | null {
    const copy: PlanTaskDTO = { ...task };
    if (task.kind === 'free') {
        return copy;
    }
    if (task.kind === 'repair') {
        return null;
    }
    const action: DailyActionEnum | undefined = task.kind === 'action' ? taskAction(task.ref) : undefined;
    if (!taskActionAllowed(action, citizen, context.chaos)) {
        return null;
    }
    const target: PlanFrozenTargetDTO | undefined = frozen?.[String(citizen.userId)];
    if (target?.omitted === true) {
        return null;
    }
    if (task.kind === 'action') {
        const uses: number | undefined = target === undefined ? (action === undefined ? undefined : taskUses(action, task.count, citizen)) : (target.count ?? 1);
        if (uses !== undefined) {
            delete copy.count;
            if (uses > 1) {
                copy.count = uses;
            }
            copy.pa = target?.pa ?? taskCalculatedPa('action', action, undefined, 0, uses, citizen, context.homes);
        }
        return copy;
    }
    if (target !== undefined) {
        return { ...copy, level: target.level, pa: target.pa };
    }
    const upgrade: HomeUpgradeRef | undefined = task.kind === 'homeUpgrade' ? context.homeUpgrades.find((candidate: HomeUpgradeRef): boolean => candidate.key === task.ref) : undefined;
    if (task.kind === 'homeUpgrade' && upgrade === undefined) {
        return null;
    }
    const level: number | null = taskTargetLevel(task.kind, upgrade, task.level, citizen, own_tasks, context.homes);
    if (level === null) {
        return null;
    }
    copy.level = level;
    copy.pa = taskCalculatedPa(task.kind, undefined, upgrade, level, null, citizen, context.homes);
    return copy;
}

/**
 * Poche d'un citoyen : celle de sa saisie dans le plan, sinon son état réel.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {CitizenRef} citizen Citoyen.
 * @returns {PlanPool} Poche.
 */
export function citizenPool(content: BuildingPlanContentDTO, citizen: CitizenRef): PlanPool {
    const entry: PlanCitizenDTO | undefined = content.citizens.find((candidate: PlanCitizenDTO): boolean => candidate.userId === citizen.userId);
    return (entry?.banned ?? citizen.banned) ? 'banned' : 'regular';
}

/**
 * Consignes propres d'un citoyen dans le plan.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {CitizenRef} citizen Citoyen.
 * @returns {readonly PlanTaskDTO[]} Consignes, vides s'il n'a pas de saisie.
 */
function ownTasks(content: BuildingPlanContentDTO, citizen: CitizenRef): readonly PlanTaskDTO[] {
    return content.citizens.find((entry: PlanCitizenDTO): boolean => entry.userId === citizen.userId)?.tasks ?? [];
}

/**
 * Copies des consignes de poche d'un citoyen dans l'ordre du programme : chacune voit ses consignes propres et les copies qui la
 * précèdent (une habitation globale placée avant débloque une amélioration globale).
 * @param {readonly PlanTaskDTO[]} own Consignes propres du citoyen.
 * @param {readonly PlanTaskItemDTO[]} items Consignes de sa poche, dans l'ordre.
 * @param {CitizenRef} citizen Citoyen.
 * @param {PoolTaskContext} context Contexte de répartition.
 * @returns {[PlanTaskItemDTO, PlanTaskDTO][]} Consignes ayant une copie, avec leur copie.
 */
function citizenCopies(own: readonly PlanTaskDTO[], items: readonly PlanTaskItemDTO[], citizen: CitizenRef, context: PoolTaskContext): [PlanTaskItemDTO, PlanTaskDTO][] {
    const seen: PlanTaskDTO[] = [...own];
    const copies: [PlanTaskItemDTO, PlanTaskDTO][] = [];
    for (const item of items) {
        const copy: PlanTaskDTO | null = poolTaskFor(item.task, citizen, seen, context, item.frozen);
        if (copy !== null) {
            seen.push(copy);
            copies.push([item, copy]);
        }
    }
    return copies;
}

/**
 * Ce que voit une consigne de poche pour un citoyen : ses consignes propres puis les copies des consignes globales placées avant elle.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {PlanPool} pool Poche de la consigne.
 * @param {CitizenRef} citizen Citoyen.
 * @param {PoolTaskContext} context Contexte de répartition.
 * @param {number} [index] Rang de la consigne dans le programme de la poche ; absent ou négatif = en fin de programme.
 * @returns {PlanTaskDTO[]} Consignes.
 */
export function tasksBeforePoolTask(content: BuildingPlanContentDTO, pool: PlanPool, citizen: CitizenRef, context: PoolTaskContext, index?: number): PlanTaskDTO[] {
    const own: readonly PlanTaskDTO[] = ownTasks(content, citizen);
    const items: PlanTaskItemDTO[] = content.programs[pool].slice(0, index !== undefined && index >= 0 ? index : undefined).filter(isPoolTask);
    return [...own, ...citizenCopies(own, items, citizen, context).map(([, copy]: [PlanTaskItemDTO, PlanTaskDTO]): PlanTaskDTO => copy)];
}

/**
 * Citoyens d'une poche.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {PlanPool} pool Poche.
 * @param {PoolTaskContext} context Contexte de répartition.
 * @returns {CitizenRef[]} Citoyens, dans l'ordre du contexte.
 */
function poolCitizens(content: BuildingPlanContentDTO, pool: PlanPool, context: PoolTaskContext): CitizenRef[] {
    return context.citizens.filter((citizen: CitizenRef): boolean => citizenPool(content, citizen) === pool);
}

/**
 * PA qu'une consigne de poche retire au budget, citoyen par citoyen : après la règle du niveau le plus haut, « PA comptés » ignoré.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {PlanPool} pool Poche.
 * @param {PlanTaskItemDTO} item Consigne de la poche (élément du contenu).
 * @param {PoolTaskContext} context Contexte de répartition.
 * @returns {number} PA.
 */
export function poolTaskAutoPa(content: BuildingPlanContentDTO, pool: PlanPool, item: PlanTaskItemDTO, context: PoolTaskContext): number {
    if (item.task.kind === 'repair') {
        return repairTaskPa(item.task, manufactureBefore(content, pool, content.programs[pool].indexOf(item), context.manufacture ?? null));
    }
    const items: PlanTaskItemDTO[] = content.programs[pool].filter(isPoolTask);
    return poolCitizens(content, pool, context).reduce((sum: number, citizen: CitizenRef): number => {
        const own: readonly PlanTaskDTO[] = ownTasks(content, citizen);
        const copies: [PlanTaskItemDTO, PlanTaskDTO][] = citizenCopies(own, items, citizen, context);
        const index: number = copies.findIndex(([candidate]: [PlanTaskItemDTO, PlanTaskDTO]): boolean => candidate === item);
        return index < 0 ? sum : sum + keepHighestHomeWork([...own, ...copies.map(([, copy]: [PlanTaskItemDTO, PlanTaskDTO]): PlanTaskDTO => copy)])[own.length + index].pa;
    }, 0);
}

/**
 * Copie de chaque citoyen de la poche figée sur l'état actuel (omise pour qui n'a rien à faire), comme si Fouiller les déchets
 * était permise (l'omission hors chaos dépend du jour, elle reste calculée à la lecture). Rien n'est figé pour un citoyen dont le
 * niveau de maison concerné est inconnu : calcul direct jusqu'au gel suivant.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {PlanPool} pool Poche de la consigne.
 * @param {PlanTaskDTO} task Consigne de la poche.
 * @param {PoolTaskContext} context Contexte de répartition.
 * @param {number} [index] Rang de la consigne dans le programme de la poche ; absent ou négatif = en fin de programme.
 * @returns {Record<string, PlanFrozenTargetDTO> | null} Copies par userId, nulles pour une consigne libre.
 */
export function freezePoolTask(content: BuildingPlanContentDTO, pool: PlanPool, task: PlanTaskDTO, context: PoolTaskContext, index?: number): Record<string, PlanFrozenTargetDTO> | null {
    if (task.kind === 'free' || task.kind === 'repair') {
        return null;
    }
    const allowed: PoolTaskContext = { ...context, chaos: true };
    const frozen: Record<string, PlanFrozenTargetDTO> = {};
    for (const citizen of poolCitizens(content, pool, context)) {
        if (task.kind !== 'action' && (currentHomeLevel(citizen, null) === null || (task.kind === 'homeUpgrade' && currentHomeLevel(citizen, task.ref ?? null) === null))) {
            continue;
        }
        const copy: PlanTaskDTO | null = poolTaskFor(task, citizen, tasksBeforePoolTask(content, pool, citizen, allowed, index), allowed);
        let target: PlanFrozenTargetDTO;
        if (copy === null) {
            target = { pa: 0, omitted: true };
        } else if (task.kind === 'action') {
            target = typeof copy.count === 'number' ? { count: copy.count, pa: copy.pa } : { pa: copy.pa };
        } else {
            target = { level: copy.level ?? 0, pa: copy.pa };
        }
        frozen[String(citizen.userId)] = target;
    }
    return frozen;
}

/**
 * Deux consignes de poche visent la même chose (type, référence, niveau et utilisations choisis) : leur gel reste valable.
 * @param {PlanTaskDTO} a Consigne.
 * @param {PlanTaskDTO} b Autre consigne.
 * @returns {boolean} Vrai si même cible.
 */
export function sameFreezeTarget(a: PlanTaskDTO, b: PlanTaskDTO): boolean {
    return a.kind === b.kind && (a.ref ?? null) === (b.ref ?? null) && (a.level ?? null) === (b.level ?? null) && (a.count ?? null) === (b.count ?? null);
}

/**
 * Contenu dont les consignes de poche sont gelées selon le jour du plan : le jour courant, chaque citoyen de la poche sans entrée
 * reçoit la sienne (toutes regelées si `replace`) ; un jour à venir n'en garde aucune (calcul direct jusqu'à ce que le plan soit
 * enregistré le jour venu).
 * @param {BuildingPlanContentDTO} content Contenu du plan (non modifié).
 * @param {PoolTaskContext} context Contexte de répartition du jour courant.
 * @param {boolean} today Plan du jour courant.
 * @param {boolean} replace Regeler aussi les entrées existantes.
 * @returns {BuildingPlanContentDTO} Contenu reçu s'il ne change pas, sinon une copie.
 */
export function freezePoolTasksForDay(content: BuildingPlanContentDTO, context: PoolTaskContext, today: boolean, replace: boolean = false): BuildingPlanContentDTO {
    let current: BuildingPlanContentDTO = content;
    const pools: readonly PlanPool[] = ['banned', 'regular'];
    for (const pool of pools) {
        current.programs[pool].forEach((item: PlanItemDTO, index: number): void => {
            if (!isPoolTask(item)) {
                return;
            }
            let next: PlanTaskItemDTO = item;
            if (!today) {
                if ('frozen' in item) {
                    const { frozen: _removed, ...rest }: PlanTaskItemDTO = item;
                    next = rest;
                }
            } else {
                const fresh: Record<string, PlanFrozenTargetDTO> | null = freezePoolTask(current, pool, item.task, context, index);
                if (fresh !== null && (replace || !Object.keys(fresh).every((user_id: string): boolean => item.frozen?.[user_id] !== undefined))) {
                    next = { ...item, frozen: replace ? fresh : { ...fresh, ...item.frozen } };
                }
            }
            if (next !== item) {
                const programs: PlanItemDTO[] = [...current.programs[pool]];
                programs[index] = next;
                current = { ...current, programs: { ...current.programs, [pool]: programs } };
            }
        });
    }
    return current;
}

/**
 * Élément de maison visé par une consigne.
 * @param {PlanTaskDTO} task Consigne.
 * @returns {string | null | undefined} Nul pour l'habitation, clé de l'amélioration, absent pour une autre consigne.
 */
function homeKeyOf(task: PlanTaskDTO): string | null | undefined {
    if (task.kind === 'home') {
        return null;
    }
    return task.kind === 'homeUpgrade' && typeof task.ref === 'string' ? task.ref : undefined;
}

/**
 * Pour l'habitation et chaque amélioration, seule la consigne au niveau visé le plus haut (la première à égalité) garde ses PA.
 * @param {readonly PlanTaskDTO[]} tasks Consignes effectives d'un citoyen.
 * @returns {PlanTaskDTO[]} Consignes, copiées quand leurs PA passent à 0.
 */
function keepHighestHomeWork(tasks: readonly PlanTaskDTO[]): PlanTaskDTO[] {
    const best: Map<string | null, number> = new Map<string | null, number>();
    tasks.forEach((task: PlanTaskDTO, index: number): void => {
        const key: string | null | undefined = homeKeyOf(task);
        const kept: number | undefined = key === undefined ? undefined : best.get(key);
        if (key !== undefined && (kept === undefined || (task.level ?? 0) > (tasks[kept].level ?? 0))) {
            best.set(key, index);
        }
    });
    return tasks.map((task: PlanTaskDTO, index: number): PlanTaskDTO => {
        const key: string | null | undefined = homeKeyOf(task);
        return key === undefined || best.get(key) === index || task.pa === 0 ? task : { ...task, pa: 0 };
    });
}

/**
 * Lignes de budget négatives des consignes de poche à « PA comptés » non nuls et des réparations d'objets (PA calculés à défaut),
 * poche des bannis puis non-bannis ; ajoutées en fin des lignes de la ville par {@link expandPoolTasks}.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {ReadonlyMap<number, HomeLevelRef>} homes Niveaux de maison du référentiel (libellés).
 * @param {ManufactureRef | null} [manufacture] Manufacture de la ville, nulle ou absente si inconnue.
 * @returns {PlanTownLineDTO[]} Lignes.
 */
export function poolTaskBudgetLines(content: BuildingPlanContentDTO, homes: ReadonlyMap<number, HomeLevelRef>, manufacture: ManufactureRef | null = null): PlanTownLineDTO[] {
    const lines: PlanTownLineDTO[] = [];
    for (const pool of ['banned', 'regular'] as PlanPool[]) {
        content.programs[pool].forEach((item: PlanItemDTO, index: number): void => {
            if (!isPoolTask(item)) {
                return;
            }
            const auto: number = item.task.kind === 'repair' ? repairTaskPa(item.task, manufactureBefore(content, pool, index, manufacture)) : 0;
            const pa: number = typeof item.budgetPa === 'number' ? item.budgetPa : auto;
            if (pa !== 0) {
                lines.push({ label: taskLabel(item.task, homes), pool, pa: -pa });
            }
        });
    }
    return lines;
}

/**
 * Répartit les consignes de poche des programmes sur les citoyens : leurs copies suivent les consignes propres de chacun, et un
 * total « PA comptés » devient une ligne de budget négative de la poche. Pour l'habitation et chaque amélioration, seule la consigne
 * au niveau visé le plus haut de chaque citoyen garde ses PA. L'entrée n'est pas modifiée.
 * @param {BuildingPlanContentDTO} content Contenu du plan.
 * @param {PoolTaskContext} context Contexte de répartition.
 * @returns {BuildingPlanContentDTO} Contenu avec les consignes réparties.
 */
export function expandPoolTasks(content: BuildingPlanContentDTO, context: PoolTaskContext): BuildingPlanContentDTO {
    const items: Record<PlanPool, PlanTaskItemDTO[]> = {
        banned: content.programs.banned.filter(isPoolTask),
        regular: content.programs.regular.filter(isPoolTask)
    };
    const citizens: PlanCitizenDTO[] = content.citizens.map((entry: PlanCitizenDTO): PlanCitizenDTO => ({ ...entry }));
    for (const citizen of context.citizens) {
        const index: number = citizens.findIndex((candidate: PlanCitizenDTO): boolean => candidate.userId === citizen.userId);
        const own: readonly PlanTaskDTO[] = index < 0 ? [] : citizens[index].tasks;
        const copies: PlanTaskDTO[] = citizenCopies(own, items[citizenPool(content, citizen)], citizen, context)
            .map(([item, copy]: [PlanTaskItemDTO, PlanTaskDTO]): PlanTaskDTO => (item.budgetPa === null || item.budgetPa === undefined ? copy : { ...copy, pa: 0 }));
        const tasks: PlanTaskDTO[] = keepHighestHomeWork([...own, ...copies]);
        if (index >= 0) {
            citizens[index].tasks = tasks;
        } else if (copies.length > 0) {
            citizens.push({ userId: citizen.userId, tasks });
        }
    }
    return { ...content, citizens, townLines: [...content.townLines, ...poolTaskBudgetLines(content, context.homes, context.manufacture ?? null)] };
}
