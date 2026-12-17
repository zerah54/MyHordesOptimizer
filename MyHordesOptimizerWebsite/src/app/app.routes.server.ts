import { inject } from '@angular/core';
import { RenderMode, ServerRoute } from '@angular/ssr';
import { firstValueFrom } from 'rxjs';

import { ApiService } from './_abstract_model/services/api.service';
import { Item } from './_abstract_model/types/item.class';
import { PUBLIC_PATHS } from './_core/utilities/public-paths';
import { ITEM_ROUTE_PARAM, itemSlug } from './wiki/items/item-route';

/**
 * Slugs des fiches objets à prérendre ; API injoignable ou liste vide → échec du build, plutôt qu'un déploiement sans fiches.
 * @returns {Promise<Record<string, string>[]>} Paramètres de route, un par objet.
 */
export async function itemPages(): Promise<Record<string, string>[]> {
    const items: Item[] = await firstValueFrom(inject(ApiService).getItems());
    const pages: Record<string, string>[] = items
        .map((item: Item): string => itemSlug(item.uid))
        .filter((slug: string): boolean => slug !== '')
        .map((slug: string): Record<string, string> => ({ [ITEM_ROUTE_PARAM]: slug }));
    if (pages.length === 0) {
        throw new Error('Aucun objet reçu de l\'API : fiches objets impossibles à prérendre.');
    }
    return pages;
}

/** Pages prérendues au build (pages publiques et fiches objets) ; tout le reste est rendu par le client. */
export const serverRoutes: ServerRoute[] = [
    ...PUBLIC_PATHS.map((path: string): ServerRoute => ({ path, renderMode: RenderMode.Prerender })),
    { path: `wiki/items/:${ITEM_ROUTE_PARAM}`, renderMode: RenderMode.Prerender, getPrerenderParams: itemPages },
    { path: '**', renderMode: RenderMode.Client }
];
