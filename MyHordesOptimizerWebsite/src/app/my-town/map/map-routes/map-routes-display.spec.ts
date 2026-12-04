import {
    DEFAULT_ROUTES_DISPLAY,
    expandGroup,
    hideAll,
    isMapRouteKey,
    MapRouteKey,
    MapRoutesDisplay,
    pruneRoutesDisplay,
    sanitizeRoutesDisplay,
    setPersonalColor,
    showRoute,
    toggleExpanded,
    toggleShown
} from './map-routes-display';

describe('map-routes-display', (): void => {
    it('isMapRouteKey accepts mho-/game- keys only', (): void => {
        expect(isMapRouteKey('mho-12')).toBe(true);
        expect(isMapRouteKey('game-3')).toBe(true);
        expect(isMapRouteKey('mho-')).toBe(false);
        expect(isMapRouteKey('route-1')).toBe(false);
        expect(isMapRouteKey(12)).toBe(false);
    });

    describe('sanitizeRoutesDisplay', (): void => {
        it('falls back to the defaults for a missing or corrupted entry', (): void => {
            expect(sanitizeRoutesDisplay(undefined)).toEqual(DEFAULT_ROUTES_DISPLAY);
            expect(sanitizeRoutesDisplay('oops')).toEqual(DEFAULT_ROUTES_DISPLAY);
        });

        it('drops malformed keys, unknown colours and duplicates', (): void => {
            const display: MapRoutesDisplay = sanitizeRoutesDisplay({
                shown: ['mho-1', 'mho-1', 'nope', 4],
                colors: { 'mho-1': 'teal', 'mho-2': '#ff0000', bad: 'blue' },
                expanded: ['mine', 'free', 'free', 'bogus', 3]
            });

            expect(display).toEqual({ shown: ['mho-1'], colors: { 'mho-1': 'teal' }, expanded: ['mine', 'free'] });
        });

        it('ignores the old keys but keeps valid colours', (): void => {
            expect(sanitizeRoutesDisplay({ hidden: ['mho-1'], show_previous_days: true }))
                .toEqual({ shown: [], colors: {}, expanded: ['today', 'free'] });
            expect(sanitizeRoutesDisplay({ hidden: ['mho-1'], colors: { 'mho-1': 'teal' } }).colors).toEqual({ 'mho-1': 'teal' });
        });
    });

    describe('pruneRoutesDisplay', (): void => {
        const display: MapRoutesDisplay = { shown: ['mho-1', 'game-2'], colors: { 'mho-1': 'pink', 'mho-3': 'cyan' }, expanded: ['free'] };

        it('removes the settings of routes that no longer exist', (): void => {
            const existing: Set<MapRouteKey> = new Set<MapRouteKey>(['mho-1']);

            expect(pruneRoutesDisplay(display, existing)).toEqual({ shown: ['mho-1'], colors: { 'mho-1': 'pink' }, expanded: ['free'] });
        });

        it('returns null when nothing changes', (): void => {
            const existing: Set<MapRouteKey> = new Set<MapRouteKey>(['mho-1', 'game-2', 'mho-3']);

            expect(pruneRoutesDisplay(display, existing)).toBeNull();
        });
    });

    it('toggleShown adds then removes a key', (): void => {
        const shown: MapRoutesDisplay = toggleShown(DEFAULT_ROUTES_DISPLAY, 'mho-4');

        expect(shown.shown).toEqual(['mho-4']);
        expect(toggleShown(shown, 'mho-4').shown).toEqual([]);
    });

    it('showRoute is idempotent', (): void => {
        const shown: MapRoutesDisplay = showRoute(DEFAULT_ROUTES_DISPLAY, 'mho-4');

        expect(showRoute(shown, 'mho-4').shown).toEqual(['mho-4']);
    });

    it('expandGroup is idempotent and never touches mine', (): void => {
        const expanded: MapRoutesDisplay = expandGroup(DEFAULT_ROUTES_DISPLAY, 'not_ready');

        expect(expanded.expanded).toEqual(['today', 'free', 'not_ready']);
        expect(expandGroup(expanded, 'not_ready')).toBe(expanded);
        expect(expandGroup(DEFAULT_ROUTES_DISPLAY, 'mine')).toBe(DEFAULT_ROUTES_DISPLAY);
    });

    it('hideAll empties shown', (): void => {
        expect(hideAll({ ...DEFAULT_ROUTES_DISPLAY, shown: ['mho-1', 'game-2'] }).shown).toEqual([]);
    });

    it('toggleExpanded adds then removes a group, never mine', (): void => {
        const expanded: MapRoutesDisplay = toggleExpanded(DEFAULT_ROUTES_DISPLAY, 'previous');

        expect(expanded.expanded).toEqual(['today', 'free', 'previous']);
        expect(toggleExpanded(expanded, 'previous').expanded).toEqual(['today', 'free']);
        expect(toggleExpanded(DEFAULT_ROUTES_DISPLAY, 'mine')).toEqual(DEFAULT_ROUTES_DISPLAY);
    });

    it('setPersonalColor sets then resets a personal colour', (): void => {
        const coloured: MapRoutesDisplay = setPersonalColor(DEFAULT_ROUTES_DISPLAY, 'mho-4', 'plum');

        expect(coloured.colors).toEqual({ 'mho-4': 'plum' });
        expect(setPersonalColor(coloured, 'mho-4', null).colors).toEqual({});
        expect(DEFAULT_ROUTES_DISPLAY.colors).toEqual({});
    });
});
