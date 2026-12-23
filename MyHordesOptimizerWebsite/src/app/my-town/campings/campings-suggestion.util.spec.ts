import { fakeCamper, fakeCamperNight, fakeNight, fakeSpot, fakeSpotNight } from './campings.fake';
import { CampingNightDTO, CampingSpotDTO, CampingSpotNightDTO } from './campings.types';
import {
    availableObjects,
    compareSuggestion,
    hintText,
    MAX_INSTRUCTIONS_LENGTH,
    missingHints,
    spotCampItems,
    SpotSuggestion,
    withHints
} from './campings-suggestion.util';

describe('campings-suggestion.util', (): void => {
    it('withHints : ajoute les consignes déduites, retire celles qui ne valent plus, garde celles écrites à la main', (): void => {
        const first: string | null = withHints('Partir à 14 h', ['DefenseObjectsFirst', 'LastTakesTomb']);
        expect(first).toBe(`Partir à 14 h\n${hintText('DefenseObjectsFirst')}\n${hintText('LastTakesTomb')}`);
        expect(withHints(first, ['LastTakesTombAndObjects'])).toBe(`Partir à 14 h\n${hintText('LastTakesTombAndObjects')}`);
        expect(withHints(first, ['DefenseObjectsLast', 'LastTakesTomb'])).toBe(`Partir à 14 h\n${hintText('DefenseObjectsLast')}\n${hintText('LastTakesTomb')}`);
        expect(withHints(hintText('LastTakesTomb'), [])).toBeNull();
        expect(withHints(null, [])).toBeNull();
    });

    it('withHints : ne dépasse pas la limite de l’API', (): void => {
        const long: string = 'x'.repeat(MAX_INSTRUCTIONS_LENGTH);
        expect(withHints(long, ['DefenseObjectsFirst'])).toBe(long);
    });

    it('missingHints : celles qui ne sont pas déjà dans les consignes', (): void => {
        expect(missingHints(`Partir à 14 h\n ${hintText('DefenseObjectsFirst')} `, ['DefenseObjectsFirst', 'LastTakesObjects'])).toEqual(['LastTakesObjects']);
        expect(missingHints(null, ['LastTakesObjects'])).toEqual(['LastTakesObjects']);
    });

    it('availableObjects : ceux de la ville, au moins ceux déjà prévus', (): void => {
        expect(availableObjects({ planned: 5, bags: 1, chests: 2, bank: 10, map: 4 })).toBe(17);
        expect(availableObjects({ planned: 5, bags: 0, chests: 0, bank: 1, map: 1 })).toBe(5);
    });

    it('spotCampItems : ceux des vivants', (): void => {
        const night: CampingSpotNightDTO = fakeSpotNight(fakeSpot(1), {
            campers: [fakeCamperNight(10, { objects: 2 }), fakeCamperNight(11, { objects: 1 }), fakeCamperNight(12, { objects: 4, isDead: true })]
        });
        expect(spotCampItems(night)).toBe(3);
        expect(spotCampItems(null)).toBe(0);
    });

    it('compareSuggestion : lieux changés ou non, consignes à jour, lieu disparu ignoré', (): void => {
        const spots: CampingSpotDTO[] = [fakeSpot(1, [], { improvements: 2, campers: [fakeCamper(10, { tomb: true })] }), fakeSpot(2, [11], { instructions: 'Partir à 14 h' })];
        const night: CampingNightDTO = fakeNight(5, [fakeSpotNight(spots[0]), fakeSpotNight(spots[1], { hints: ['DefenseObjectsFirst'] }), fakeSpotNight(fakeSpot(3))]);
        const compared: SpotSuggestion[] = compareSuggestion({
            version: 1, night, spots: [
                { spotId: 1, improvements: 2, defenseObjects: 0, campers: [{ userId: 10, tomb: true, objects: null }] },
                { spotId: 2, improvements: 0, defenseObjects: 0, campers: [{ userId: 11, tomb: false, objects: 1 }] },
                { spotId: 3, improvements: 1, defenseObjects: 0, campers: [] }
            ]
        }, spots, null);
        expect(compared.map((spot: SpotSuggestion): [number, boolean] => [spot.spot.id, spot.is_changed])).toEqual([[1, false], [2, true]]);
        expect(compared[1].equipment.instructions).toBe(`Partir à 14 h\n${hintText('DefenseObjectsFirst')}`);
        expect(compared[1].before).toBeNull();
    });
});
