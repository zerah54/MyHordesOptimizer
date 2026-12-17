import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../environments/environment';
import { DEFAULT_IMAGE, defaultDescription, PageSeo, ROUTE_DESCRIPTION_KEY, ROUTE_SEO_KEY, SeoTitleStrategy } from './seo-title-strategy';

@Component({ selector: 'mho-test-page', template: '' })
class TestPageComponent {
}

/**
 * Contenu d'une balise meta.
 * @param {string} selector Sélecteur d'attribut, ex. `name="description"`.
 * @returns {string | undefined} Contenu, ou `undefined` si la balise est absente.
 */
function metaContent(selector: string): string | undefined {
    return TestBed.inject(Meta).getTag(selector)?.content;
}

/**
 * Balises canonical présentes dans le document.
 * @returns {HTMLLinkElement[]} Balises `link rel=canonical`.
 */
function canonicals(): HTMLLinkElement[] {
    return Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'));
}

describe('SeoTitleStrategy', (): void => {
    let harness: RouterTestingHarness;

    beforeEach(async (): Promise<void> => {
        canonicals().forEach((link: HTMLLinkElement): void => link.remove());
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    {
                        path: 'wiki', children: [
                            { path: 'items', component: TestPageComponent, title: 'Objets', data: { [ROUTE_DESCRIPTION_KEY]: 'Tous les objets' } },
                            { path: 'plain', component: TestPageComponent, title: 'Sans description' },
                            {
                                path: 'water', component: TestPageComponent, title: 'Objets',
                                data: { [ROUTE_DESCRIPTION_KEY]: 'Tous les objets', [ROUTE_SEO_KEY]: <PageSeo>{ title: 'Ration d\'eau', description: 'Boire', image: 'https://exemple.test/water.gif' } }
                            }
                        ]
                    },
                    { path: 'untitled', component: TestPageComponent }
                ]),
                { provide: TitleStrategy, useClass: SeoTitleStrategy }
            ]
        });
        harness = await RouterTestingHarness.create();
    });

    it('sets title, description and Open Graph tags from the deepest route', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items', TestPageComponent);

        expect(TestBed.inject(Title).getTitle()).toBe('Objets');
        expect(metaContent('property="og:title"')).toBe('Objets');
        expect(metaContent('name="description"')).toBe('Tous les objets');
        expect(metaContent('property="og:description"')).toBe('Tous les objets');
    });

    it('falls back to the default description instead of keeping the previous page one', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items', TestPageComponent);
        await harness.navigateByUrl('/wiki/plain', TestPageComponent);

        expect(metaContent('name="description"')).toBe(defaultDescription());
        expect(metaContent('property="og:description"')).toBe(defaultDescription());
    });

    it('keeps a title set by the page itself when the route has none', async (): Promise<void> => {
        TestBed.inject(Title).setTitle('Posé par la page');

        await harness.navigateByUrl('/untitled', TestPageComponent);

        expect(TestBed.inject(Title).getTitle()).toBe('Posé par la page');
    });

    it('resets og:title to the site name when the route has no title', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items', TestPageComponent);
        await harness.navigateByUrl('/untitled', TestPageComponent);

        expect(metaContent('property="og:title"')).toBe('MyHordes Optimizer');
    });

    it('points canonical and og:url to the site URL without query nor fragment, with a single canonical tag', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items?item=42#top', TestPageComponent);
        await harness.navigateByUrl('/wiki/plain', TestPageComponent);

        const expected: string = new URL('wiki/plain', environment.website_url).href;
        expect(canonicals().length).toBe(1);
        expect(canonicals()[0].href).toBe(expected);
        expect(metaContent('property="og:url"')).toBe(expected);

        await harness.navigateByUrl('/wiki/items?item=42#top', TestPageComponent);
        expect(canonicals().length).toBe(1);
        expect(canonicals()[0].href).toBe(new URL('wiki/items', environment.website_url).href);
    });

    it('lets a page-specific SEO entry override title, description and image', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/water', TestPageComponent);

        expect(TestBed.inject(Title).getTitle()).toBe('Ration d\'eau');
        expect(metaContent('property="og:title"')).toBe('Ration d\'eau');
        expect(metaContent('name="description"')).toBe('Boire');
        expect(metaContent('property="og:description"')).toBe('Boire');
        expect(metaContent('property="og:image"')).toBe('https://exemple.test/water.gif');
    });

    it('resets og:image to the site logo on pages without their own image', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/water', TestPageComponent);
        await harness.navigateByUrl('/wiki/items', TestPageComponent);

        expect(metaContent('property="og:image"')).toBe(DEFAULT_IMAGE);
        expect(DEFAULT_IMAGE).toBe(new URL('img/logo/logo_mho_256x256.png', environment.website_url).href);
    });
});
