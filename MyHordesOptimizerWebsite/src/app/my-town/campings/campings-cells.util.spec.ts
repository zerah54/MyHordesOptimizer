import { BURIED_RUIN_ID } from '../../_abstract_model/const';
import { fakeBonus, fakeCell, fakeRuin } from './campings.fake';
import { CampingCell, campingCells, cellLabel, searchCells } from './campings-cells.util';

describe('campings-cells.util', (): void => {
    // Points de base : 5 dans le désert, 1 par km.
    const cells: CampingCell[] = campingCells([
        fakeCell(1, undefined), fakeCell(9, 5), fakeCell(4, BURIED_RUIN_ID), fakeCell(2, 6), fakeCell(3, 6), fakeCell(0, undefined, { is_town: true })
    ], [fakeRuin(5, 'Hôtel', { camping: 20, capacity: 3 }), fakeRuin(6, 'Épicerie', { camping: 7, capacity: -1 })], fakeBonus(), 'fr');

    it('campingCells : bâtiments d’abord, du plus favorable au moins favorable, sans la ville', (): void => {
        expect(cells.map((cell: CampingCell): [string, number] => [cellLabel(cell), cell.points])).toEqual([
            ['Hôtel [9 ; -3]', 29], ['Épicerie [3 ; -3]', 10], ['Épicerie [2 ; -3]', 9], ['Bâtiment enseveli [4 ; -3]', 9], ['Désert [1 ; -3]', 6]
        ]);
    });

    it('campingCells : places connues des seuls bâtiments déterrés et limités', (): void => {
        expect(cells.map((cell: CampingCell): number | null => cell.capacity)).toEqual([3, null, null, null, null]);
    });

    it('searchCells : par nom sans accent, dans la limite', (): void => {
        expect(searchCells(cells, 'hotel', 10).map(cellLabel)).toEqual(['Hôtel [9 ; -3]']);
        expect(searchCells(cells, '', 2).map(cellLabel)).toEqual(['Hôtel [9 ; -3]', 'Épicerie [3 ; -3]']);
        expect(searchCells(cells, 'désert', 10)).toEqual([]);
    });

    it('searchCells : par coordonnées, désert compris', (): void => {
        for (const query of ['1/-3', '1 -3', '[1 ; -3]', '1,-3']) {
            expect(searchCells(cells, query, 10).map(cellLabel)).toEqual(['Désert [1 ; -3]']);
        }
    });
});
