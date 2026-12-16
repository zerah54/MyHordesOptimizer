import { Bag } from '../../../_abstract_model/types/bag.class';
import { Building } from '../../../_abstract_model/types/building.class';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { Item } from '../../../_abstract_model/types/item.class';
import { NightwatchItemDefDTO, NightwatchPlanDTO } from '../../nightwatch/nightwatch.types';
import { BuildingPlanContentDTO, emptyPlanContent, PlanItemDTO, PlanTaskDTO, TownBuildingStateDTO } from './plan.types';
import {
    brokenInBags,
    brokenInBank,
    MANUFACTURE_UID,
    manufactureAfter,
    manufactureBefore,
    manufactureRefOf,
    nightwatchRepairCount,
    repairKitNeeds,
    repairTaskPa,
    repairUnitPa
} from './repair-task.util';

describe('repair-task.util', (): void => {
    const repair = (overrides: Partial<PlanTaskDTO> = {}): PlanTaskDTO => ({ kind: 'repair', count: 4, pa: 0, ...overrides });

    describe('repairUnitPa', (): void => {
        it('kit vert : 1 PA', (): void => {
            expect(repairUnitPa('green', true, true)).toBe(1);
            expect(repairUnitPa('green', false, false)).toBe(1);
        });

        it('kit rouge : 1 PA + remise en état (3 − scie − Manufacture)', (): void => {
            expect(repairUnitPa('red', true, true)).toBe(2);
            expect(repairUnitPa('red', true, false)).toBe(3);
            expect(repairUnitPa('red', false, true)).toBe(3);
            expect(repairUnitPa('red', false, false)).toBe(4);
        });
    });

    describe('repairTaskPa', (): void => {
        it('kit rouge et scie par défaut', (): void => {
            expect(repairTaskPa(repair(), false)).toBe(12);
            expect(repairTaskPa(repair(), true)).toBe(8);
        });

        it('kit vert, sans scie, nombre absent = 0', (): void => {
            expect(repairTaskPa(repair({ kit: 'green' }), false)).toBe(4);
            expect(repairTaskPa(repair({ saw: false }), false)).toBe(16);
            expect(repairTaskPa(repair({ count: null }), false)).toBe(0);
        });
    });

    describe('manufactureBefore', (): void => {
        const build = (building_id: number): PlanItemDTO => ({ buildingId: building_id, kind: 'build', targetRemaining: 0 });
        const task: PlanItemDTO = { kind: 'task', task: repair() };

        it('construite : vrai', (): void => {
            expect(manufactureBefore(emptyPlanContent(), 'regular', 0, { id: 7, built: true })).toBe(true);
        });

        it('terminée dans la poche avant la consigne seulement', (): void => {
            const content: BuildingPlanContentDTO = { ...emptyPlanContent(), programs: { banned: [], regular: [build(7), task, build(8)] } };
            const after: BuildingPlanContentDTO = { ...emptyPlanContent(), programs: { banned: [], regular: [task, build(7)] } };

            expect(manufactureBefore(content, 'regular', 1, { id: 7, built: false })).toBe(true);
            expect(manufactureBefore(after, 'regular', 0, { id: 7, built: false })).toBe(false);
            expect(manufactureBefore(content, 'regular', 1, null)).toBe(false);
        });

        it('une étape laissée en cours ne compte pas', (): void => {
            const content: BuildingPlanContentDTO = { ...emptyPlanContent(), programs: { banned: [], regular: [{ ...build(7), mode: 'leave' as const, targetRemaining: 5 } as PlanItemDTO, task] } };

            expect(manufactureBefore(content, 'regular', 1, { id: 7, built: false })).toBe(false);
        });

        it('terminée dans une poche : construite les jours suivants', (): void => {
            const content: BuildingPlanContentDTO = { ...emptyPlanContent(), programs: { banned: [build(7)], regular: [] } };

            expect(manufactureAfter({ id: 7, built: false }, content)).toEqual({ id: 7, built: true });
            expect(manufactureAfter({ id: 7, built: false }, emptyPlanContent())).toEqual({ id: 7, built: false });
            expect(manufactureAfter(null, content)).toBeNull();
        });

        it('référence tirée du référentiel et de l état synchronisé', (): void => {
            const buildings: Building[] = [{ id: 7, uid: MANUFACTURE_UID }, { id: 8, uid: 'other' }] as Building[];

            expect(manufactureRefOf(buildings, [{ buildingId: 7, isBuilt: true } as TownBuildingStateDTO])).toEqual({ id: 7, built: true });
            expect(manufactureRefOf(buildings, [])).toEqual({ id: 7, built: false });
            expect(manufactureRefOf([], [])).toBeNull();
        });

        it('uid de la Manufacture', (): void => {
            expect(MANUFACTURE_UID).toBe('small_factory_#00');
        });
    });

    describe('repairKitNeeds', (): void => {
        it('kits verts des consignes de réparation des deux poches', (): void => {
            const content: BuildingPlanContentDTO = {
                ...emptyPlanContent(),
                programs: { banned: [{ kind: 'task' as const, task: repair({ kit: 'green', count: 2 }) }], regular: [{ kind: 'task' as const, task: repair({ kit: 'green', count: 3 }) }, { kind: 'task' as const, task: repair() }] }
            };

            expect(repairKitNeeds(content, 55)).toEqual([{ itemId: 55, count: 5 }]);
            expect(repairKitNeeds(content, null)).toEqual([]);
            expect(repairKitNeeds(emptyPlanContent(), 55)).toEqual([]);
        });
    });

    describe('pré-remplissage', (): void => {
        const item = (id: number, broken: boolean, bank_count: number = 1): Item => Object.assign(new Item(), { id, is_broken: broken, bank_count });

        it('banque : somme des objets cassés', (): void => {
            expect(brokenInBank([item(1, true, 3), item(1, false, 5), item(2, true, 2)])).toBe(5);
        });

        it('sacs : un objet cassé par exemplaire', (): void => {
            const citizen = (items: Item[]): Citizen => Object.assign(new Citizen(), { bag: Object.assign(new Bag(), { items }) });

            expect(brokenInBags([citizen([item(1, true), item(2, false)]), citizen([item(3, true)]), new Citizen()])).toBe(2);
        });

        it('veille d hier : objets à réparer portés par les veilleurs de la proposition effective du jour', (): void => {
            const def = (usage: NightwatchItemDefDTO['usage']): NightwatchItemDefDTO => ({ usage } as NightwatchItemDefDTO);
            const plan = (day: number, effective: boolean, items: Record<number, number>): NightwatchPlanDTO =>
                ({ day, isEffective: effective, content: { watchers: [{ userId: 1, statuses: [], items }, { userId: 2, statuses: [], items: { 10: 1 } }], manualStock: {} } } as unknown as NightwatchPlanDTO);
            const referential: Record<number, NightwatchItemDefDTO> = { 10: def('repair'), 11: def('single'), 12: def('repair') };
            const plans: NightwatchPlanDTO[] = [plan(4, false, { 10: 9 }), plan(4, true, { 10: 2, 11: 3, 12: 1 }), plan(5, true, { 10: 9 })];

            expect(nightwatchRepairCount(plans, 4, referential)).toBe(4);
            expect(nightwatchRepairCount(plans, 3, referential)).toBe(0);
        });
    });
});
