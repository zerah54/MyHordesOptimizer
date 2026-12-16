import { HomeUpgradeRef } from './home-upgrades.util';
import {
    BuildingPlanContentDTO,
    emptyPlanContent,
    PlanCitizenDTO,
    PlanFrozenTargetDTO,
    PlanItemDTO,
    PlanTaskDTO,
    PlanTaskItemDTO,
    PlanTownLineDTO
} from './plan.types';
import { CitizenRef, HomeLevelRef } from './plan-evaluation.util';
import { expandPoolTasks, freezePoolTask, freezePoolTasksForDay, poolTaskAutoPa, poolTaskBudgetLines, PoolTaskContext } from './pool-tasks.util';

function home(level: number, ap: number): HomeLevelRef {
    return { level, label: `Niv ${level}`, def: 0, ap, apUrbanism: ap, resources: [], resourcesUrbanism: [] };
}

function citizen(userId: number, overrides: Partial<CitizenRef> = {}): CitizenRef {
    return { userId, name: `C${userId}`, banned: false, technician: false, homeLevel: 1, upgradeLevels: null, ...overrides };
}

function context(overrides: Partial<PoolTaskContext> = {}): PoolTaskContext {
    return {
        citizens: [citizen(1), citizen(2, { banned: true })],
        homes: new Map<number, HomeLevelRef>([2, 3, 4, 5].map((level: number): [number, HomeLevelRef] => [level, home(level, level * 10)])),
        homeUpgrades: [],
        chaos: false,
        ...overrides
    };
}

function item(task: Partial<PlanTaskDTO>, extra: Partial<PlanTaskItemDTO> = {}): PlanTaskItemDTO {
    return { kind: 'task', task: { id: 'g1', kind: 'action', ref: 'home_crows', pa: 0, ...task }, ...extra };
}

function content(regular: PlanItemDTO[], banned: PlanItemDTO[] = []): BuildingPlanContentDTO {
    return { ...emptyPlanContent(), programs: { regular, banned } };
}

function tasksOf(result: BuildingPlanContentDTO, userId: number): PlanTaskDTO[] {
    return result.citizens.find((entry: PlanCitizenDTO): boolean => entry.userId === userId)?.tasks ?? [];
}

