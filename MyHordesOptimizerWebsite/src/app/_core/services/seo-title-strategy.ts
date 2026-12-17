import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { environment } from '../../../environments/environment';

/** Clé de la description de la page dans les données de route (`Route.data`). */
export const ROUTE_DESCRIPTION_KEY: string = 'description';

/** Clé des métadonnées propres à une page (fiche d'objet…), résolues avec la route ; elles priment sur le reste. */
export const ROUTE_SEO_KEY: string = 'seo';

/** Image d'aperçu du site, même valeur que `index.html`. */
export const DEFAULT_IMAGE: string = new URL('img/logo/logo_mho_256x256.png', environment.website_url).href;

/** Métadonnées propres à une page. */
export interface PageSeo {
    readonly title: string;
    readonly description: string;
    /** URL absolue. */
    readonly image: string;
}

/**
 * Description du site, utilisée par les pages qui n'en ont pas ; même texte que `index.html`.
 * @returns {string} Description traduite.
 */
export function defaultDescription(): string {
    return $localize`Outils pour MyHordes : carte, chantiers, expéditions, veilles, liste de courses, wiki des objets et des recettes, simulateurs et script d'aide au jeu.`;
}

/** Pose à chaque navigation le titre, la description, les balises Open Graph et l'URL canonique de la page. */
@Injectable({ providedIn: 'root' })
export class SeoTitleStrategy extends TitleStrategy {
    private readonly title: Title = inject(Title);
    private readonly meta: Meta = inject(Meta);
    private readonly document: Document = inject(DOCUMENT);

    /**
     * Met à jour l'en-tête du document pour la page affichée.
     * @param {RouterStateSnapshot} snapshot État du routeur après navigation.
     */
    public override updateTitle(snapshot: RouterStateSnapshot): void {
        let route: ActivatedRouteSnapshot = snapshot.root;
        while (route.firstChild !== null) {
            route = route.firstChild;
        }
        const seo: PageSeo | null | undefined = route.data[ROUTE_SEO_KEY] as PageSeo | null | undefined;

        // Sans titre de route, le titre éventuellement posé par la page elle-même est conservé.
        const title: string | undefined = seo?.title ?? this.buildTitle(snapshot);
        if (title !== undefined) {
            this.title.setTitle(title);
        }
        this.meta.updateTag({ property: 'og:title', content: title ?? 'MyHordes Optimizer' });
        this.meta.updateTag({ property: 'og:image', content: seo?.image ?? DEFAULT_IMAGE });

        const description: string = seo?.description ?? (route.data[ROUTE_DESCRIPTION_KEY] as string | undefined) ?? defaultDescription();
        this.meta.updateTag({ name: 'description', content: description });
        this.meta.updateTag({ property: 'og:description', content: description });

        const url: string = new URL(snapshot.url.split(/[?#]/)[0].replace(/^\//, ''), environment.website_url).href;
        this.meta.updateTag({ property: 'og:url', content: url });
        this.canonicalLink().href = url;
    }

    /**
     * Balise `link rel=canonical` du document, créée au premier appel.
     * @returns {HTMLLinkElement} Balise unique.
     */
    private canonicalLink(): HTMLLinkElement {
        let link: HTMLLinkElement | null = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
        if (link === null) {
            link = this.document.createElement('link');
            link.rel = 'canonical';
            this.document.head.appendChild(link);
        }
        return link;
    }
}
