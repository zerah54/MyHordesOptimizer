import { Route } from '@angular/router';

import { ROUTES } from '../../routes';
import { ROUTE_DESCRIPTION_KEY } from '../services/seo-title-strategy';
import { PUBLIC_PATHS } from './public-paths';

/**
 * Routes qui déclarent une description, sous-routes chargées à la demande comprises.
 * @param {Route[]} routes Routes à parcourir.
 * @param {string} prefix Chemin du parent.
 * @returns {Promise<[string, unknown][]>} Chemin sans `/` initial et valeur de la description.
 */
async function describedRoutes(routes: Route[], prefix: string): Promise<[string, unknown][]> {
    const described: [string, unknown][] = [];
    for (const route of routes) {
        const path: string = [prefix, route.path ?? ''].filter((part: string): boolean => part !== '').join('/');
        if (route.data !== undefined && ROUTE_DESCRIPTION_KEY in route.data) {
            described.push([path, route.data[ROUTE_DESCRIPTION_KEY]]);
        }
        const children: Route[] = route.loadChildren !== undefined
            ? ((await (route.loadChildren as () => Promise<{ default: Route[] }>)()).default)
            : route.children ?? [];
        described.push(...await describedRoutes(children, path));
    }
    return described;
}

describe('PUBLIC_PATHS', (): void => {
    it('lists exactly the routes that carry a description, each one short enough for search results', async (): Promise<void> => {
        const described: [string, unknown][] = await describedRoutes(ROUTES, '');

        expect([...PUBLIC_PATHS].sort()).toEqual(described.map(([path]: [string, unknown]): string => path).sort());
        for (const [path, description] of described) {
            expect(typeof description, path).toBe('string');
            expect((description as string).length, path).toBeLessThanOrEqual(160);
        }
    }, 60_000);
});
