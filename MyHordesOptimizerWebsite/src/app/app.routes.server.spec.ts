import { TestBed } from '@angular/core/testing';
import { RenderMode, ServerRoute } from '@angular/ssr';
import { Observable, of, throwError } from 'rxjs';

import { ApiService } from './_abstract_model/services/api.service';
import { Item } from './_abstract_model/types/item.class';
import { PUBLIC_PATHS } from './_core/utilities/public-paths';
import { itemPages, serverRoutes } from './app.routes.server';

/**
 * Prépare l'injecteur avec une liste d'objets donnée.
 * @param {Observable<Item[]>} items$ Réponse de `getItems`.
 */
function provideItems(items$: Observable<Item[]>): void {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: { getItems: (): Observable<Item[]> => items$ } }] });
}

describe('serverRoutes', (): void => {
    it('prerenders every public page and the item pages, everything else is rendered by the client', (): void => {
        const prerendered: string[] = serverRoutes
            .filter((route: ServerRoute): boolean => route.renderMode === RenderMode.Prerender)
            .map((route: ServerRoute): string => route.path);

        expect(prerendered).toEqual([...PUBLIC_PATHS, 'wiki/items/:item']);
        expect(serverRoutes.at(-1)).toEqual({ path: '**', renderMode: RenderMode.Client });
    });

    it('lists one page per item with a uid', async (): Promise<void> => {
        provideItems(of([Object.assign(new Item(), { uid: 'water_#00' }), Object.assign(new Item(), { uid: 'kalach_#01' }), Object.assign(new Item(), { uid: '' })]));

        expect(await TestBed.runInInjectionContext(itemPages)).toEqual([{ item: 'water' }, { item: 'kalach-01' }]);
    });

    it('fails the build when the API is down, rather than deploying the site without its item pages', async (): Promise<void> => {
        provideItems(throwError((): Error => new Error('API KO')));

        await expect(TestBed.runInInjectionContext(itemPages)).rejects.toThrow('API KO');
    });

    it('fails the build when the API returns no item', async (): Promise<void> => {
        provideItems(of([]));

        await expect(TestBed.runInInjectionContext(itemPages)).rejects.toThrow();
    });
});
