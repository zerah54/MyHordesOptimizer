import { Cell } from '../../_abstract_model/types/cell.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { Item } from '../../_abstract_model/types/item.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { GlobalSearchEntry, GlobalSearchIndex } from '../../structure/header/global-search/global-search.util';
import { citizenCellIds, mapSearchIndex, ruinCellIds, sanitizeSpottedIds } from './map-search';

function cell(cell_id: number, overrides: Partial<Cell> = {}): Cell {
    return Object.assign(new Cell(), { cell_id, is_town: false, ruin_id: 0, citizens: [], items: [] }, overrides);
}

function citizen(id: number, name: string, is_dead: boolean = false): Citizen {
    return Object.assign(new Citizen(), { id, name, is_dead });
}

describe('map-search', (): void => {
    it('indexe objets, bâtiments et citoyens vivants, sans chantiers ni pages', (): void => {
        const index: GlobalSearchIndex = mapSearchIndex(
            [Object.assign(new Item(), { id: 1, label: { fr: 'Pile' }, img: 'item/pile.gif' })],
            [Object.assign(new Ruin(), { id: 2, label: { fr: 'Abri antiatomique' } })],
            [citizen(3, 'Alice'), citizen(4, 'Bob', true)],
            'fr'
        );

        expect([...index.keys()]).toEqual(['items', 'ruins', 'citizens']);
        expect(index.get('items')!.map((entry: GlobalSearchEntry): string => entry.key)).toEqual(['1']);
        expect(index.get('ruins')!.map((entry: GlobalSearchEntry): string => entry.key)).toEqual(['2']);
        expect(index.get('citizens')!.map((entry: GlobalSearchEntry): string => entry.key)).toEqual(['3']);
    });

    it('trouve les cases des bâtiments demandés', (): void => {
        const cells: Cell[] = [cell(1, { ruin_id: 7 }), cell(2, { ruin_id: 8 }), cell(3)];

        expect([...ruinCellIds(cells, new Set<number>([7, 8]))]).toEqual([1, 2]);
        expect(ruinCellIds(cells, new Set<number>()).size).toBe(0);
    });

    it('trouve la case d\'un citoyen dehors, et la ville pour un citoyen vivant qu\'aucune case ne porte', (): void => {
        const citizens: Citizen[] = [citizen(10, 'Alice'), citizen(11, 'Bob'), citizen(12, 'Carl', true)];
        const cells: Cell[] = [cell(1, { is_town: true }), cell(2, { citizens: [citizens[0]] })];

        expect([...citizenCellIds(cells, new Set<number>([10]), citizens)]).toEqual([2]);
        expect([...citizenCellIds(cells, new Set<number>([11]), citizens)]).toEqual([1]);
        expect(citizenCellIds(cells, new Set<number>([12]), citizens).size).toBe(0);
    });

    it('garde des ids stockés les seuls entiers, sans doublon', (): void => {
        expect(sanitizeSpottedIds([1, 1, '2', null, 3.5, 4])).toEqual([1, 4]);
        expect(sanitizeSpottedIds('x')).toEqual([]);
    });
});
