import type { MockInstance } from 'vitest';

import { createFilterReader } from './table-filter.util';

describe('createFilterReader', (): void => {
    it('ne désérialise le filtre qu\'à son changement, en minuscules', (): void => {
        const parse_spy: MockInstance<typeof JSON.parse> = vi.spyOn(JSON, 'parse');
        const read: (filter: string) => { label: string } = createFilterReader<{ label: string }>();

        const first: { label: string } = read('{"label":"Pile"}');
        const again: { label: string } = read('{"label":"Pile"}');
        const changed: { label: string } = read('{"label":"Eau"}');

        expect(first).toEqual({ label: 'pile' });
        expect(again).toBe(first);
        expect(changed).toEqual({ label: 'eau' });
        expect(parse_spy).toHaveBeenCalledTimes(2);
        parse_spy.mockRestore();
    });
});
