import { MAP_LEGENDS, mapLegend, MapLegendEntry } from './map-legends';

describe('mapLegend', (): void => {
    function labels(entries: readonly MapLegendEntry[] | null): string[] {
        return (entries ?? []).map((entry: MapLegendEntry): string => `${entry.swatch} ${entry.label} ${entry.range}`);
    }

    it('reprend la légende fixe des types autres que la décharge', (): void => {
        expect(mapLegend('danger', 'nb')).toBe(MAP_LEGENDS.danger);
    });

    it('décharge en nombre d\'objets : paliers 0, 1–4, 5–8, 9+ sur les couleurs des cases', (): void => {
        expect(labels(mapLegend('trash', 'nb'))).toEqual([
            'level-3 Objets 0', 'level-2 Objets 1–4', 'level-1 Objets 5–8', 'level-0 Objets 9+'
        ]);
    });

    it('décharge en défense : paliers 0, 1–8, 9–16, 17+', (): void => {
        expect(labels(mapLegend('trash', 'def'))).toEqual([
            'level-3 Défense 0', 'level-2 Défense 1–8', 'level-1 Défense 9–16', 'level-0 Défense 17+'
        ]);
    });
});
