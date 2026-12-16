import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import type { MockInstance } from 'vitest';

import { DailyActionEnum } from '../../../_abstract_model/enum/daily-action.enum';
import { HomeEnum } from '../../../_abstract_model/enum/home.enum';
import { BuiltBuildingsService } from '../../../_abstract_model/services/built-buildings.service';
import { TownService } from '../../../_abstract_model/services/town.service';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../../_abstract_model/types/citizen-info.class';
import { DailyAction } from '../../../_abstract_model/types/daily-action.class';
import { Home } from '../../../_abstract_model/types/home.class';
import { UpdateInfo } from '../../../_abstract_model/types/update-info.class';
import { CitizensDailyActionsComponent } from './citizens-daily-actions.component';

interface TestableComponent {
    isDailyActionDone(citizen: Citizen, actionKey: string, day: number): boolean;
    isDailyActionAvailable(citizen: Citizen, action: DailyActionEnum): boolean;
    saveDailyAction(citizen: Citizen, actionKey: string, checked: boolean, day: number): void;
    change_detector_ref: ChangeDetectorRef;
}

describe('CitizensDailyActionsComponent', (): void => {
    let component: CitizensDailyActionsComponent;
    let fixture: ComponentFixture<CitizensDailyActionsComponent>;
    let testable: TestableComponent;
    let townService: TownService;

    beforeEach(async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [CitizensDailyActionsComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting()]
        }).compileComponents();

        fixture = TestBed.createComponent(CitizensDailyActionsComponent);
        component = fixture.componentInstance;
        testable = component as unknown as TestableComponent;
        townService = TestBed.inject(TownService);
    });

    function makeCitizen(id: number, name: string): Citizen {
        const citizen: Citizen = new Citizen();
        citizen.id = id;
        citizen.name = name;
        citizen.daily_actions = [];
        return citizen;
    }

    it('isDailyActionAvailable masque la sieste pour un citoyen sans Coin sieste', (): void => {
        const citizen: Citizen = makeCitizen(1, 'Alice');

        expect(testable.isDailyActionAvailable(citizen, DailyActionEnum.HOME_REST)).toBe(false);
        expect(testable.isDailyActionAvailable(citizen, DailyActionEnum.HOME_CLEAN)).toBe(true);

        citizen.home = Object.assign(new Home(), { content: [{ element: HomeEnum.REST_LEVEL, value: 1 }] });
        expect(testable.isDailyActionAvailable(citizen, DailyActionEnum.HOME_REST)).toBe(true);
    });

    describe('rendering after getCitizens() resolves', (): void => {
        it('renders nothing before citizen_info has loaded', (): void => {
            vi.spyOn(townService, 'getCitizens').mockReturnValue(of());
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('table')).toBeNull();
        });

        it('renders one row per citizen once getCitizens() resolves (citizen_info + datasource.data)', (): void => {
            const info: CitizenInfo = new CitizenInfo();
            info.citizens = [makeCitizen(1, 'Alice'), makeCitizen(2, 'Bob')];
            vi.spyOn(townService, 'getCitizens').mockReturnValue(of(info));

            fixture.detectChanges();

            const rows: NodeListOf<Element> = fixture.nativeElement.querySelectorAll('tr[mat-row]');
            expect(rows.length).toBe(2);
            expect(fixture.nativeElement.textContent).toContain('Alice');
            expect(fixture.nativeElement.textContent).toContain('Bob');
        });
    });

    // Régression OnPush (fix de suivi de la Task 11) : citizen.daily_actions mute le citoyen EN
    // PLACE (même référence) — CdkTable met en cache ses lignes par référence de donnée et ne
    // redétecte donc rien seul(e). Sans forçage explicite, aucun citoyen ne se rafraîchit après un
    // clic (aucune notion de "moi" dans ce composant, contrairement à citizens-list).
    it('saveDailyAction forces a synchronous refresh after the HTTP call resolves', (): void => {
        const citizen: Citizen = makeCitizen(42, 'Alice');
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);
        const refreshSpy: MockInstance<ChangeDetectorRef['detectChanges']> = vi.spyOn(testable.change_detector_ref, 'detectChanges');

        testable.saveDailyAction(citizen, 'home_shower', true, 5);
        httpMock.expectOne((request: HttpRequest<unknown>) => request.url.includes('/dailyAction/')).flush({});

        expect(refreshSpy).toHaveBeenCalled();
        expect(citizen.daily_actions.length).toBe(1);
    });

    it('isDailyActionDone returns false when nothing was saved for that day', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.daily_actions = [];

        expect(testable.isDailyActionDone(citizen, 'home_shower', 5)).toBe(false);
    });

    it('isDailyActionDone returns true for the matching day and key', (): void => {
        const citizen: Citizen = new Citizen();
        const shower: DailyAction = new DailyAction();
        shower.day = 5;
        shower.action_key = 'home_shower';
        shower.update_info = new UpdateInfo();
        citizen.daily_actions = [shower];

        expect(testable.isDailyActionDone(citizen, 'home_shower', 5)).toBe(true);
    });

    it('isDailyActionDone returns false for a different day', (): void => {
        const citizen: Citizen = new Citizen();
        const shower: DailyAction = new DailyAction();
        shower.day = 4;
        shower.action_key = 'home_shower';
        shower.update_info = new UpdateInfo();
        citizen.daily_actions = [shower];

        expect(testable.isDailyActionDone(citizen, 'home_shower', 5)).toBe(false);
    });
});

describe('CitizensDailyActionsComponent — actions selon les chantiers construits', (): void => {
    it('masque les actions dont le chantier n\'est pas construit', async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [CitizensDailyActionsComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: BuiltBuildingsService, useValue: { builtUids: (): Observable<ReadonlySet<string> | null> => of(new Set<string>(['small_watchmen_#01'])) } }
            ]
        }).compileComponents();
        const instance: CitizensDailyActionsComponent = TestBed.createComponent(CitizensDailyActionsComponent).componentInstance;

        expect((instance as unknown as { daily_action_keys: () => DailyActionEnum[] }).daily_action_keys().map((action: DailyActionEnum): string => action.key))
            .toEqual(['home_clean', 'home_rest', 'home_crows', 'item_dice', 'item_cards', 'item_soccer']);
    });
});
