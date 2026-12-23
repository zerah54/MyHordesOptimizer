import { Route } from '@angular/router';

import { MY_TOWN_ROUTES } from './my-town.routes';

describe('MY_TOWN_ROUTES', (): void => {
    it('redirects the former scrutateur page to the gazette, for old bookmarks', (): void => {
        const stats: Route | undefined = MY_TOWN_ROUTES.find((route: Route): boolean => route.path === 'stats' && route.children !== undefined);
        const former: Route | undefined = stats?.children?.find((route: Route): boolean => route.path === 'scrutateur');

        expect(former?.redirectTo).toBe('gazette');
        expect(stats?.children?.some((route: Route): boolean => route.path === 'gazette')).toBe(true);
    });

    it('ouvre les campings en production, « Mon programme » reste réservé au développement', (): void => {
        const find = (path: string): Route | undefined => MY_TOWN_ROUTES.find((route: Route): boolean => route.path === path);

        expect(find('campings')).toBeDefined();
        expect(find('campings')?.canActivate).toBeUndefined();
        expect(find('program')?.canActivate).toHaveLength(1);
    });
});