describe('expandPoolTasks', (): void => {
    it('donne une action de la poche normale à chaque non-banni avec ses PA et l\'id de l\'élément', (): void => {
        const result: BuildingPlanContentDTO = expandPoolTasks(content([item({})]), context());
        expect(tasksOf(result, 1)).toEqual([{ id: 'g1', kind: 'action', ref: 'home_crows', pa: 1 }]);
        expect(tasksOf(result, 2)).toEqual([]);
    });

    it('donne l\'élément de la poche des bannis aux seuls bannis, selon la poche saisie dans le plan', (): void => {
        const base: BuildingPlanContentDTO = content([], [item({})]);
        const result: BuildingPlanContentDTO = expandPoolTasks(base, context());
        expect(tasksOf(result, 1)).toEqual([]);
        expect(tasksOf(result, 2).length).toBe(1);
        const forced: BuildingPlanContentDTO = { ...base, citizens: [{ userId: 1, tasks: [], banned: true }] };
        expect(tasksOf(expandPoolTasks(forced, context()), 1).length).toBe(1);
    });

    it('calcule les PA d\'une habitation depuis le niveau de chacun, omise au niveau atteint', (): void => {
        const base: BuildingPlanContentDTO = content([item({ kind: 'home', ref: undefined, level: 4 })]);
        const result: BuildingPlanContentDTO = expandPoolTasks(base, context({ citizens: [citizen(1, { homeLevel: 2 }), citizen(3, { homeLevel: 4 })] }));
        expect(tasksOf(result, 1)[0].pa).toBe(70);
        expect(tasksOf(result, 3)).toEqual([]);
    });

    it('ne compte que la consigne d\'habitation au niveau le plus haut, les autres passent à 0 PA', (): void => {
        const base: BuildingPlanContentDTO = content([
            item({ id: 'a', kind: 'home', ref: undefined, level: 4 }),
            item({ id: 'b', kind: 'home', ref: undefined, level: 5 })
        ]);
        const tasks: PlanTaskDTO[] = tasksOf(expandPoolTasks(base, context({ citizens: [citizen(1, { homeLevel: 2 })] })), 1);
        expect(tasks.map((task: PlanTaskDTO): [string | null | undefined, number] => [task.id, task.pa])).toEqual([['a', 0], ['b', 120]]);
    });

    it('applique la règle du niveau le plus haut aux consignes propres, sans modifier l\'entrée', (): void => {
        const own: PlanTaskDTO = { id: 'own', kind: 'home', level: 3, pa: 30 };
        const base: BuildingPlanContentDTO = { ...content([item({ kind: 'home', ref: undefined, level: 5 })]), citizens: [{ userId: 1, tasks: [own] }] };
        const result: BuildingPlanContentDTO = expandPoolTasks(base, context({ citizens: [citizen(1, { homeLevel: 2 })] }));
        expect(tasksOf(result, 1).map((task: PlanTaskDTO): number => task.pa)).toEqual([0, 120]);
        expect(own.pa).toBe(30);
        expect(base.citizens[0].tasks).toEqual([own]);
    });

    it('omet Fouiller les déchets hors chaos pour un non-banni, la donne en chaos', (): void => {
        const base: BuildingPlanContentDTO = content([item({ ref: 'trash' })]);
        expect(tasksOf(expandPoolTasks(base, context()), 1)).toEqual([]);
        expect(tasksOf(expandPoolTasks(base, context({ chaos: true })), 1).length).toBe(1);
    });

    it('avec « PA comptés », met les copies à 0 PA et ajoute une ligne de budget négative', (): void => {
        const result: BuildingPlanContentDTO = expandPoolTasks(content([item({}, { budgetPa: 120 })]), context());
        expect(tasksOf(result, 1)[0].pa).toBe(0);
        expect(result.townLines).toEqual([{ label: 'Cartographier le désert', pool: 'regular', pa: -120 }]);
    });

    it('avec « PA comptés » à 0, copies à 0 PA et aucune ligne de budget', (): void => {
        const result: BuildingPlanContentDTO = expandPoolTasks(content([item({}, { budgetPa: 0 })]), context());
        expect(tasksOf(result, 1)[0].pa).toBe(0);
        expect(result.townLines).toEqual([]);
    });

    it('laisse intact un contenu sans élément task ni consignes d\'habitation alternatives', (): void => {
        const base: BuildingPlanContentDTO = {
            ...content([{ buildingId: 1, kind: 'build', targetRemaining: 0 }, { kind: 'instruction', text: 'Note' }]),
            citizens: [{ userId: 1, tasks: [{ id: 'own', kind: 'home', level: 3, pa: 30 }] }]
        };
        expect(expandPoolTasks(base, context())).toEqual(base);
    });

    it('applique la règle du niveau le plus haut aux consignes propres même sans élément task', (): void => {
        const base: BuildingPlanContentDTO = {
            ...content([]),
            citizens: [{ userId: 1, tasks: [{ id: 'a', kind: 'home', level: 4, pa: 70 }, { id: 'b', kind: 'home', level: 5, pa: 120 }] }]
        };
        const tasks: PlanTaskDTO[] = tasksOf(expandPoolTasks(base, context()), 1);
        expect(tasks.map((task: PlanTaskDTO): number => task.pa)).toEqual([0, 120]);
        expect(base.citizens[0].tasks[0].pa).toBe(70);
    });

    it('donne une amélioration avec ses PA, on l\'omet sans habitation au niveau 1 ou si sa clé est inconnue du référentiel', (): void => {
        const upgrades: HomeUpgradeRef[] = [{ key: 'LAB', label: 'Labo', max_level: 2, levels: [{ level: 1, ap: 5 }, { level: 2, ap: 8 }] }];
        const base: BuildingPlanContentDTO = content([item({ kind: 'homeUpgrade', ref: 'LAB', level: null, pa: 0 })]);
        const ctx: PoolTaskContext = context({
            homeUpgrades: upgrades,
            citizens: [citizen(1, { upgradeLevels: new Map<string, number>() }), citizen(3, { homeLevel: 0, upgradeLevels: new Map<string, number>() })]
        });
        const result: BuildingPlanContentDTO = expandPoolTasks(base, ctx);
        expect(tasksOf(result, 1).map((task: PlanTaskDTO): [number | null | undefined, number] => [task.level, task.pa])).toEqual([[1, 5]]);
        expect(tasksOf(result, 3)).toEqual([]);
        expect(tasksOf(expandPoolTasks(base, { ...ctx, homeUpgrades: [] }), 1)).toEqual([]);
    });

    it('garde les PA saisis d\'une consigne libre', (): void => {
        const result: BuildingPlanContentDTO = expandPoolTasks(content([item({ kind: 'free', ref: undefined, label: 'Aider', pa: 7 })]), context());
        expect(tasksOf(result, 1)).toEqual([{ id: 'g1', kind: 'free', label: 'Aider', pa: 7 }]);
    });

    it('borne les utilisations d\'une action aux possibilités du citoyen', (): void => {
        const ctx: PoolTaskContext = context({ citizens: [citizen(1, { jobKey: 'dig' }), citizen(3)] });
        const result: BuildingPlanContentDTO = expandPoolTasks(content([item({ ref: 'home_scavenge', count: 5 })]), ctx);
        expect(tasksOf(result, 1)).toEqual([{ id: 'g1', kind: 'action', ref: 'home_scavenge', count: 3, pa: 3 }]);
        expect(tasksOf(result, 3)).toEqual([{ id: 'g1', kind: 'action', ref: 'home_scavenge', pa: 2 }]);
        const fewer: BuildingPlanContentDTO = expandPoolTasks(content([item({ ref: 'home_scavenge', count: 2 })]), ctx);
        expect(tasksOf(fewer, 1)[0]).toEqual({ id: 'g1', kind: 'action', ref: 'home_scavenge', count: 2, pa: 2 });
    });
});

