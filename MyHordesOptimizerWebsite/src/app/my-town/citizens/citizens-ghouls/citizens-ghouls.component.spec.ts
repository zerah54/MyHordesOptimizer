import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { concat, NEVER, of } from 'rxjs';
import type { Mock } from 'vitest';

import { GhoulTrackingDTO } from '../../../_abstract_model/dto/ghoul.dto';
import { TownService } from '../../../_abstract_model/services/town.service';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../../_abstract_model/types/citizen-info.class';
import { TownDetails } from '../../../_abstract_model/types/town-details.class';
import { ClipboardService } from '../../../_core/services/clipboard.service';
import { TownContextService } from '../../../_core/services/town-context.service';
import { setTown } from '../../../_core/utilities/localstorage.util';
import { CitizensGhoulsComponent } from './citizens-ghouls.component';

describe('CitizensGhoulsComponent', (): void => {
    let fixture: ComponentFixture<CitizensGhoulsComponent>;
    let http: HttpTestingController;
    let copy: Mock;
    let can_contribute: WritableSignal<boolean>;
    let is_citizen: WritableSignal<boolean>;

    function tracking(): GhoulTrackingDTO {
        return {
            settings: { chaosDay: null },
            townState: { lastNormalDay: 10, chaosDay: null },
            ghouls: [{ userId: 1, startDay: 8, endDay: null, days: [{ day: 9, meals: ['hmeat'] }] }]
        };
    }

    function makeCitizen(id: number, name: string): Citizen {
        return Object.assign(new Citizen(), { id, name, is_dead: false });
    }

    beforeEach(async (): Promise<void> => {
        copy = vi.fn();
        can_contribute = signal(true);
        is_citizen = signal(true);
        setTown(Object.assign(new TownDetails(), { town_id: 77, day: 10 }));
        await TestBed.configureTestingModule({
            imports: [CitizensGhoulsComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: ClipboardService, useValue: { copy } },
                { provide: TownContextService, useValue: { isCitizen: is_citizen, canContribute: can_contribute } }
            ]
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
        const info: CitizenInfo = new CitizenInfo();
        info.citizens = [makeCitizen(1, 'Alice'), makeCitizen(2, 'Bob')];
        vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(concat(of(info), NEVER));
        fixture = TestBed.createComponent(CitizensGhoulsComponent);
    });

    afterEach((): void => setTown(null));

    function load(changes: Partial<GhoulTrackingDTO> = {}): void {
        fixture.detectChanges();
        http.expectOne((request: { url: string }): boolean => request.url.endsWith('/Ghouls/77')).flush({ ...tracking(), ...changes });
        fixture.detectChanges();
    }

    function dayCells(): string[] {
        return Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('tr[mat-row] .ghoul-day'))
            .map((cell: HTMLElement): string => (cell.textContent ?? '').replace(/\s+/g, ' ').trim());
    }

    function openMenu(cell_index: number): void {
        fixture.nativeElement.querySelectorAll('tr[mat-row] .ghoul-day')[cell_index].click();
        fixture.detectChanges();
    }

    function clickMeal(meal: string): void {
        document.querySelector<HTMLElement>(`[data-meal="${meal}"]`)?.click();
        fixture.detectChanges();
    }

    it('affiche la voracité de chaque jour jusqu\'à la mort prévue', (): void => {
        load();

        // J8 : 0 ; J9 : 25, viande, 10 ; J10 : 35 ; J11 : 60, meurt.
        expect(dayCells()).toEqual(['0 %', '25 %10 %', '35 %', '60 %']);
        expect(fixture.nativeElement.querySelector('.death').textContent).toContain('J11');
        expect(fixture.nativeElement.querySelectorAll('.ghoul-day.starving').length).toBe(1);
    });

    it('applique un repas tout de suite, sans fermer le menu, et n\'écrase pas une saisie plus récente', (): void => {
        load();
        openMenu(2);

        clickMeal('cadaver');
        expect(dayCells()[2]).toBe('35 %5 %');
        clickMeal('devour');
        expect(document.querySelector('[data-meal="cadaver"]')).not.toBeNull();

        const first: TestRequest = http.expectOne((request: { url: string }): boolean => request.url.endsWith('/meals/10'));
        expect(first.request.body).toEqual({ meals: ['cadaver'] });
        first.flush(tracking());
        fixture.detectChanges();
        expect(dayCells()[2]).toBe('35 %0 %');

        const second: TestRequest = http.expectOne((request: { url: string }): boolean => request.url.endsWith('/meals/10'));
        expect(second.request.body).toEqual({ meals: ['cadaver', 'devour'] });
    });

    it('recharge le suivi enregistré quand une écriture échoue', (): void => {
        load();
        openMenu(2);
        clickMeal('cadaver');

        http.expectOne((request: { url: string }): boolean => request.url.endsWith('/meals/10')).flush('', { status: 500, statusText: 'KO' });
        http.expectOne((request: { url: string }): boolean => request.url.endsWith('/Ghouls/77')).flush(tracking());
        fixture.detectChanges();

        expect(dayCells()[2]).toBe('35 %');
    });

    it('ajoute les colonnes d\'une goule plus ancienne après une écriture', (): void => {
        load();
        openMenu(2);
        clickMeal('cadaver');
        const older: GhoulTrackingDTO = tracking();
        older.ghouls.unshift({ userId: 2, startDay: 4, endDay: 6, days: [] });
        http.expectOne((request: { url: string }): boolean => request.url.endsWith('/meals/10')).flush(older);
        fixture.detectChanges();

        const headers: string[] = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('th.day .header'))
            .map((header: HTMLElement): string => (header.textContent ?? '').replace('share', '').trim());
        expect(headers.slice(0, 3)).toEqual(['J4', 'J5', 'J6']);
        expect(fixture.nativeElement.querySelectorAll('tr[mat-row]').length).toBe(2);
    });

    /** Colonne du jour : `J11 [ ]` prévision libre, `[x]` cochée, `[x]!` non modifiable, sinon l'état réel. */
    function townStates(): string[] {
        return Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('th.day')).map((header: HTMLElement): string => {
            const day: string = (header.querySelector('.header')?.textContent ?? '').replace('share', '').trim();
            const checkbox: HTMLInputElement | null = header.querySelector('[data-field="planned-chaos"] input');
            const state: string = checkbox === null
                ? (header.querySelector('.town-state')?.textContent ?? '').trim()
                : `[${checkbox.checked ? 'x' : ' '}]${checkbox.disabled ? '!' : ''}`;
            return `${day} ${state}`.trim();
        });
    }

    it('prévoit le chaos à partir du jour coché, sans toucher aux jours connus', (): void => {
        load();
        expect(townStates().slice(0, 6)).toEqual(['J8', 'J9', 'J10', 'J11 [ ]', 'J12 [ ]', 'J13 [ ]']);

        fixture.nativeElement.querySelectorAll('[data-field="planned-chaos"] input')[1].click();
        fixture.detectChanges();

        expect(townStates().slice(2, 6)).toEqual(['J10', 'J11 [ ]', 'J12 [x]', 'J13 [x]!']);
        expect(http.expectOne((request: { url: string }): boolean => request.url.endsWith('/settings')).request.body).toEqual({ chaosDay: 12 });
    });

    it('verrouille l\'état réel, qui remplace la prévision', (): void => {
        load({ settings: { chaosDay: 12 }, townState: { lastNormalDay: 8, chaosDay: 9 } });

        expect(townStates().slice(0, 5)).toEqual(['J8', 'J9 Chaos', 'J10 Chaos', 'J11 Chaos', 'J12 Chaos']);
        // J9 : 25, viande, 10 ; +15 par nuit dès J9.
        expect(dayCells()).toEqual(['0 %', '25 %10 %', '25 %', '40 %', '55 %']);
    });

    it('copie le message forum du jour choisi', (): void => {
        load();

        fixture.nativeElement.querySelectorAll('th.day button[data-action="copy-post"]')[1].click();

        expect(copy.mock.calls[0][0]).toBe('@Alice:1 [b]25 %[/b] :arrowright: :item_hmeat: :arrowright: [b]10 %[/b]');
    });

    it('désactive la saisie en lecture seule', (): void => {
        can_contribute.set(false);
        load();

        expect(fixture.nativeElement.querySelector('[data-action="add-ghoul"]').disabled).toBe(true);
        expect(fixture.nativeElement.querySelector('.ghoul-day').disabled).toBe(true);
        expect(fixture.nativeElement.querySelector('[data-action="remove-ghoul"]')).toBeNull();
    });

    it('ne demande rien à l\'API pour un visiteur qui n\'est pas citoyen', (): void => {
        is_citizen.set(false);
        fixture.detectChanges();

        http.expectNone((request: { url: string }): boolean => request.url.includes('/Ghouls/'));
        expect(fixture.nativeElement.querySelector('table')).toBeNull();
    });
});
