import { basePlanOf, BuildingPlanDTO, emptyPlanContent, isBuildingStep, isPoolTask, PlanItemDTO, PlanStepDTO, stepMode } from './plan.types';

describe('plan.types', (): void => {
    it('un élément task n\'est ni une étape de chantier ni une consigne texte', (): void => {
        const task: PlanItemDTO = { kind: 'task', task: { id: 'g1', kind: 'free', label: 'x', pa: 0 } };
        expect(isBuildingStep(task)).toBe(false);
        expect(isPoolTask(task)).toBe(true);
        expect(isPoolTask({ kind: 'instruction', text: 'a' })).toBe(false);
    });

    it('isBuildingStep distingue les étapes de chantier des consignes', (): void => {
        const build: PlanItemDTO = { buildingId: 1, kind: 'build', targetRemaining: 0 };
        const repair: PlanItemDTO = { buildingId: 1, kind: 'repair', targetRemaining: 0 };
        const instruction: PlanItemDTO = { kind: 'instruction', text: 'Attendre l\'expé' };
        expect(isBuildingStep(build)).toBe(true);
        expect(isBuildingStep(repair)).toBe(true);
        expect(isBuildingStep(instruction)).toBe(false);
    });

    it('stepMode renvoie le mode enregistré', (): void => {
        const step: PlanStepDTO = { buildingId: 1, kind: 'repair', mode: 'survive', targetRemaining: 0 };
        expect(stepMode(step)).toBe('survive');
    });

    it('stepMode déduit le mode d\'une étape antérieure aux modes', (): void => {
        expect(stepMode({ buildingId: 1, kind: 'build', targetRemaining: 0 })).toBe('finish');
        expect(stepMode({ buildingId: 1, kind: 'build', targetRemaining: 12 })).toBe('leave');
        expect(stepMode({ buildingId: 1, kind: 'build', mode: null, targetRemaining: 12 })).toBe('leave');
    });

    it('un contenu vide n\'a ni consignes du jour ni niveau de plan', (): void => {
        expect(emptyPlanContent().instructions).toBeNull();
        expect(emptyPlanContent().planTiers).toEqual({});
    });

    describe('basePlanOf', (): void => {
        /**
         * Proposition de test.
         * @param {number} id Identifiant.
         * @param {number} day Jour.
         * @param {boolean} effective Retenue.
         * @returns {BuildingPlanDTO} Proposition.
         */
        function plan(id: number, day: number, effective: boolean): BuildingPlanDTO {
            return { id, day, name: `P${id}`, isEffective: effective, version: 1, authorId: 1, authorName: null, content: emptyPlanContent(), lastUpdateInfo: null };
        }

        const plans: BuildingPlanDTO[] = [plan(1, 10, true), plan(2, 10, false), plan(3, 11, false), plan(4, 11, true)];

        it('jour absent (ou aucun plan de base) : proposition retenue', (): void => {
            expect(basePlanOf(plans, 10, undefined)?.id).toBe(1);
            expect(basePlanOf(plans, 10, null)?.id).toBe(1);
            expect(basePlanOf(plans, 10, { '11': 3 })?.id).toBe(1);
        });

        it('null : aucun programme', (): void => {
            expect(basePlanOf(plans, 10, { '10': null })).toBeNull();
        });

        it('identifiant : cette proposition', (): void => {
            expect(basePlanOf(plans, 10, { '10': 2 })?.id).toBe(2);
        });

        it('identifiant introuvable ou d\'un autre jour : proposition retenue', (): void => {
            expect(basePlanOf(plans, 10, { '10': 99 })?.id).toBe(1);
            expect(basePlanOf(plans, 10, { '10': 3 })?.id).toBe(1);
        });

        it('jour sans proposition retenue : rien', (): void => {
            expect(basePlanOf(plans, 12, undefined)).toBeNull();
        });
    });
});