describe('poolTaskAutoPa', (): void => {
    it('somme les PA calculés des citoyens de la poche', (): void => {
        const base: BuildingPlanContentDTO = content([item({})]);
        const ctx: PoolTaskContext = context({ citizens: [citizen(1), citizen(3), citizen(2, { banned: true })] });
        expect(poolTaskAutoPa(base, 'regular', base.programs.regular[0] as PlanTaskItemDTO, ctx)).toBe(2);
    });
});

describe('niveaux figés des consignes de maison', (): void => {
    const home_task: Partial<PlanTaskDTO> = { kind: 'home', ref: undefined, level: null };

    it('fige pour chaque citoyen de la poche son niveau visé et ses PA (omise s\'il n\'a rien à faire), nul pour une consigne libre', (): void => {
        const ctx: PoolTaskContext = context({ citizens: [citizen(1, { homeLevel: 2 }), citizen(3, { homeLevel: 5 }), citizen(2, { banned: true })] });
        const base: BuildingPlanContentDTO = content([]);
        expect(freezePoolTask(base, 'regular', { id: 'g1', kind: 'home', level: null, pa: 0 }, ctx)).toEqual({ '1': { level: 3, pa: 30 }, '3': { pa: 0, omitted: true } });
        expect(freezePoolTask(base, 'banned', { id: 'g1', kind: 'home', level: 4, pa: 0 }, ctx)).toEqual({ '2': { level: 4, pa: 90 } });
        expect(freezePoolTask(base, 'regular', { id: 'g1', kind: 'free', label: 'x', pa: 3 }, ctx)).toBeNull();
    });

    it('garde la copie et ses PA une fois le niveau visé atteint', (): void => {
        const frozen: Record<string, PlanFrozenTargetDTO> = { '1': { level: 4, pa: 70 } };
        const base: BuildingPlanContentDTO = content([item({ ...home_task, level: 4 }, { frozen })]);
        const tasks: PlanTaskDTO[] = tasksOf(expandPoolTasks(base, context({ citizens: [citizen(1, { homeLevel: 4 })] })), 1);
        expect(tasks).toEqual([{ id: 'g1', kind: 'home', ref: undefined, level: 4, pa: 70 }]);
    });

    it('« niveau suivant » figé ne recible pas le niveau d\'après quand le citoyen progresse', (): void => {
        const before: PoolTaskContext = context({ citizens: [citizen(1, { homeLevel: 2 })] });
        const frozen: Record<string, PlanFrozenTargetDTO> | null = freezePoolTask(content([]), 'regular', { id: 'g1', kind: 'home', level: null, pa: 0 }, before);
        const base: BuildingPlanContentDTO = content([item(home_task, { frozen })]);
        const after: PoolTaskContext = context({ citizens: [citizen(1, { homeLevel: 3 })] });
        expect(tasksOf(expandPoolTasks(base, after), 1).map((task: PlanTaskDTO): [number | null | undefined, number] => [task.level, task.pa])).toEqual([[3, 30]]);
        expect(poolTaskAutoPa(base, 'regular', base.programs.regular[0] as PlanTaskItemDTO, after)).toBe(30);
    });

    it('calcule en direct la copie d\'un citoyen absent du gel (arrivant)', (): void => {
        const base: BuildingPlanContentDTO = content([item(home_task, { frozen: { '1': { level: 3, pa: 30 } } })]);
        const ctx: PoolTaskContext = context({ citizens: [citizen(1, { homeLevel: 3 }), citizen(3, { homeLevel: 3 })] });
        expect(tasksOf(expandPoolTasks(base, ctx), 3).map((task: PlanTaskDTO): [number | null | undefined, number] => [task.level, task.pa])).toEqual([[4, 40]]);
        expect(poolTaskAutoPa(base, 'regular', base.programs.regular[0] as PlanTaskItemDTO, ctx)).toBe(70);
    });

    it('garde une amélioration figée même si sa clé a disparu du référentiel', (): void => {
        const base: BuildingPlanContentDTO = content([item({ kind: 'homeUpgrade', ref: 'LAB', level: null }, { frozen: { '1': { level: 2, pa: 8 } } })]);
        const tasks: PlanTaskDTO[] = tasksOf(expandPoolTasks(base, context({ citizens: [citizen(1)] })), 1);
        expect(tasks.map((task: PlanTaskDTO): [number | null | undefined, number] => [task.level, task.pa])).toEqual([[2, 8]]);
    });
});

