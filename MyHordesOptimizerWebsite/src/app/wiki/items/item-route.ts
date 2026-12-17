import { inject, LOCALE_ID } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, RedirectCommand, ResolveFn, Router } from '@angular/router';
import { catchError, map, Observable, of } from 'rxjs';

import { environment } from '../../../environments/environment';
import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { ApiService } from '../../_abstract_model/services/api.service';
import { Item } from '../../_abstract_model/types/item.class';
import { PageSeo } from '../../_core/services/seo-title-strategy';
import { DEEP_LINK_PARAMS, parseDeepLinkId } from '../../_core/utilities/deep-link.util';
import { localizedLabel } from '../../_core/utilities/string.utils';

/** Paramètre de route portant le slug de l'objet (`wiki/items/:item`). */
export const ITEM_ROUTE_PARAM: string = 'item';

/** Chemin du catalogue des objets. */
export const CATALOGUE_PATH: string = '/wiki/items';

/** Longueur maximale d'une description affichée par les moteurs de recherche. */
const MAX_DESCRIPTION_LENGTH: number = 160;

/**
 * Slug d'un objet dans l'URL : `water_#00` → `water`, `kalach_#01` → `kalach-01` (le `#` ouvrirait un fragment).
 * @param {string | null | undefined} uid Identifiant stable de l'objet.
 * @returns {string} Slug, vide sans uid.
 */
export function itemSlug(uid: string | null | undefined): string {
    return (uid ?? '').replace(/_#00$/, '').replace(/_#(\d+)$/, '-$1');
}

/**
 * Commande de navigation vers la fiche d'un objet.
 * @param {Item} item Objet.
 * @returns {string[]} Commandes pour `Router.navigate`.
 */
export function itemPageCommands(item: Item): string[] {
    return [CATALOGUE_PATH, itemSlug(item.uid)];
}

/** Redirige les anciens liens `wiki/items?item=<id>` vers la fiche ; un id inconnu reste sur le catalogue. */
export const legacyItemLinkGuard: CanActivateFn = (route: ActivatedRouteSnapshot): Observable<boolean | RedirectCommand> | boolean => {
    const id: number | null = parseDeepLinkId(route.queryParamMap.get(DEEP_LINK_PARAMS.item));
    if (id === null) {
        return true;
    }
    const router: Router = inject(Router);
    return inject(ApiService).getItems().pipe(
        map((items: Item[]): boolean | RedirectCommand => {
            const item: Item | undefined = items.find((candidate: Item): boolean => candidate.id === id);
            return item ? new RedirectCommand(router.createUrlTree(itemPageCommands(item)), { replaceUrl: true }) : true;
        }),
        catchError((): Observable<boolean> => of(true))
    );
};

/** Métadonnées de la fiche ; slug inconnu → retour au catalogue ; objets indisponibles → métadonnées par défaut. */
export const itemSeoResolver: ResolveFn<PageSeo | null> = (route: ActivatedRouteSnapshot): Observable<PageSeo | null | RedirectCommand> => {
    const slug: string | null = route.paramMap.get(ITEM_ROUTE_PARAM);
    const router: Router = inject(Router);
    const locale: string = inject(LOCALE_ID);
    return inject(ApiService).getItems().pipe(
        map((items: Item[]): PageSeo | RedirectCommand => {
            const item: Item | undefined = items.find((candidate: Item): boolean => itemSlug(candidate.uid) === slug);
            return item ? itemSeo(item, locale, route.parent?.title) : new RedirectCommand(router.createUrlTree([CATALOGUE_PATH]), { replaceUrl: true });
        }),
        catchError((): Observable<null> => of(null))
    );
};

/**
 * Métadonnées d'une fiche d'objet.
 * @param {Item} item Objet.
 * @param {string} locale Langue des libellés.
 * @param {string | undefined} catalogue_title Titre du catalogue, préfixe du titre de la fiche.
 * @returns {PageSeo} Métadonnées.
 */
function itemSeo(item: Item, locale: string, catalogue_title: string | undefined): PageSeo {
    const label: string = localizedLabel(item.label, locale);
    const text: string = localizedLabel(item.description, locale).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return {
        title: catalogue_title ? `${catalogue_title} - ${label}` : label,
        description: text === '' ? label : truncate(text),
        image: new URL(HORDES_IMG_REPO + item.img, environment.website_url).href
    };
}

/**
 * Coupe un texte trop long pour une description, au dernier mot entier.
 * @param {string} text Texte.
 * @returns {string} Texte d'au plus 160 caractères.
 */
function truncate(text: string): string {
    if (text.length <= MAX_DESCRIPTION_LENGTH) {
        return text;
    }
    const cut: string = text.slice(0, MAX_DESCRIPTION_LENGTH - 1);
    const last_space: number = cut.lastIndexOf(' ');
    return (last_space > 0 ? cut.slice(0, last_space) : cut) + '…';
}
