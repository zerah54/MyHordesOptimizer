import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ANIMATION_MODULE_TYPE, DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import moment from 'moment';
import { Subject } from 'rxjs';

import { Action } from '../../_abstract_model/enum/action.enum';
import { Property } from '../../_abstract_model/enum/property.enum';
import { ApiService } from '../../_abstract_model/services/api.service';
import { Category } from '../../_abstract_model/types/category.class';
import { Item } from '../../_abstract_model/types/item.class';
import { ItemsComponent } from './items.component';

describe('ItemsComponent', (): void => {
    let fixture: ComponentFixture<ItemsComponent>;
    let component: ItemsComponent;
    let items_subject: Subject<Item[]>;

    function makeItem(id: number, label: string, ordering: number, properties: Property[] = [], actions: Action[] = []): Item {
        const item: Item = new Item();
        item.id = id;
        item.uid = `item${id}_#00`;
        item.label = { [moment.locale()]: label };
        // La fiche du panneau de droite affiche la description.
        item.description = { [moment.locale()]: '' };
        item.category = Object.assign(new Category(), { id_category: ordering, ordering, label: { [moment.locale()]: 'Catégorie ' + ordering } });
        item.properties = properties;
        item.actions = actions;
        return item;
    }

    beforeEach(async (): Promise<void> => {
        items_subject = new Subject<Item[]>();
        await TestBed.configureTestingModule({
            imports: [ItemsComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                provideRouter([{ path: 'wiki/items', children: [{ path: '', children: [] }, { path: ':item', children: [] }] }]),
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: ApiService, useValue: { getTownItems: (): unknown => items_subject.asObservable() } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(ItemsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('renders nothing until the items have arrived', (): void => {
        expect(fixture.debugElement.query(By.css('.mho-items ul'))).toBeNull();
    });

    it('renders the items sorted into their category once the API responds', (): void => {
        items_subject.next([
            makeItem(1, 'Pioche', 2),
            makeItem(2, 'Pain', 1),
            makeItem(3, 'Conserve', 1)
        ]);
        fixture.detectChanges();

        const category_headers: DebugElement[] = fixture.debugElement.queryAll(By.css('.category h2'));
        expect(category_headers.length).toBe(2);
        expect(category_headers[0].nativeElement.textContent).toContain('Catégorie 1');
        expect(category_headers[1].nativeElement.textContent).toContain('Catégorie 2');
        expect(fixture.debugElement.queryAll(By.css('mho-item')).length).toBe(3);
    });

    it('opens the chosen item in the detail panel, and drops it when a filter excludes it', (): void => {
        items_subject.next([makeItem(1, 'Pioche', 1), makeItem(2, 'Pain', 1)]);
        fixture.detectChanges();

        expect(fixture.debugElement.query(By.css('.detail-empty'))).not.toBeNull();

        fixture.debugElement.queryAll(By.css('mho-item'))[0].triggerEventHandler('itemSelected', component['items'][0]);
        fixture.detectChanges();

        expect(fixture.debugElement.query(By.css('.detail-empty'))).toBeNull();
        // Deux tuiles + la fiche du panneau de droite.
        expect(fixture.debugElement.queryAll(By.css('mho-item')).length).toBe(3);

        component['filter_value'] = 'Pain';
        component['applyFilters']();
        fixture.detectChanges();

        expect(fixture.debugElement.query(By.css('.detail-empty'))).not.toBeNull();
    });

    it('applyFilters narrows displayed_items by label text', (): void => {
        items_subject.next([makeItem(1, 'Pioche', 1), makeItem(2, 'Pain', 1)]);
        fixture.detectChanges();

        component['filter_value'] = 'pio';
        component['applyFilters']();
        fixture.detectChanges();

        expect(fixture.debugElement.queryAll(By.css('mho-item')).length).toBe(1);
    });

    it('applyFilters narrows displayed_items by selected property/action', (): void => {
        items_subject.next([
            makeItem(1, 'Pioche', 1, [Property.LOCK]),
            makeItem(2, 'Pain', 1, [])
        ]);
        fixture.detectChanges();

        component['select_value'] = [Property.LOCK];
        component['applyFilters']();
        fixture.detectChanges();

        expect(fixture.debugElement.queryAll(By.css('mho-item')).length).toBe(1);
    });

    it('applyFilters with no active filter restores the full item list', (): void => {
        items_subject.next([makeItem(1, 'Pioche', 1), makeItem(2, 'Pain', 1)]);
        fixture.detectChanges();

        component['filter_value'] = 'pio';
        component['applyFilters']();
        component['filter_value'] = '';
        component['applyFilters']();
        fixture.detectChanges();

        expect(fixture.debugElement.queryAll(By.css('mho-item')).length).toBe(2);
    });

    describe('URL de la fiche', (): void => {
        it('opens an item without uid in place, without leaving the catalogue URL', async (): Promise<void> => {
            const router: Router = TestBed.inject(Router);
            await router.navigateByUrl('/wiki/items');
            const item: Item = makeItem(1, 'Sans uid', 1);
            item.uid = '';
            items_subject.next([item]);
            fixture.detectChanges();

            fixture.debugElement.queryAll(By.css('.catalog mho-item'))[0].triggerEventHandler('itemSelected', item);
            await fixture.whenStable();
            fixture.detectChanges();

            expect(router.url).toBe('/wiki/items');
            expect(fixture.debugElement.query(By.css('.detail-empty'))).toBeNull();
        });

        it('moves to the item page when a tile is chosen, and back to the catalogue when a filter drops it', async (): Promise<void> => {
            const router: Router = TestBed.inject(Router);
            items_subject.next([makeItem(1, 'Pioche', 1), makeItem(2, 'Pain', 1)]);
            fixture.detectChanges();

            fixture.debugElement.queryAll(By.css('.catalog mho-item'))[0].triggerEventHandler('itemSelected', component['items'][0]);
            await fixture.whenStable();
            expect(router.url).toBe('/wiki/items/item1');

            component['filter_value'] = 'Pain';
            component['applyFilters']();
            await fixture.whenStable();
            expect(router.url).toBe('/wiki/items');
        });
    });
});