describe('gel de toutes les consignes calculées', (): void => {
    const upgrades: HomeUpgradeRef[] = [{ key: 'REST', label: 'Coin sieste', max_level: 3, levels: [{ level: 1, ap: 6 }, { level: 2, ap: 9 }, { level: 3, ap: 12 }] }];
    const homes: Map<number, HomeLevelRef> = new Map<number, HomeLevelRef>([1, 2, 3, 4, 5].map((level: number): [number, HomeLevelRef] => [level, home(level, level * 10)]));

    function pairs(result: BuildingPlanContentDTO, userId: number): [string | null | undefined, number | null | undefined, number][] {
        return tasksOf(result, userId).map((task: PlanTaskDTO): [string | null | undefined, number | null | undefined, number] => [task.id, task.level ?? task.count, task.pa]);
    }

    it('fige les PA et utilisations d\'une action pour chaque citoyen de la poche', (): void => {
        const ctx: PoolTaskContext = context({ citizens: [citizen(1, { jobKey: 'dig' }), citizen(3)] });
        expect(freezePoolTask(content([]), 'regular', { id: 'g1', kind: 'action', ref: 'home_scavenge', count: 5, pa: 0 }, ctx)).toEqual({ '1': { count: 3, pa: 3 }, '3': { pa: 2 } });
    });

    it('lit une action figée (PA et utilisations) sans la recalculer', (): void => {
        const base: BuildingPlanContentDTO = content([item({ ref: 'home_scavenge', count: null }, { frozen: { '1': { count: 2, pa: 9 }, '3': { pa: 0, omitted: true } } })]);
        const ctx: PoolTaskContext = context({ citizens: [citizen(1, { jobKey: 'dig' }), citizen(3)] });
        expect(tasksOf(expandPoolTasks(base, ctx), 1)).toEqual([{ id: 'g1', kind: 'action', ref: 'home_scavenge', count: 2, pa: 9 }]);
        expect(tasksOf(expandPoolTasks(base, ctx), 3)).toEqual([]);
        expect(poolTaskAutoPa(base, 'regular', base.programs.regular[0] as PlanTaskItemDTO, ctx)).toBe(9);
    });

    it('Fouiller les déchets : figée comme permise, l\'omission hors chaos reste calculée à la lecture', (): void => {
        const frozen: Record<string, PlanFrozenTargetDTO> | null = freezePoolTask(content([]), 'regular', { id: 'g1', kind: 'action', ref: 'trash', pa: 0 }, context());
        expect(frozen?.['1']).toEqual({ count: 4, pa: 4 });
        const base: BuildingPlanContentDTO = content([item({ ref: 'trash' }, { frozen })]);
        expect(tasksOf(expandPoolTasks(base, context()), 1)).toEqual([]);
        expect(tasksOf(expandPoolTasks(base, context({ chaos: true })), 1).length).toBe(1);
    });

    it('une copie omise au gel le reste, même si le citoyen redevient éligible', (): void => {
        const base: BuildingPlanContentDTO = content([item({ kind: 'home', ref: undefined, level: null }, { frozen: { '1': { pa: 0, omitted: true } } })]);
        expect(tasksOf(expandPoolTasks(base, context()), 1)).toEqual([]);
        expect(poolTaskAutoPa(base, 'regular', base.programs.regular[0] as PlanTaskItemDTO, context())).toBe(0);
    });

    it('omet une amélioration pour un non-héros (métier inconnu = permis)', (): void => {
        const rest: PlanTaskItemDTO = item({ kind: 'homeUpgrade', ref: 'REST', level: null });
        const ctx: PoolTaskContext = context({
            homeUpgrades: upgrades,
            citizens: [citizen(1, { heroic: false, upgradeLevels: new Map<string, number>() }), citizen(3, { upgradeLevels: new Map<string, number>() })]
        });
        expect(tasksOf(expandPoolTasks(content([rest]), ctx), 1)).toEqual([]);
        expect(pairs(expandPoolTasks(content([rest]), ctx), 3)).toEqual([['g1', 1, 6]]);
        expect(freezePoolTask(content([]), 'regular', rest.task, ctx)).toEqual({ '1': { pa: 0, omitted: true }, '3': { level: 1, pa: 6 } });
    });

    it('une habitation globale placée avant débloque une amélioration globale', (): void => {
        const ctx: PoolTaskContext = context({ homes, homeUpgrades: upgrades, citizens: [citizen(1, { homeLevel: 0, upgradeLevels: new Map<string, number>() })] });
        const house: PlanTaskItemDTO = item({ id: 'h', kind: 'home', ref: undefined, level: null });
        const rest: PlanTaskItemDTO = item({ id: 'r', kind: 'homeUpgrade', ref: 'REST', level: null });
        expect(pairs(expandPoolTasks(content([house, rest]), ctx), 1)).toEqual([['h', 1, 10], ['r', 1, 6]]);
        expect(pairs(expandPoolTasks(content([rest, house]), ctx), 1)).toEqual([['h', 1, 10]]);
        expect(freezePoolTask(content([house]), 'regular', rest.task, ctx)).toEqual({ '1': { level: 1, pa: 6 } });
        expect(freezePoolTask(content([rest, house]), 'regular', rest.task, ctx, 0)).toEqual({ '1': { pa: 0, omitted: true } });
    });

    it('niveau inconnu : aucune entrée de gel (calcul direct), gelée une fois le niveau connu', (): void => {
        const ctx: PoolTaskContext = context({ homes, homeUpgrades: upgrades, citizens: [citizen(1, { homeLevel: null }), citizen(3, { homeLevel: 1, upgradeLevels: null })] });
        const house: PlanTaskDTO = { id: 'h', kind: 'home', level: null, pa: 0 };
        const rest: PlanTaskDTO = { id: 'r', kind: 'homeUpgrade', ref: 'REST', level: 2, pa: 0 };
        expect(freezePoolTask(content([]), 'regular', house, ctx)).toEqual({ '3': { level: 2, pa: 20 } });
        expect(freezePoolTask(content([]), 'regular', rest, ctx)).toEqual({});
        const base: BuildingPlanContentDTO = content([item(house, { frozen: { '3': { level: 2, pa: 20 } } })]);
        expect(freezePoolTasksForDay(base, ctx, true)).toBe(base);
        const known: PoolTaskContext = { ...ctx, citizens: [citizen(1, { homeLevel: 2 })] };
        expect((freezePoolTasksForDay(base, known, true).programs.regular[0] as PlanTaskItemDTO).frozen).toEqual({ '1': { level: 3, pa: 30 }, '3': { level: 2, pa: 20 } });
    });

    it('PA comptés automatiques : après la règle du niveau le plus haut, « PA comptés » ignoré', (): void => {
        const global: PlanTaskItemDTO = item({ kind: 'home', ref: undefined, level: null }, { budgetPa: 5 });
        const base: BuildingPlanContentDTO = { ...content([global]), citizens: [{ userId: 1, tasks: [{ id: 'own', kind: 'home', level: 5, pa: 120 }] }] };
        const ctx: PoolTaskContext = context({ citizens: [citizen(1, { homeLevel: 2 }), citizen(3, { homeLevel: 2 })] });
        expect(poolTaskAutoPa(base, 'regular', global, ctx)).toBe(30);
    });
});

