import { MapRouteRequestDTO } from '../dto/map-route.dto';
import { MapRoute, toMapRouteStopMode } from './map-route.class';

describe('toMapRouteStopMode', (): void => {
    it('garde les modes connus du site', (): void => {
        expect(toMapRouteStopMode('best')).toBe('best');
        expect(toMapRouteStopMode('l')).toBe('l');
        expect(toMapRouteStopMode('items')).toBe('items');
    });

    it('ramène un mode inconnu ou absent au meilleur potentiel', (): void => {
        expect(toMapRouteStopMode('zigzag')).toBe('best');
        expect(toMapRouteStopMode('')).toBe('best');
        expect(toMapRouteStopMode(null)).toBe('best');
        expect(toMapRouteStopMode(undefined)).toBe('best');
    });
});

describe('MapRoute.toCopyRequestDto', (): void => {
    it('builds a new, not ready route request from the route', (): void => {
        const route: MapRoute = new MapRoute({
            id: 4, label: 'Vers Nord', color: 'teal', authorId: 1, authorName: 'Zerah', isPrivate: true, isEditableByAll: true, sharedUserIds: [8, 9],
            cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], stops: [{ x: 1, y: 0, mode: 'l' }], length: 1, version: 6, canEdit: true, isReady: true,
            linkedParts: [], lastUpdateInfo: null
        });

        const request: MapRouteRequestDTO = route.toCopyRequestDto('Vers Nord (copie)');

        expect(request).toEqual({
            id: null, version: null, label: 'Vers Nord (copie)', color: 'teal', isPrivate: true, isEditableByAll: true, sharedUserIds: [1, 8, 9],
            cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], stops: [{ x: 1, y: 0, mode: 'l' }], isReady: false
        });
    });

    it('keeps the original author among the shared citizens, once', (): void => {
        const route: MapRoute = new MapRoute({
            id: 4, label: 'Nord', color: 'teal', authorId: 1, authorName: 'Zerah', isPrivate: true, isEditableByAll: false, sharedUserIds: [2, 1],
            cells: [{ x: 0, y: 0 }], stops: [], length: 0, version: 0, canEdit: true, isReady: false, linkedParts: [], lastUpdateInfo: null
        });

        expect(route.toCopyRequestDto('Nord (copie)').sharedUserIds).toEqual([1, 2]);
    });
});
