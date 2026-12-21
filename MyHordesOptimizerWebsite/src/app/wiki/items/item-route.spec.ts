import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ANIMATION_MODULE_TYPE, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By, Meta, Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import moment from 'moment';
import { Observable, of, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiService } from '../../_abstract_model/services/api.service';
import { Category } from '../../_abstract_model/types/category.class';
import { Item } from '../../_abstract_model/types/item.class';
import { DEFAULT_IMAGE, SeoTitleStrategy } from '../../_core/services/seo-title-strategy';
import { itemSlug } from './item-route';
import { ItemsComponent } from './items.component';

/**
 * Objet de test.
 * @param {number} id Identifiant MyHordes.
 * @param {string} uid Identifiant stable.
 * @param {string} label Libellé dans la langue courante.
 * @param {string} description Description dans la langue courante.
 * @returns {Item} Objet.
 */
function makeItem(id: number, uid: string, label: string, description: string = ''): Item {
    const item: Item = new Item();
    item.id = id;
    item.uid = uid;
    item.img = `item/item_${id}.gif`;
    item.label = { [moment.locale()]: label };
    item.description = { [moment.locale()]: description };
    item.category = Object.assign(new Category(), { id_category: 1, ordering: 1, label: { [moment.locale()]: 'Catégorie' } });
    item.properties = [];
    item.actions = [];
    return item;
}

describe('itemSlug', (): void => {
    it('drops the usual _#00 suffix and turns the other ones into -NN', (): void => {
        expect(itemSlug('water_#00')).toBe('water');
        expect(itemSlug('kalach_#01')).toBe('kalach-01');
        expect(itemSlug('noodle_prints_#02')).toBe('noodle_prints-02');
    });
});

// Le premier test charge les routes du wiki à la demande : plus lent que la limite par défaut sous charge.
describe('item pages routing', { timeout: 30_000 }, (): void => {
    let harness: RouterTestingHarness;
    let items$: Observable<Item[]>;
    const long_description: string = '<strong>Très</strong> ' + 'longue description. '.repeat(20);

    beforeEach(async (): Promise<void> => {
        items$ = of([makeItem(1, 'water_#00', 'Ration d\'eau', long_description), makeItem(2, 'kalach_#01', 'Kalach')]);
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                provideRouter([{ path: 'wiki', loadChildren: (): Promise<typeof import('../wiki.routes')> => import('../wiki.routes') }]),
                { provide: TitleStrategy, useClass: SeoTitleStrategy },
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: LOCALE_ID, useValue: 'fr' },
                { provide: ApiService, useValue: { getItems: (): Observable<Item[]> => items$, getTownItems: (): Observable<Item[]> => items$ } }
            ]
        });
        harness = await RouterTestingHarness.create();
    });

    /**
     * Contenu d'une balise meta.
     * @param {string} selector Sélecteur d'attribut.
     * @returns {string | undefined} Contenu.
     */
    function metaContent(selector: string): string | undefined {
        return TestBed.inject(Meta).getTag(selector)?.content;
    }

    /**
     * Objet ouvert dans le panneau de droite.
     * @returns {string | undefined} Son uid.
     */
    function detailedUid(): string | undefined {
        harness.detectChanges();
        return harness.fixture.debugElement.query(By.css('.detail mho-item'))?.componentInstance.item().uid;
    }

    it('gives an item page its own title, description and image', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items/water');

        expect(TestBed.inject(Title).getTitle()).toMatch(/ - Ration d'eau$/);
        expect(TestBed.inject(Title).getTitle()).not.toBe(' - Ration d\'eau');
        const description: string = metaContent('name="description"') ?? '';
        expect(description.startsWith('Très longue description.')).toBe(true);
        expect(description.length).toBeLessThanOrEqual(160);
        expect(metaContent('property="og:image"')).toBe(new URL('img/hordes_img/item/item_1.gif', environment.website_url).href);
        expect(detailedUid()).toBe('water_#00');
    });

    it('names the item in the application language, not in the one moment happens to be set to', async (): Promise<void> => {
        const item: Item = makeItem(1, 'water_#00', '');
        item.label = { fr: 'Ration d\'eau', en: 'Water Ration' };
        items$ = of([item]);

        await harness.navigateByUrl('/wiki/items/water');

        expect(TestBed.inject(Title).getTitle()).toMatch(/ - Ration d'eau$/);
    });

    it('falls back to the item label when it has no description', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items/kalach-01');

        expect(metaContent('name="description"')).toBe('Kalach');
        expect(detailedUid()).toBe('kalach_#01');
    });

    it('sends an unknown item back to the catalogue', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items/inconnu');

        expect(TestBed.inject(Router).url).toBe('/wiki/items');
    });

    it('still opens the page with the default tags when the items cannot be loaded', async (): Promise<void> => {
        items$ = throwError((): Error => new Error('API KO'));

        await harness.navigateByUrl('/wiki/items/water');

        expect(TestBed.inject(Router).url).toBe('/wiki/items/water');
        expect(metaContent('property="og:image"')).toBe(DEFAULT_IMAGE);
    });

    it('redirects the former ?item=<id> links to the item page', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items?item=2');
        expect(TestBed.inject(Router).url).toBe('/wiki/items/kalach-01');

        await harness.navigateByUrl('/wiki/items/water');
        await harness.navigateByUrl('/wiki/items?item=1');
        expect(TestBed.inject(Router).url).toBe('/wiki/items/water');
    });

    it('keeps an unknown ?item=<id> on the catalogue', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items?item=999');

        expect(TestBed.inject(Router).url).toBe('/wiki/items?item=999');
        expect(detailedUid()).toBeUndefined();
    });

    it('keeps the same catalogue instance while moving between item pages', async (): Promise<void> => {
        await harness.navigateByUrl('/wiki/items');
        const catalogue: ItemsComponent = harness.fixture.debugElement.query(By.directive(ItemsComponent)).componentInstance;

        await harness.navigateByUrl('/wiki/items/water');
        await harness.navigateByUrl('/wiki/items/kalach-01');

        expect(harness.fixture.debugElement.query(By.directive(ItemsComponent)).componentInstance).toBe(catalogue);
        expect(detailedUid()).toBe('kalach_#01');

        await harness.navigateByUrl('/wiki/items');
        expect(detailedUid()).toBeUndefined();
    });
});