describe('freezePoolTasksForDay', (): void => {
    const house: Partial<PlanTaskDTO> = { kind: 'home', ref: undefined, level: null };
    const ctx: PoolTaskContext = context({ citizens: [citizen(1, { homeLevel: 3 }), citizen(3, { homeLevel: 2 })] });

    it('jour courant : complète le gel des citoyens sans entrée, garde les entrées existantes', (): void => {
        const base: BuildingPlanContentDTO = content([item(house, { frozen: { '1': { level: 3, pa: 30 } } }), { kind: 'instruction', text: 'x' }]);
        const result: BuildingPlanContentDTO = freezePoolTasksForDay(base, ctx, true);
        expect((result.programs.regular[0] as PlanTaskItemDTO).frozen).toEqual({ '1': { level: 3, pa: 30 }, '3': { level: 3, pa: 30 } });
        expect(result.programs.regular[1]).toBe(base.programs.regular[1]);
        expect((base.programs.regular[0] as PlanTaskItemDTO).frozen).toEqual({ '1': { level: 3, pa: 30 } });
        expect(freezePoolTasksForDay(result, ctx, true)).toBe(result);
    });

    it('jour courant, remplacement : regèle tout sur les niveaux actuels', (): void => {
        const base: BuildingPlanContentDTO = content([item(house, { frozen: { '1': { level: 3, pa: 30 }, '99': { level: 2, pa: 20 } } })]);
        expect((freezePoolTasksForDay(base, ctx, true, true).programs.regular[0] as PlanTaskItemDTO).frozen).toEqual({ '1': { level: 4, pa: 40 }, '3': { level: 3, pa: 30 } });
    });

    it('remplacement : chaque consigne voit le nouveau gel des consignes placées avant', (): void => {
        const upgrades: HomeUpgradeRef[] = [{ key: 'REST', label: 'Coin sieste', max_level: 3, levels: [{ level: 1, ap: 6 }, { level: 2, ap: 9 }, { level: 3, ap: 12 }] }];
        const homes: Map<number, HomeLevelRef> = new Map<number, HomeLevelRef>([1, 2].map((level: number): [number, HomeLevelRef] => [level, home(level, level * 10)]));
        const zero: PoolTaskContext = context({ homes, homeUpgrades: upgrades, citizens: [citizen(1, { homeLevel: 0, upgradeLevels: new Map<string, number>() })] });
        const base: BuildingPlanContentDTO = content([
            item({ id: 'h', ...house }, { frozen: { '1': { pa: 0, omitted: true } } }),
            item({ id: 'r', kind: 'homeUpgrade', ref: 'REST', level: null }, { frozen: { '1': { pa: 0, omitted: true } } })
        ]);
        const result: BuildingPlanContentDTO = freezePoolTasksForDay(base, zero, true, true);
        expect(result.programs.regular.map((entry: PlanItemDTO): Record<string, PlanFrozenTargetDTO> | null | undefined => (entry as PlanTaskItemDTO).frozen)).toEqual([
            { '1': { level: 1, pa: 10 } },
            { '1': { level: 1, pa: 6 } }
        ]);
    });

    it('jour à venir : retire le gel (calcul direct)', (): void => {
        const base: BuildingPlanContentDTO = content([item(house, { frozen: { '1': { level: 3, pa: 30 } } })]);
        const result: BuildingPlanContentDTO = freezePoolTasksForDay(base, ctx, false);
        expect('frozen' in result.programs.regular[0]).toBe(false);
        expect(freezePoolTasksForDay(result, ctx, false)).toBe(result);
    });
});

