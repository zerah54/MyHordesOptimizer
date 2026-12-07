import { TownDTO } from '../dto/town.dto';
import { Town } from './town.class';

describe('Town soulZones', () => {
    const base: TownDTO = {
        townId: 1, townX: 5, townY: 5, mapHeight: 10, mapWidth: 10, isChaos: false, isDevasted: false,
        isDoorOpen: true, waterWell: 0, day: 3, cells: [], soulZones: null
    };

    it('soulZones null : aller-retour conservé', () => {
        const town: Town = new Town(base);
        expect(town.soul_zones).toBeNull();
        expect(town.modelToDto().soulZones).toBeNull();
    });

    it('soulZones renseigné : aller-retour conservé', () => {
        const soul: TownDTO['soulZones'] = { zones: [{ x: 1, y: 2, cells: [{ x: 3, y: 4 }] }], foundCells: [{ x: 3, y: 4 }] };
        expect(new Town({ ...base, soulZones: soul }).modelToDto().soulZones).toEqual(soul);
    });
});
