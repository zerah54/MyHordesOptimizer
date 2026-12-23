import { GhoulDayMealsDTO, GhoulDTO, GhoulMealKey, GhoulSettingsDTO, GhoulTownStateDTO } from '../../../_abstract_model/dto/ghoul.dto';
import { effectiveChaosDay, GhoulDay, GhoulTimeline, ghoulTimeline, GhoulTownContext, isTownStateKnown, toggleMeal } from './ghoul-voracity.util';

function ghoul(startDay: number, days: Record<number, GhoulMealKey[]> = {}, changes: Partial<GhoulDTO> = {}): GhoulDTO {
    return {
        userId: 1,
        startDay,
        endDay: null,
        days: Object.entries(days).map(([day, meals]: [string, GhoulMealKey[]]): GhoulDayMealsDTO => ({ day: Number(day), meals })),
        ...changes
    };
}

function town(today: number, settings: Partial<GhoulSettingsDTO> = {}, state: Partial<GhoulTownStateDTO> = {}): GhoulTownContext {
    return {
        today,
        settings: { chaosDay: null, ...settings },
        state: { lastNormalDay: null, chaosDay: null, ...state }
    };
}

function voracities(timeline: GhoulTimeline): number[][] {
    return Array.from(timeline.days.values()).map((day: GhoulDay): number[] => [day.day, day.before, day.after]);
}

describe('ghoulTimeline', (): void => {
    it('fait mourir à la fin du troisième jour une goule qui ne mange pas', (): void => {
        const timeline: GhoulTimeline = ghoulTimeline(ghoul(5), town(5));

        expect(voracities(timeline)).toEqual([[5, 0, 0], [6, 25, 25], [7, 50, 50]]);
        expect(timeline.death_day).toBe(7);
    });

    it('reproduit la ligne AJO du classeur (goule J34, départ en CM J38, suivi jusqu\'au J45)', (): void => {
        const timeline: GhoulTimeline = ghoulTimeline(ghoul(34, {
            35: ['hmeat'], 36: ['devour'], 37: ['hmeat'], 38: ['hmeat'], 39: ['hmeat'], 40: ['hmeat'], 41: ['hmeat'], 42: ['cadaver'], 44: ['hmeat']
        }, { endDay: 45 }), town(34, { chaosDay: 39 }));

        expect(voracities(timeline)).toEqual([
            [34, 0, 0], [35, 25, 10], [36, 35, 0], [37, 25, 10], [38, 35, 20], [39, 45, 30],
            [40, 45, 30], [41, 45, 30], [42, 45, 15], [43, 30, 30], [44, 45, 30], [45, 45, 45]
        ]);
    });

    it('laisse survivre une goule à 40 pile', (): void => {
        // En chaos au lendemain de la goulification : 0, 25, 40, 55.
        const timeline: GhoulTimeline = ghoulTimeline(ghoul(5), town(5, { chaosDay: 6 }));

        expect(timeline.days.get(7)).toMatchObject({ after: 40, starving: false });
        expect(timeline.death_day).toBe(8);
    });

    it('protège une nuit avec Vaincre la mort, la voracité montant quand même', (): void => {
        const timeline: GhoulTimeline = ghoulTimeline(ghoul(5, { 7: ['protection'] }), town(5));

        expect(timeline.days.get(8)?.before).toBe(75);
        expect(timeline.death_day).toBe(8);
    });

    it('signale un repas manquant dans le passé sans arrêter le calcul', (): void => {
        const timeline: GhoulTimeline = ghoulTimeline(ghoul(5, { 9: ['devour', 'cadaver'] }), town(10));

        expect(timeline.missing_day).toBe(7);
        expect(timeline.days.get(10)?.before).toBe(30);
        expect(timeline.death_day).toBe(11);
    });

    it('s\'arrête au dernier jour suivi', (): void => {
        const timeline: GhoulTimeline = ghoulTimeline(ghoul(5, {}, { endDay: 7 }), town(10));

        expect(Array.from(timeline.days.keys())).toEqual([5, 6, 7]);
        expect(timeline.missing_day).toBeNull();
        expect(timeline.death_day).toBeNull();
    });
});

describe('effectiveChaosDay', (): void => {
    it('retient la prévision tant que ce jour n\'est pas connu', (): void => {
        expect(effectiveChaosDay(town(32, { chaosDay: 35 }, { lastNormalDay: 32 }))).toBe(35);
    });

    it('oublie la prévision quand la ville était encore normale ce jour-là', (): void => {
        expect(effectiveChaosDay(town(35, { chaosDay: 35 }, { lastNormalDay: 35 }))).toBeNull();
    });

    it('remplace la prévision par le vrai jour, arrivé plus tôt ou plus tard', (): void => {
        expect(effectiveChaosDay(town(34, { chaosDay: 35 }, { lastNormalDay: 33, chaosDay: 34 }))).toBe(34);
        expect(effectiveChaosDay(town(37, { chaosDay: 35 }, { lastNormalDay: 36, chaosDay: 37 }))).toBe(37);
    });

    it('précise le jour quand aucune mise à jour n\'a eu lieu avant la bascule', (): void => {
        const state: Partial<GhoulTownStateDTO> = { lastNormalDay: 30, chaosDay: 34 };

        expect(effectiveChaosDay(town(34, {}, state))).toBe(34);
        expect(effectiveChaosDay(town(34, { chaosDay: 32 }, state))).toBe(32);
    });
});

describe('isTownStateKnown', (): void => {
    it('ne laisse inconnus que les jours entre un relevé normal et un relevé en chaos', (): void => {
        const state: GhoulTownStateDTO = { lastNormalDay: 30, chaosDay: 34 };

        expect([29, 30, 31, 33, 34, 35].map((day: number): boolean => isTownStateKnown(day, state))).toEqual([true, true, false, false, true, true]);
    });
});

describe('toggleMeal', (): void => {
    it('remplace le repas du jour et garde le reste', (): void => {
        expect(toggleMeal(['hmeat', 'devour'], 'cadaver')).toEqual(['cadaver', 'devour']);
    });

    it('cumule dévorer, cadavre en ville et protection avec un repas', (): void => {
        expect(toggleMeal(['hmeat', 'devour'], 'corpse')).toEqual(['hmeat', 'devour', 'corpse']);
    });

    it('retire un repas déjà saisi', (): void => {
        expect(toggleMeal(['hmeat', 'devour'], 'hmeat')).toEqual(['devour']);
    });
});