describe('poolTaskBudgetLines', (): void => {
    it('lignes négatives des consignes à « PA comptés » non nuls, poche des bannis d\'abord', (): void => {
        const base: BuildingPlanContentDTO = content([item({}, { budgetPa: 12 }), item({ id: 'g2' }, { budgetPa: 0 })], [item({ id: 'g3' }, { budgetPa: 4 })]);
        expect(poolTaskBudgetLines(base, context().homes)).toEqual([
            { label: 'Cartographier le désert', pool: 'banned', pa: -4 },
            { label: 'Cartographier le désert', pool: 'regular', pa: -12 }
        ]);
    });
});

describe('consigne « Réparer les objets »', (): void => {
    const repair: Partial<PlanTaskDTO> = { kind: 'repair', ref: undefined, count: 4 };
    const factory = (built: boolean): PoolTaskContext => context({ manufacture: { id: 7, built } });

    it('aucune copie chez les citoyens, une ligne de budget pour la poche (kit rouge, scie)', (): void => {
        const result: BuildingPlanContentDTO = expandPoolTasks(content([item(repair)]), factory(false));

        expect(tasksOf(result, 1)).toEqual([]);
        expect(result.townLines).toEqual([{ label: expect.any(String) as unknown as string, pool: 'regular', pa: -12 }]);
    });

    it('Manufacture terminée avant la consigne : −1 PA par réparation ; « PA comptés » l emporte', (): void => {
        const before: BuildingPlanContentDTO = content([{ buildingId: 7, kind: 'build', targetRemaining: 0 }, item(repair)]);
        const counted: BuildingPlanContentDTO = content([item(repair, { budgetPa: 5 })]);

        expect(poolTaskBudgetLines(before, context().homes, { id: 7, built: false }).map((line: PlanTownLineDTO) => line.pa)).toEqual([-8]);
        expect(poolTaskAutoPa(before, 'regular', before.programs.regular[1] as PlanTaskItemDTO, factory(false))).toBe(8);
        expect(poolTaskBudgetLines(counted, context().homes, null).map((line: PlanTownLineDTO) => line.pa)).toEqual([-5]);
    });

    it('jamais figée', (): void => {
        expect(freezePoolTask(content([item(repair)]), 'regular', { id: 'g1', kind: 'repair', count: 4, pa: 0 }, factory(true))).toBeNull();
    });
});
