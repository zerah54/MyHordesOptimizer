import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MapRoutePoint } from '../../../../_abstract_model/types/map-route.class';
import { MapCellMenuComponent, MapCellMenuRequest } from './map-cell-menu.component';

describe('MapCellMenuComponent', (): void => {
    let fixture: ComponentFixture<MapCellMenuComponent>;
    let added: number;
    let removed: MapRoutePoint[];
    let cuts: number;
    let closes: number;

    const request: MapCellMenuRequest = { client_x: 40, client_y: 60, can_add: true, removable: [], can_cut: false, can_place_me: false, can_remove_me: false };

    function open(req: MapCellMenuRequest): void {
        fixture.componentRef.setInput('request', req);
        fixture.detectChanges();
    }

    function items(): HTMLElement[] {
        return Array.from(document.querySelectorAll<HTMLElement>('.mat-mdc-menu-panel [mat-menu-item]'))
            .filter((item: HTMLElement): boolean => !item.hidden);
    }

    function texts(): string[] {
        return items().map((item: HTMLElement): string => (item.textContent ?? '').trim());
    }

    beforeEach((): void => {
        TestBed.configureTestingModule({ imports: [MapCellMenuComponent] });
        fixture = TestBed.createComponent(MapCellMenuComponent);
        added = 0;
        removed = [];
        cuts = 0;
        closes = 0;
        fixture.componentInstance.soulZoneAdded.subscribe((): void => { added++; });
        fixture.componentInstance.soulZoneRemoved.subscribe((point: MapRoutePoint): void => { removed.push(point); });
        fixture.componentInstance.routeCut.subscribe((): void => { cuts++; });
        fixture.componentInstance.closed.subscribe((): void => { closes++; });
        fixture.detectChanges();
    });

    afterEach((): void => {
        fixture.destroy();
        document.querySelectorAll('.cdk-overlay-container').forEach((overlay: Element): void => { overlay.innerHTML = ''; });
    });

    it('stays closed without a request', (): void => {
        expect(document.querySelector('.mat-mdc-menu-panel')).toBeNull();
    });

    it('opens at the cursor position', async (): Promise<void> => {
        open(request);
        await fixture.whenStable();

        const anchor: HTMLElement = fixture.nativeElement.querySelector('.anchor');
        expect(anchor.style.left).toBe('40px');
        expect(anchor.style.top).toBe('60px');
        expect(texts()).toEqual(['Ajouter une zone d\'âme']);
    });

    it('adds a soul zone', async (): Promise<void> => {
        open(request);
        await fixture.whenStable();

        items()[0].click();

        expect(added).toBe(1);
    });

    it('offers removal only with a zone, and removes the marked cell', async (): Promise<void> => {
        open({ ...request, removable: [{ point: { x: 3, y: 4 }, label: '[1/2]' }] });
        await fixture.whenStable();

        expect(texts()).toEqual(['Ajouter une zone d\'âme', 'Retirer la zone d\'âme']);
        items()[1].click();

        expect(removed).toEqual([{ x: 3, y: 4 }]);
    });

    it('lists the zones in a submenu when several cover the cell', async (): Promise<void> => {
        open({ ...request, removable: [{ point: { x: 3, y: 4 }, label: '[1/2]' }, { point: { x: 5, y: 6 }, label: '[3/4]' }] });
        await fixture.whenStable();

        items()[1].click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(texts()).toContain('[1/2]');
        expect(texts()).toContain('[3/4]');
        items().find((item: HTMLElement): boolean => (item.textContent ?? '').trim() === '[3/4]')!.click();

        expect(removed).toEqual([{ x: 5, y: 6 }]);
    });

    it('cuts the route only when asked', async (): Promise<void> => {
        open({ ...request, can_add: false, can_cut: true });
        await fixture.whenStable();

        expect(texts()).toEqual(['Couper le tracé']);
        items()[0].click();

        expect(cuts).toBe(1);
    });

    it('places or removes my position only when offered', async (): Promise<void> => {
        let placed: number = 0;
        let cleared: number = 0;
        fixture.componentInstance.myPositionSet.subscribe((): void => { placed++; });
        fixture.componentInstance.myPositionCleared.subscribe((): void => { cleared++; });

        open({ ...request, can_add: false, can_place_me: true });
        await fixture.whenStable();
        expect(texts()).toEqual(['M\'afficher ici']);
        document.querySelector<HTMLElement>('[data-action="place-me"]')!.click();
        expect(placed).toBe(1);

        open({ ...request, can_add: false, can_remove_me: true });
        await fixture.whenStable();
        expect(texts()).toEqual(['Retirer ma position']);
        document.querySelector<HTMLElement>('[data-action="remove-me"]')!.click();
        expect(cleared).toBe(1);
    });

    it('keeps its entries while closing, once the request is cleared', async (): Promise<void> => {
        open({ ...request, can_cut: true });
        await fixture.whenStable();

        fixture.componentRef.setInput('request', null);
        fixture.detectChanges();

        expect(texts()).toEqual(['Ajouter une zone d\'âme', 'Couper le tracé']);
    });

    it('emits closed when the menu closes', async (): Promise<void> => {
        open(request);
        await fixture.whenStable();

        items()[0].click();
        await fixture.whenStable();

        expect(closes).toBe(1);
    });
});
