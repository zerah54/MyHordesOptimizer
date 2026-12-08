import { Cell } from '../../../../../_abstract_model/types/cell.class';
import { MapOptions } from '../../../map.component';
import { ScrutBorderLeft, ScrutBorderRight } from './scrut-borders.pipe';

function cell(x: number, zone: string): Cell {
    return Object.assign(new Cell(), { x, y: 0, zone_regen: { key: zone } });
}

describe('scrut-borders', (): void => {
    const map: Cell[][] = [[cell(0, 'Norden'), cell(1, 'Osten'), cell(2, 'Osten')]];

    it('trace le filet entre deux zones quand les zones sont affichées', (): void => {
        const options: MapOptions = <MapOptions>{ show_scrut_zones: true };

        expect(new ScrutBorderLeft().transform(map[0][1], options, map)).toBe(true);
        expect(new ScrutBorderRight().transform(map[0][1], options, map)).toBe(false);
    });

    it('ne trace rien quand les zones sont masquées', (): void => {
        expect(new ScrutBorderLeft().transform(map[0][1], <MapOptions>{ show_scrut_zones: false }, map)).toBe(false);
    });
});
