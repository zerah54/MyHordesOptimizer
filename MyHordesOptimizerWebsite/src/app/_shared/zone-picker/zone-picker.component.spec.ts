import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UserWishlistZoneDTO } from '../../_abstract_model/dto/user-wishlist-zone.dto';
import { WishlistZone } from '../../_abstract_model/types/wishlist-zone';
import { MyZonesStore } from '../../_core/services/my-zones-store.service';
import { ZonePickerComponent } from './zone-picker.component';

describe('ZonePickerComponent', (): void => {
    const far: UserWishlistZoneDTO = { id: 1, name: 'Loin', zoneMin: 12, zoneMax: 0 };
    let fixture: ComponentFixture<ZonePickerComponent>;
    let emitted: WishlistZone[];

    beforeEach(async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [ZonePickerComponent],
            providers: [{ provide: MyZonesStore, useValue: { zones: signal([far]), load: vi.fn() } }]
        }).compileComponents();
        fixture = TestBed.createComponent(ZonePickerComponent);
        fixture.componentRef.setInput('min', 3);
        fixture.componentRef.setInput('max', 10);
        emitted = [];
        fixture.componentInstance.zoneChange.subscribe((zone: WishlistZone): number => emitted.push(zone));
        fixture.detectChanges();
    });

    /** Saisit une valeur dans la borne d'index donné (0 : début, 1 : fin). */
    function type(index: number, value: string): HTMLInputElement {
        const field: HTMLInputElement = (fixture.nativeElement as HTMLElement).querySelectorAll('input')[index];
        field.value = value;
        field.dispatchEvent(new Event('change'));
        return field;
    }

    it('émet les bornes saisies, une fin vide valant « sans limite »', (): void => {
        type(0, '5');
        type(1, '');

        expect(emitted).toEqual([{ min: 5, max: 10 }, { min: 3, max: 0 }]);
    });

    it('n\'émet jamais une zone inversée', (): void => {
        type(0, '14');
        type(1, '2');

        expect(emitted).toEqual([{ min: 14, max: 14 }, { min: 2, max: 2 }]);
    });

    it('ramène une saisie négative à 0 et n\'émet rien si la zone ne change pas', (): void => {
        type(0, '3');
        const field: HTMLInputElement = type(0, '-4');

        expect(field.value).toBe('0');
        expect(emitted).toEqual([{ min: 0, max: 10 }]);
    });

    it('applique une de mes zones en un clic', (): void => {
        (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
        fixture.detectChanges();
        document.querySelector<HTMLElement>('.my-zone')!.click();

        expect(emitted).toEqual([{ min: 12, max: 0 }]);
    });
});
