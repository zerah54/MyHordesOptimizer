import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { Mock } from 'vitest';

import { UserWishlistZoneDTO } from '../../_abstract_model/dto/user-wishlist-zone.dto';
import { MyZonesStore } from '../../_core/services/my-zones-store.service';
import { MyZonesDialogComponent } from './my-zones-dialog.component';

interface TestableComponent {
    name: { set(value: string): void; (): string };
    min: { set(value: number | null): void };
    max: { set(value: number | null): void; (): number | null };
    can_save(): boolean;
    save(): void;
}

describe('MyZonesDialogComponent', (): void => {
    const far: UserWishlistZoneDTO = { id: 4, name: 'Loin', zoneMin: 12, zoneMax: 0 };
    let fixture: ComponentFixture<MyZonesDialogComponent>;
    let testable: TestableComponent;
    let create: Mock;
    let update: Mock;
    let remove: Mock;

    beforeEach(async (): Promise<void> => {
        create = vi.fn().mockReturnValue(of(far));
        update = vi.fn().mockReturnValue(of(far));
        remove = vi.fn().mockReturnValue(of(undefined));
        await TestBed.configureTestingModule({
            imports: [MyZonesDialogComponent],
            providers: [{ provide: MyZonesStore, useValue: { zones: signal([far]), load: vi.fn(), create, update, remove } }]
        }).compileComponents();
        fixture = TestBed.createComponent(MyZonesDialogComponent);
        testable = fixture.componentInstance as unknown as TestableComponent;
        fixture.detectChanges();
    });

    function click(selector: string): void {
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector)!.click();
        fixture.detectChanges();
    }

    it('ajoute une zone, les bornes vides valant 0', (): void => {
        testable.name.set(' Partout ');
        testable.save();

        expect(create).toHaveBeenCalledWith('Partout', { min: 0, max: 0 });
        expect(testable.name()).toBe('');
    });

    it('refuse un nom vide ou un début au-delà de la fin', (): void => {
        expect(testable.can_save()).toBe(false);

        testable.name.set('Zone');
        testable.min.set(6);
        testable.max.set(5);

        expect(testable.can_save()).toBe(false);
    });

    it('préremplit la saisie puis enregistre la modification', (): void => {
        click('button.edit');
        expect([testable.name(), testable.max()]).toEqual(['Loin', null]);

        testable.max.set(20);
        testable.save();

        expect(update).toHaveBeenCalledWith(4, 'Loin', { min: 12, max: 20 });
    });

    it('supprime une zone', (): void => {
        click('button.delete');

        expect(remove).toHaveBeenCalledWith(4);
    });
});
