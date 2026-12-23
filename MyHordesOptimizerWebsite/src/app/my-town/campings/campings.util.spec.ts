import { CampingOddsDTO } from '../../_abstract_model/dto/camping-odds.dto';
import { fakeCamper, fakeContent, fakeSpot, fakeSpotNight } from './campings.fake';
import { CampingPlanContentDTO, CampingSpotCamperDTO, CampingSpotDTO, MAX_SPOT_CAMPERS } from './campings.types';
import {
    canHost,
    chanceTier,
    chanceView,
    freePlaces,
    missingPoints,
    spareMargin,
    toImprovements,
    toPoints,
    withCamperIn,
    withCamperSettings,
    withEquipment,
    withOrder,
    withoutCamper,
    withoutSpot,
    withSpot
} from './campings.util';

function odds(probability: number, bounded: number, max?: number): CampingOddsDTO {
    return { probability, boundedProbability: bounded, maxProbability: max, label: {} };
}

/** Campeurs de chaque lieu. */
function placement(content: CampingPlanContentDTO): number[][] {
    return content.spots.map((spot: CampingSpotDTO): number[] => spot.campers.map((camper: CampingSpotCamperDTO): number => camper.userId));
}

describe('campings.util', (): void => {
    const content: CampingPlanContentDTO = fakeContent([fakeSpot(1, [10, 11, 12]), fakeSpot(2, [20])]);

    it('chanceTier : 80 et 50 % sont les seuils', (): void => {
        expect([80, 79, 50, 49].map((value: number): string => chanceTier(odds(value, value)))).toEqual(['good', 'medium', 'medium', 'bad']);
    });

    it('chanceView : marge au plafond, points manquants en dessous', (): void => {
        expect(chanceView({ ...odds(95, 90, 90), label: { fr: 'Optimal' } }, 'fr')).toEqual({ value: 90, tier: 'good', missing: 0, tooltip: 'Optimal\nMarge : 5 %' });
        expect(chanceView({ ...odds(72, 72, 90), label: { fr: 'Correct' } }, 'fr'))
            .toEqual({ value: 72, tier: 'medium', missing: 18, tooltip: 'Correct\nIl manque 18 % pour atteindre son plafond de 90 %' });
    });

    it('missingPoints : écart entre la chance brute et le plafond, nul au plafond', (): void => {
        expect(missingPoints(odds(72, 72, 90))).toBe(18);
        expect(missingPoints(odds(-5, 0, 90))).toBe(95);
        expect(missingPoints(odds(120, 90, 90))).toBe(0);
        expect(missingPoints(odds(97, 97))).toBe(3);
    });

    it('spareMargin : points au-delà du plafond', (): void => {
        expect([odds(95, 90, 90), odds(72, 72, 90), odds(104, 100)].map(spareMargin)).toEqual([5, 0, 4]);
    });

    it('aménagement : 5 points font une amélioration, la virgule est acceptée', (): void => {
        expect(toImprovements(39)).toBe(7.8);
        expect([toPoints('7,8'), toPoints('10.8'), toPoints('0'), toPoints(' '), toPoints('abc'), toPoints('-1')]).toEqual([39, 54, 0, null, null, null]);
    });

    it('freePlaces : inconnu sans bâtiment ou sans limite', (): void => {
        const spot: CampingSpotDTO = fakeSpot(1);
        expect(freePlaces(fakeSpotNight(spot, { capacity: 3 }), 1)).toBe(2);
        expect(freePlaces(fakeSpotNight(spot, { capacity: 3 }), 5)).toBe(0);
        expect(freePlaces(fakeSpotNight(spot, { capacity: 0 }), 1)).toBeNull();
        expect(freePlaces(fakeSpotNight(spot, { capacity: -1 }), 1)).toBeNull();
    });

    it('withCamperIn : le campeur quitte son ancien lieu et garde ses réglages', (): void => {
        const with_tomb: CampingPlanContentDTO = withCamperSettings(content, 11, { tomb: true });
        const moved: CampingPlanContentDTO = withCamperIn(with_tomb, 11, 2, 0);
        expect(placement(moved)).toEqual([[10, 12], [11, 20]]);
        expect(moved.spots[1].campers[0]).toEqual(fakeCamper(11, { tomb: true }));
    });

    it('withCamperIn : le rang est celui de la liste sans le campeur, le dernier par défaut', (): void => {
        expect(placement(withCamperIn(content, 10, 1, 2))[0]).toEqual([11, 12, 10]);
        expect(placement(withCamperIn(content, 12, 1, 0))[0]).toEqual([12, 10, 11]);
        expect(placement(withCamperIn(content, 30, 1, null))[0]).toEqual([10, 11, 12, 30]);
    });

    it('withCamperIn : sans effet sur un lieu disparu ou complet', (): void => {
        const full: CampingPlanContentDTO = fakeContent([fakeSpot(1, Array.from({ length: MAX_SPOT_CAMPERS }, (_: unknown, index: number): number => index + 1))]);
        expect(withCamperIn(content, 10, 9, null)).toBe(content);
        expect(withCamperIn(full, 99, 1, null)).toBe(full);
        expect(canHost(full.spots[0], 1)).toBe(true);
        expect(canHost(full.spots[0], 99)).toBe(false);
    });

    it('withoutCamper et withoutSpot retirent leur cible, sans toucher au contenu reçu', (): void => {
        expect(placement(withoutCamper(content, 20))).toEqual([[10, 11, 12], []]);
        expect(placement(withoutSpot(content, 1))).toEqual([[20]]);
        expect(withoutCamper(content, 99)).toBe(content);
        expect(placement(content)).toEqual([[10, 11, 12], [20]]);
    });

    it('withSpot ne modifie que son lieu', (): void => {
        const changed: CampingPlanContentDTO = withSpot(content, 2, { improvements: 3 });
        expect(changed.spots.map((spot: CampingSpotDTO): number => spot.improvements)).toEqual([0, 3]);
    });

    it('withOrder : ignore un ordre qui ne couvre pas exactement les campeurs', (): void => {
        expect(placement(withOrder(content, 1, [12, 10, 11]))[0]).toEqual([12, 10, 11]);
        expect(placement(withOrder(content, 1, [12, 10]))[0]).toEqual([10, 11, 12]);
        expect(placement(withOrder(content, 1, [12, 10, 10]))[0]).toEqual([10, 11, 12]);
        expect(placement(withOrder(content, 1, [12, 10, 99]))[0]).toEqual([10, 11, 12]);
    });

    it('withEquipment : ne change que l’équipement et les consignes des lieux donnés, campeurs partis ou lieux disparus ignorés', (): void => {
        const equipped: CampingPlanContentDTO = withEquipment(content, [
            { spotId: 2, improvements: 4, defenseObjects: 1, instructions: 'OD d’abord', campers: [{ userId: 20, tomb: true, objects: 2 }, { userId: 99, tomb: true, objects: 1 }] },
            { spotId: 7, improvements: 1, defenseObjects: 0, instructions: null, campers: [] }
        ]);
        expect(equipped.spots[0]).toEqual(content.spots[0]);
        expect(equipped.spots[1]).toEqual(fakeSpot(2, [], { improvements: 4, defenseObjects: 1, instructions: 'OD d’abord', campers: [fakeCamper(20, { tomb: true, objects: 2 })] }));
    });
});
