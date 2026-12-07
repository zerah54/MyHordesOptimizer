import { SoulZonesDTO } from '../dto/soul-zones.dto';
import { soulCellProbabilities, SoulZones, toSoulZones } from './soul-zones.class';

function pts(...c: [number, number][]): { x: number; y: number }[] {
    return c.map((p: [number, number]): { x: number; y: number } => ({ x: p[0], y: p[1] }));
}

describe('soulCellProbabilities', () => {
    it('1 zone de 4 cases : 0,25 partout', () => {
        const zones: SoulZones = { zones: [{ x: 0, y: 0, cells: pts([1, 1], [1, 2], [2, 1], [2, 2]) }], found_cells: [] };
        const p: Map<string, number> = soulCellProbabilities(zones);
        expect(p.size).toBe(4);
        p.forEach((v: number): void => expect(v).toBeCloseTo(0.25));
    });

    it('2 zones de 3 cases partageant 1 case', () => {
        const zones: SoulZones = {
            zones: [
                { x: 0, y: 0, cells: pts([1, 1], [1, 2], [5, 5]) },
                { x: 1, y: 1, cells: pts([5, 5], [6, 6], [6, 7]) }
            ],
            found_cells: []
        };
        const p: Map<string, number> = soulCellProbabilities(zones);
        expect(p.get('5,5')).toBeCloseTo(1 - (2 / 3) ** 2);
        expect(p.get('1,1')).toBeCloseTo(1 / 3);
        expect(p.get('6,7')).toBeCloseTo(1 / 3);
    });

    it('case trouvée couverte par 2 zones de 4 cases', () => {
        const zones: SoulZones = {
            zones: [
                { x: 0, y: 0, cells: pts([5, 5], [1, 1], [1, 2], [1, 3]) },
                { x: 1, y: 1, cells: pts([5, 5], [2, 1], [2, 2], [2, 3]) }
            ],
            found_cells: pts([5, 5])
        };
        const p: Map<string, number> = soulCellProbabilities(zones);
        expect(p.get('5,5')).toBe(1);
        expect(p.get('1,1')).toBeCloseTo(1 / 6);
        expect(p.get('2,3')).toBeCloseTo(1 / 6);
    });

    it('zone réduite à 1 case : 1', () => {
        const zones: SoulZones = { zones: [{ x: 0, y: 0, cells: pts([3, 3]) }], found_cells: [] };
        expect(soulCellProbabilities(zones).get('3,3')).toBe(1);
    });

    it('zone couvrant 2 cases trouvées : normalisée, jamais > 1', () => {
        const zones: SoulZones = {
            zones: [{ x: 0, y: 0, cells: pts([1, 1], [2, 2], [3, 3]) }],
            found_cells: pts([1, 1], [2, 2])
        };
        const p: Map<string, number> = soulCellProbabilities(zones);
        expect(p.get('1,1')).toBe(1);
        expect(p.get('2,2')).toBe(1);
        expect(p.get('3,3')).toBeCloseTo(0);
        p.forEach((v: number): void => expect(v).toBeLessThanOrEqual(1));
    });

    it('toSoulZones convertit le DTO', () => {
        const m: SoulZones = toSoulZones({ zones: [{ x: 1, y: 2, cells: pts([3, 4]) }], foundCells: pts([3, 4]) });
        expect(m.found_cells).toEqual(pts([3, 4]));
        expect(m.zones[0].cells).toEqual(pts([3, 4]));
    });

    it('case trouvée hors de toute zone : forcée à 1', () => {
        const zones: SoulZones = { zones: [{ x: 0, y: 0, cells: pts([1, 1], [1, 2]) }], found_cells: pts([9, 9]) };
        expect(soulCellProbabilities(zones).get('9,9')).toBe(1);
    });

    it('toSoulZones tolère zones et cells absents', () => {
        const m: SoulZones = toSoulZones({ foundCells: undefined, zones: [{ x: 1, y: 2 }] } as unknown as SoulZonesDTO);
        expect(m.found_cells).toEqual([]);
        expect(m.zones[0].cells).toEqual([]);
        expect(toSoulZones({} as unknown as SoulZonesDTO).zones).toEqual([]);
    });
});
