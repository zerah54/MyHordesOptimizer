import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ChangeDetectorRef, DebugElement } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, DeferBlockFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import type { MockInstance } from 'vitest';

import { CITIZENS_LIST_DISPLAY_MODE_KEY } from '../../../_abstract_model/const';
import { DailyActionEnum } from '../../../_abstract_model/enum/daily-action.enum';
import { HomeEnum } from '../../../_abstract_model/enum/home.enum';
import { JobEnum } from '../../../_abstract_model/enum/job.enum';
import { GOOD_SMELL_STATUS, StatusEnum } from '../../../_abstract_model/enum/status.enum';
import { BuiltBuildingsService } from '../../../_abstract_model/services/built-buildings.service';
import { TownService } from '../../../_abstract_model/services/town.service';
import { Bag } from '../../../_abstract_model/types/bag.class';
import { ChamanicDetail } from '../../../_abstract_model/types/chamanic-detail.class';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../../_abstract_model/types/citizen-info.class';
import { DailyAction } from '../../../_abstract_model/types/daily-action.class';
import { HERO_SKILL_FAMILIES, HeroSkillFamily, HeroSkillFamilyInfo } from '../../../_abstract_model/types/hero-skill-levels';
import { HeroicActions } from '../../../_abstract_model/types/heroic-actions.class';
import { Home, HomeWithValue } from '../../../_abstract_model/types/home.class';
import { Item } from '../../../_abstract_model/types/item.class';
import { Status } from '../../../_abstract_model/types/status.class';
import { TownDetails } from '../../../_abstract_model/types/town-details.class';
import { UpdateInfo } from '../../../_abstract_model/types/update-info.class';
import { TownContextService } from '../../../_core/services/town-context.service';
import { citizenBoolValue } from '../../../_shared/citizen-filters/citizen-filter-sort.util';
import { ListElementAddRemoveComponent } from '../../../_shared/list-elements-add-remove/list-element-add-remove.component';
import { CitizenPictosDialogComponent } from '../citizen-pictos-dialog/citizen-pictos-dialog.component';
import { CitizensListComponent } from './citizens-list.component';

interface TestableComponent {
    current_day: number;
    citizen_list: {
        data: Citizen[];
    };
    dead_citizen_list: {
        data: Citizen[];
    };
    alive_citizen_info: (() => CitizenInfo | undefined) | CitizenInfo | undefined;
    dead_citizen_info: (() => CitizenInfo | undefined) | CitizenInfo | undefined;
    getCitizens(): void;
    lastUpdates(citizen: Citizen): {
        label: string;
        info: UpdateInfo | undefined;
    }[];
    sortValue(citizen: Citizen, id: string): string | number;
    getDailyAction(citizen: Citizen, action: DailyActionEnum): {
        element: DailyActionEnum;
        value: boolean;
    } | null;
    saveDailyAction(actionKey: string, checked: boolean, citizenId: number): void;
    goToProfile(userId: number): void;
    addChestItem(citizen_id: number, item_id: number): void;
    removeChestItem(citizen_id: number, item_id: number): void;
    emptyChest(citizen_id: number): void;
    addStatus(citizen_id: number, status_key: string): void;
    removeStatus(citizen_id: number, status_key: string): void;
    emptyStatus(citizen_id: number): void;
    statusIcons(citizen: Citizen): StatusEnum[];
    change_detector_ref: ChangeDetectorRef;
}

/** Lit alive_citizen_info/dead_citizen_info qu'ils soient encore un champ simple ou déjà un signal. */
function readCitizenInfo(value: (() => CitizenInfo | undefined) | CitizenInfo | undefined): CitizenInfo | undefined {
    return typeof value === 'function' ? value() : value;
}

describe('CitizensListComponent', (): void => {
    let component: CitizensListComponent;
    let fixture: ComponentFixture<CitizensListComponent>;
    let testable: TestableComponent;

    beforeEach(async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [CitizensListComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([])]
        }).compileComponents();

        fixture = TestBed.createComponent(CitizensListComponent);
        component = fixture.componentInstance;
        testable = component as unknown as TestableComponent;
    });

    function makeCitizen(id: number, name: string, is_dead: boolean = false): Citizen {
        const citizen: Citizen = new Citizen();
        citizen.id = id;
        citizen.name = name;
        citizen.is_dead = is_dead;
        citizen.daily_actions = [];
        return citizen;
    }

    describe('getCitizens() (alive_citizen_info / dead_citizen_info / datasources)', (): void => {
        it('splits the resolved citizens between alive_citizen_info and dead_citizen_info', (): void => {
            const info: CitizenInfo = new CitizenInfo();
            info.citizens = [makeCitizen(1, 'Alice'), makeCitizen(2, 'Bob', true)];
            vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of(info));

            testable.getCitizens();

            expect(readCitizenInfo(testable.alive_citizen_info)?.citizens.map((c: Citizen) => c.id)).toEqual([1]);
            expect(readCitizenInfo(testable.dead_citizen_info)?.citizens.map((c: Citizen) => c.id)).toEqual([2]);
            expect(testable.citizen_list.data.map((c: Citizen) => c.id)).toEqual([1]);
            expect(testable.dead_citizen_list.data.map((c: Citizen) => c.id)).toEqual([2]);
        });

        it('alive_citizen_info/dead_citizen_info stay unset before getCitizens() resolves', (): void => {
            vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of());

            testable.getCitizens();

            expect(readCitizenInfo(testable.alive_citizen_info)).toBeUndefined();
            expect(readCitizenInfo(testable.dead_citizen_info)).toBeUndefined();
        });
    });

    function citizenWithBathToday(): Citizen {
        const citizen: Citizen = new Citizen();
        const pool: DailyAction = new DailyAction();
        pool.day = testable.current_day;
        pool.action_key = 'home_pool';
        pool.update_info = new UpdateInfo();
        citizen.daily_actions = [pool];
        return citizen;
    }

    it('lastUpdates reads the bath entry from daily_actions', (): void => {
        const citizen: Citizen = citizenWithBathToday();

        const entries: {
            label: string;
            info: UpdateInfo | undefined;
        }[] = testable.lastUpdates(citizen);
        const bath_entry: {
            label: string;
            info: UpdateInfo | undefined;
        } | undefined = entries.find((entry: {
            label: string;
            info: UpdateInfo | undefined;
        }) => entry.info === citizen.daily_actions[0].update_info);

        expect(bath_entry).toBeTruthy();
    });

    it('sortValue returns 1 for daily_home_pool when the citizen bathed today', (): void => {
        expect(testable.sortValue(citizenWithBathToday(), 'daily_home_pool')).toBe(1);
    });

    it('sortValue returns 0 for daily_home_pool when the citizen did not bathe today', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.daily_actions = [];

        expect(testable.sortValue(citizen, 'daily_home_pool')).toBe(0);
    });

    it('sortValue does not confuse daily_home_pool with the home_ prefix', (): void => {
        expect(testable.sortValue(citizenWithBathToday(), 'daily_home_pool')).toBe(1);
    });

    it('citizenBoolValue returns true for daily_home_pool when the citizen bathed today', (): void => {
        expect(citizenBoolValue(citizenWithBathToday(), 'daily_home_pool', testable.current_day)).toBe(true);
    });

    it('getDailyAction resolves the current boolean value for a citizen/action pair', (): void => {
        const result: {
            element: DailyActionEnum;
            value: boolean;
        } = testable.getDailyAction(citizenWithBathToday(), DailyActionEnum.HOME_POOL)!;

        expect(result.element).toBe(DailyActionEnum.HOME_POOL);
        expect(result.value).toBe(true);
    });

    it('getDailyAction renvoie null pour la sieste d\'un citoyen sans Coin sieste, l\'action sinon', (): void => {
        const citizen: Citizen = citizenWithBathToday();

        expect(testable.getDailyAction(citizen, DailyActionEnum.HOME_REST)).toBeNull();

        citizen.home = Object.assign(new Home(), { content: [{ element: HomeEnum.REST_LEVEL, value: 2 }] });
        expect(testable.getDailyAction(citizen, DailyActionEnum.HOME_REST)?.element).toBe(DailyActionEnum.HOME_REST);
    });

    it('saveDailyAction looks up the citizen by id (deferred-cell context passes an id, not a reference)', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.daily_actions = [];
        testable.citizen_list = { data: [citizen] };

        expect((): void => testable.saveDailyAction?.('home_shower', true, 42)).not.toThrow();
    });

    // Régression OnPush (fix de suivi de la Task 11) : citizen_list.data mute un Citizen déjà
    // présent EN PLACE (même référence) — CdkTable met en cache ses lignes par référence de donnée
    // et ne redétecte donc rien seul(e). Sans un forçage explicite, seule la ligne du citoyen "moi"
    // se rafraîchissait (via myCitizen$). Ici le citoyen n'est PAS "moi" (aucun utilisateur en
    // localStorage dans l'environnement de test → getUser() renvoie null) : c'est le cas d'usage
    // principal de cet écran, et celui qui ne se rafraîchissait pas avant le fix.
    it('saveDailyAction forces a synchronous refresh for a citizen who is not "me"', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.daily_actions = [];
        testable.citizen_list = { data: [citizen] };
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);
        const refreshSpy: MockInstance<() => void> = vi.spyOn(testable.change_detector_ref, 'detectChanges');

        testable.saveDailyAction('home_shower', true, 42);
        httpMock.expectOne((request: HttpRequest<unknown>): boolean => request.url.includes('/dailyAction/')).flush({});

        expect(refreshSpy).toHaveBeenCalled();
        expect(citizen.daily_actions.length).toBe(1);
    });

    it('addStatus forces a synchronous refresh for a citizen who is not "me"', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.status = new Status();
        citizen.status.icons = [];
        citizen.status.update_info = new UpdateInfo();
        testable.citizen_list = { data: [citizen] };
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);
        const refreshSpy: MockInstance<() => void> = vi.spyOn(testable.change_detector_ref, 'detectChanges');

        testable.addStatus(42, StatusEnum.CLEAN.key);
        httpMock.expectOne((request: HttpRequest<unknown>): boolean => request.url.includes('/ExternalTools/Status')).flush({});

        expect(refreshSpy).toHaveBeenCalled();
        // Réassignation immuable (pas de .push() en place) : cf. correction Task 11.
        expect(citizen.status.icons).toEqual([StatusEnum.CLEAN]);
    });

    describe('bain affiché dans les états (good_smell)', (): void => {
        /** Citoyen d'id 42, avec des états vides, chargé dans la liste. */
        function citizenWithStatus(bathed: boolean): Citizen {
            const citizen: Citizen = bathed ? citizenWithBathToday() : new Citizen();
            if (!bathed) citizen.daily_actions = [];
            citizen.id = 42;
            citizen.status = new Status();
            citizen.status.icons = [StatusEnum.CLEAN];
            citizen.status.update_info = new UpdateInfo();
            testable.citizen_list = { data: [citizen] };
            return citizen;
        }

        it('ajoute good_smell aux états du citoyen qui a pris son bain aujourd\'hui, seulement lui', (): void => {
            expect(testable.statusIcons(citizenWithStatus(true))).toEqual([StatusEnum.CLEAN, GOOD_SMELL_STATUS]);
            expect(testable.statusIcons(citizenWithStatus(false))).toEqual([StatusEnum.CLEAN]);
        });

        it('ajouter good_smell coche le bain du jour, sans toucher aux états enregistrés', (): void => {
            const citizen: Citizen = citizenWithStatus(false);
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            testable.addStatus(42, GOOD_SMELL_STATUS.key);
            const request: TestRequest = httpMock.expectOne((r: HttpRequest<unknown>): boolean => r.url.includes('/dailyAction/home_pool'));
            expect(request.request.method).toBe('POST');
            request.flush({});
            httpMock.expectNone((r: HttpRequest<unknown>): boolean => r.url.includes('/ExternalTools/Status'));

            expect(citizen.status?.icons).toEqual([StatusEnum.CLEAN]);
            expect(testable.statusIcons(citizen)).toEqual([StatusEnum.CLEAN, GOOD_SMELL_STATUS]);
        });

        it('retirer good_smell décoche le bain du jour', (): void => {
            const citizen: Citizen = citizenWithStatus(true);
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            testable.removeStatus(42, GOOD_SMELL_STATUS.key);
            const request: TestRequest = httpMock.expectOne((r: HttpRequest<unknown>): boolean => r.url.includes('/dailyAction/home_pool'));
            expect(request.request.method).toBe('DELETE');
            request.flush({});
            httpMock.expectNone((r: HttpRequest<unknown>): boolean => r.url.includes('/ExternalTools/Status'));

            expect(testable.statusIcons(citizen)).toEqual([StatusEnum.CLEAN]);
        });

        it('vider les états décoche aussi le bain du jour', (): void => {
            const citizen: Citizen = citizenWithStatus(true);
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            testable.emptyStatus(42);
            httpMock.expectOne((r: HttpRequest<unknown>): boolean => r.url.includes('/ExternalTools/Status')).flush({});
            const request: TestRequest = httpMock.expectOne((r: HttpRequest<unknown>): boolean => r.url.includes('/dailyAction/home_pool'));
            expect(request.request.method).toBe('DELETE');
            request.flush({});

            expect(testable.statusIcons(citizen)).toEqual([]);
        });
    });

    // changePotions/changeImmune passent tous deux par saveChamanicDetails() (le correctif y est
    // posé une seule fois, pas dupliqué dans les deux appelants).
    it('changePotions forces a synchronous refresh for a citizen who is not "me"', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.chamanic_detail = new ChamanicDetail();
        citizen.chamanic_detail.nb_potion_shaman = 0;
        citizen.chamanic_detail.update_info = new UpdateInfo();
        testable.citizen_list = { data: [citizen] };
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);
        const refreshSpy: MockInstance<() => void> = vi.spyOn(testable.change_detector_ref, 'detectChanges');

        (component as unknown as {
            changePotions(c: Citizen, value: number): void;
        }).changePotions(citizen, 3);
        httpMock.expectOne((request: HttpRequest<unknown>): boolean => request.url.includes('/chamanicDetail')).flush({});

        expect(refreshSpy).toHaveBeenCalled();
        expect(citizen.chamanic_detail.nb_potion_shaman).toBe(3);
    });

    // openNote lit getTown() (localStorage) en interne, comme openPictos : sans ville courante en
    // environnement de test, il ressort tôt sans ouvrir de dialog — smoke-test au même niveau que
    // saveDailyAction ci-dessus, pas une vérification du contenu de la modale.
    it('openNote does not throw when called with a citizen', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;

        expect((): void => (component as unknown as {
            openNote(c: Citizen): void;
        }).openNote(citizen)).not.toThrow();
    });

    it('goToProfile navigates to the profile page of the citizen', (): void => {
        const router: Router = TestBed.inject(Router);
        const navigateSpy: MockInstance<Router['navigate']> = vi.spyOn(router, 'navigate');

        testable.goToProfile(42);

        expect(navigateSpy).toHaveBeenCalledWith(['/profile', 42]);
    });

    // Un coffre jamais synchronisé côté serveur n'a pas de update_info (contrairement au sac,
    // toujours présent en pratique) : ce cas doit être géré sans lancer d'exception.
    it('addChestItem pushes the item and does not throw', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.chest = new Bag();
        testable.citizen_list = { data: [citizen] };
        (component as unknown as {
            all_items: Item[];
        }).all_items = [Object.assign(new Item(), { id: 5 })];
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

        expect((): void => testable.addChestItem(42, 5)).not.toThrow();

        httpMock.expectOne((request: HttpRequest<unknown>): boolean => request.url.includes('/ExternalTools/Chest')).flush({});
    });

    it('emptyChest clears the chest items and does not throw', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.chest = new Bag();
        citizen.chest.items = [Object.assign(new Item(), { id: 5 })];
        testable.citizen_list = { data: [citizen] };
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

        expect((): void => testable.emptyChest(42)).not.toThrow();

        httpMock.expectOne((request: HttpRequest<unknown>): boolean => request.url.includes('/ExternalTools/Chest')).flush({});
        expect(citizen.chest.items).toEqual([]);
    });

    it('houseLevelOf resolves the HOUSE_LEVEL home entry of a citizen', (): void => {
        const citizen: Citizen = new Citizen();
        citizen.home = new Home();
        citizen.home.content = [<HomeWithValue>{ element: HomeEnum.HOUSE_LEVEL, value: 3 }];

        const result: HomeWithValue | undefined = (component as unknown as {
            houseLevelOf(c: Citizen): HomeWithValue | undefined;
        }).houseLevelOf(citizen);

        expect(result?.value).toBe(3);
    });

    describe('capacités héroïques et campings (saisis à la main)', (): void => {
        interface ManualDataComponent {
            updateHeroSkill(citizen_id: number, family: HeroSkillFamily, value: number): void;
            updateCampingCount(citizen_id: number, value: number): void;
            heroSkillLabel(family: HeroSkillFamilyInfo, level: number | null): string;
        }

        function manual(): ManualDataComponent {
            return component as unknown as ManualDataComponent;
        }

        function familyR(): HeroSkillFamilyInfo {
            return <HeroSkillFamilyInfo>HERO_SKILL_FAMILIES.find((family: HeroSkillFamilyInfo): boolean => family.key === 'r');
        }

        function citizenWithSkills(): Citizen {
            const citizen: Citizen = makeCitizen(42, 'Zoe');
            citizen.hero_skills = { s: 1, u: null, p: 0, e: 4, r: 2 };
            citizen.camping_count = 3;
            testable.citizen_list = { data: [citizen] };
            return citizen;
        }

        it('enregistre le niveau d\'un groupe avec les quatre autres, « ? » redevenant inconnu', (): void => {
            const citizen: Citizen = citizenWithSkills();
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            manual().updateHeroSkill(42, 'r', 3);
            const request: TestRequest = httpMock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/user/42/heroSkills'));
            expect(JSON.parse(<string>request.request.body)).toEqual({ s: 1, u: null, p: 0, e: 4, r: 3 });
            request.flush(null);

            manual().updateHeroSkill(42, 's', -1);
            httpMock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/heroSkills')).flush(null);

            expect(citizen.hero_skills).toEqual({ s: null, u: null, p: 0, e: 4, r: 3 });
        });

        it('rétablit le niveau si l\'enregistrement échoue', (): void => {
            const citizen: Citizen = citizenWithSkills();
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            manual().updateHeroSkill(42, 'r', 4);
            httpMock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/heroSkills'))
                .flush('ko', { status: 500, statusText: 'Server Error' });

            expect(citizen.hero_skills.r).toBe(2);
        });

        it('enregistre le nombre de campings', (): void => {
            const citizen: Citizen = citizenWithSkills();
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            manual().updateCampingCount(42, 0);
            const request: TestRequest = httpMock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/user/42/campingCount'));
            expect(JSON.parse(<string>request.request.body)).toEqual({ campingCount: 0 });
            request.flush(null);

            expect(citizen.camping_count).toBe(0);
        });

        it('rétablit les campings si l\'enregistrement échoue', (): void => {
            const citizen: Citizen = citizenWithSkills();
            const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

            manual().updateCampingCount(42, 5);
            httpMock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/campingCount'))
                .flush('ko', { status: 500, statusText: 'Server Error' });

            expect(citizen.camping_count).toBe(3);
        });

        it('compte 0 camping quand rien n\'est saisi', (): void => {
            expect(new Citizen().camping_count).toBe(0);
            expect(testable.sortValue(makeCitizen(43, 'Yan'), 'camping_count')).toBe(0);
        });

        it('trie sur un groupe (l\'inconnu en dernier) ou les campings', (): void => {
            const citizen: Citizen = citizenWithSkills();

            expect(testable.sortValue(citizen, 'skill_r')).toBe(2);
            expect(testable.sortValue(citizen, 'skill_u')).toBe(-1);
            expect(testable.sortValue(citizen, 'camping_count')).toBe(3);
        });

        it('décrit le niveau dans l\'infobulle', (): void => {
            expect(manual().heroSkillLabel(familyR(), null)).toBe('R : niveau inconnu');
            expect(manual().heroSkillLabel(familyR(), 0)).toBe('R');
            expect(manual().heroSkillLabel(familyR(), 2)).toBe('R : Apprenti');
        });
    });

    describe('chaussures équipées', (): void => {
        function updateShoesEquipped(citizen_id: number, value: boolean): void {
            (component as unknown as { updateShoesEquipped(citizen_id: number, value: boolean): void }).updateShoesEquipped(citizen_id, value);
        }

        function citizenWithoutShoes(): Citizen {
            const citizen: Citizen = makeCitizen(42, 'Zoe');
            testable.citizen_list = { data: [citizen] };
            return citizen;
        }

        it('enregistre les chaussures équipées', (): void => {
            const citizen: Citizen = citizenWithoutShoes();
            const spy: MockInstance<TownService['updateShoesEquipped']> = vi.spyOn(TestBed.inject(TownService), 'updateShoesEquipped').mockReturnValue(of(undefined));

            updateShoesEquipped(42, true);

            expect(spy).toHaveBeenCalledWith(42, true);
            expect(citizen.shoes_equipped).toBe(true);
        });

        it('rétablit les chaussures si l\'enregistrement échoue', (): void => {
            const citizen: Citizen = citizenWithoutShoes();
            vi.spyOn(TestBed.inject(TownService), 'updateShoesEquipped').mockReturnValue(throwError((): Error => new Error('ko')));

            updateShoesEquipped(42, true);

            expect(citizen.shoes_equipped).toBe(false);
        });
    });

    describe('mode observateur (is_readonly)', (): void => {
        // La ville observée vit dans un signal de module : sans remise à zéro, elle fuit vers les specs suivantes.
        afterEach((): void => {
            TestBed.inject(TownContextService).clear();
        });

        it('renders the light card view, not the heavy table, when the town is observed read-only', (): void => {
            TestBed.inject(TownContextService).setObservedTown(new TownDetails());
            const info: CitizenInfo = new CitizenInfo();
            info.citizens = [makeCitizen(1, 'Alice')];
            vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of(info));

            fixture.detectChanges();

            const el: HTMLElement = fixture.nativeElement;
            expect(el.querySelector('.mho-citizens-list-light')).toBeTruthy();
            expect(el.querySelector('mat-sidenav-container')).toBeFalsy();
        });

        it('renders the heavy table, not the light card view, when the town is not observed', (): void => {
            const info: CitizenInfo = new CitizenInfo();
            info.citizens = [makeCitizen(1, 'Alice')];
            vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of(info));

            fixture.detectChanges();

            const el: HTMLElement = fixture.nativeElement;
            expect(el.querySelector('mat-sidenav-container')).toBeTruthy();
            expect(el.querySelector('.mho-citizens-list-light')).toBeFalsy();
        });

        it('opens the pictos of a dead citizen in the observed town', (): void => {
            const observed: TownDetails = new TownDetails();
            observed.town_id = 8002;
            TestBed.inject(TownContextService).setObservedTown(observed);
            const info: CitizenInfo = new CitizenInfo();
            info.citizens = [makeCitizen(2, 'Bob', true)];
            vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of(info));
            // MatDialogModule importé par le composant standalone lui fournit sa propre instance : pas celle de TestBed.inject.
            const open_spy: MockInstance = vi.spyOn(fixture.debugElement.injector.get(MatDialog), 'open').mockReturnValue({} as MatDialogRef<unknown>);

            fixture.detectChanges();
            const button: HTMLButtonElement | null = (fixture.nativeElement as HTMLElement).querySelector('.citizen-light-card .citizen-light-pictos');
            expect(button).not.toBeNull();
            button?.click();

            expect(open_spy).toHaveBeenCalledWith(CitizenPictosDialogComponent, { data: { userId: 2, citizenName: 'Bob', townId: 8002 } });
        });
    });
});

describe('CitizensListComponent — compétences S, U, P, E, R', (): void => {
    let fixture: ComponentFixture<CitizensListComponent>;

    /**
     * Rend la liste pour un citoyen aux niveaux connus, cellules différées comprises.
     * @param {JobEnum} job Métier du citoyen.
     * @returns {Promise<HTMLElement>} Élément racine de la liste.
     */
    async function renderList(job: JobEnum = JobEnum.SCOUT): Promise<HTMLElement> {
        await TestBed.configureTestingModule({
            imports: [CitizensListComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([])],
            deferBlockBehavior: DeferBlockBehavior.Manual
        }).compileComponents();
        const citizen: Citizen = new Citizen();
        citizen.id = 42;
        citizen.name = 'Zoe';
        citizen.job = job;
        citizen.daily_actions = [];
        citizen.chamanic_detail = new ChamanicDetail();
        citizen.bag = new Bag();
        citizen.chest = new Bag();
        citizen.status = new Status();
        citizen.home = new Home();
        citizen.heroic_actions = new HeroicActions();
        citizen.hero_skills = job === JobEnum.CITIZEN ? { s: 0, u: 0, p: 0, e: 0, r: 0 } : { s: 1, u: null, p: null, e: 4, r: 2 };
        const info: CitizenInfo = new CitizenInfo();
        info.citizens = [citizen];
        vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of(info));
        fixture = TestBed.createComponent(CitizensListComponent);
        fixture.detectChanges();
        const blocks: DeferBlockFixture[] = await fixture.getDeferBlocks();
        for (const block of blocks) {
            await block.render(DeferBlockState.Complete);
        }
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    /**
     * Bouton de niveau d'un citoyen dans un groupe.
     * @param {HTMLElement} root Élément racine de la liste.
     * @param {string} letter Lettre du groupe.
     * @returns {HTMLButtonElement} Bouton dont le texte commence par la lettre.
     */
    function levelButton(root: HTMLElement, letter: string): HTMLButtonElement {
        const buttons: HTMLButtonElement[] = Array.from(root.querySelectorAll<HTMLButtonElement>('button.hero-skill'));
        return <HTMLButtonElement>buttons.find((button: HTMLButtonElement): boolean => button.textContent?.trim().startsWith(letter) === true);
    }

    /**
     * Entrées du menu de niveaux ouvert.
     * @returns {HTMLButtonElement[]} Entrées, dans l'ordre d'affichage.
     */
    function menuItems(): HTMLButtonElement[] {
        return Array.from(document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button'));
    }

    beforeEach((): void => {
        localStorage.removeItem(CITIZENS_LIST_DISPLAY_MODE_KEY);
    });

    afterEach((): void => {
        localStorage.removeItem(CITIZENS_LIST_DISPLAY_MODE_KEY);
    });

    it('regroupe les cinq groupes dans une seule colonne en mode compact, chacun avec son bouton', async (): Promise<void> => {
        const root: HTMLElement = await renderList();

        expect(root.querySelector('th .hero-skill-letter')).toBeNull();
        expect(root.querySelector('.hero-skills-band')?.querySelectorAll('button.hero-skill').length).toBe(5);
    });

    it('donne une colonne à chaque groupe en mode colonnes', async (): Promise<void> => {
        localStorage.setItem(CITIZENS_LIST_DISPLAY_MODE_KEY, 'columns');
        const root: HTMLElement = await renderList();

        const headers: (string | undefined)[] = Array.from(root.querySelectorAll('th .hero-skill-letter'))
            .map((header: Element): string | undefined => header.textContent?.trim());

        expect(headers).toEqual(['S', 'U', 'P', 'E', 'R']);
        expect(root.querySelector('.hero-skills-band')).toBeNull();
    });

    it('titre la colonne des coffres avec l\'icône des cartons du jeu', async (): Promise<void> => {
        localStorage.setItem(CITIZENS_LIST_DISPLAY_MODE_KEY, 'columns');
        const root: HTMLElement = await renderList();

        const header: HTMLImageElement | null = root.querySelector('th.mat-column-coffre img');

        expect(header?.getAttribute('src')?.endsWith('item/item_home_box.gif')).toBe(true);
    });

    it('sac : emplacements selon le SUPER Endurant (Maître : 4 + 3)', async (): Promise<void> => {
        await renderList();

        const bag: ListElementAddRemoveComponent | undefined = fixture.debugElement.queryAll(By.directive(ListElementAddRemoveComponent))
            .map((element: DebugElement): ListElementAddRemoveComponent => element.componentInstance as ListElementAddRemoveComponent)
            .find((list: ListElementAddRemoveComponent): boolean => list.label() === 'Sac');
        expect(bag?.capacity()).toBe(7);
        expect(bag?.capacityUncertain()).toBe(false);
    });

    it('affiche la lettre et le niveau, « ? » si inconnu', async (): Promise<void> => {
        const root: HTMLElement = await renderList();

        expect(levelButton(root, 'S').textContent?.replace(/\s/g, '')).toBe('S1');
        expect(levelButton(root, 'U').textContent?.replace(/\s/g, '')).toBe('U?');
    });

    it('propose « ? » et les niveaux 1 à 4 à un héros, le niveau courant désactivé', async (): Promise<void> => {
        const root: HTMLElement = await renderList();

        levelButton(root, 'R').click();
        fixture.detectChanges();

        const items: HTMLButtonElement[] = menuItems();
        expect(items.map((item: HTMLButtonElement): string | undefined => item.textContent?.trim()))
            .toEqual(['? – Inconnu', '1 – Débutant', '2 – Apprenti', '3 – Expert', '4 – Maître']);
        expect(items.map((item: HTMLButtonElement): boolean => item.disabled))
            .toEqual([false, false, true, false, false]);
    });

    it('affiche 0 pour un habitant, sans permettre de le changer', async (): Promise<void> => {
        const root: HTMLElement = await renderList(JobEnum.CITIZEN);

        const button: HTMLButtonElement = levelButton(root, 'R');
        expect(button.textContent?.replace(/\s/g, '')).toBe('R0');
        expect(button.disabled).toBe(true);
    });

    it('enregistre le niveau choisi et met la cellule à jour', async (): Promise<void> => {
        const root: HTMLElement = await renderList();
        const httpMock: HttpTestingController = TestBed.inject(HttpTestingController);

        levelButton(root, 'R').click();
        fixture.detectChanges();
        menuItems()[3].click();

        const request: TestRequest = httpMock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/user/42/heroSkills'));
        expect(JSON.parse(<string>request.request.body)).toEqual({ s: 1, u: null, p: null, e: 4, r: 3 });
        request.flush(null);

        expect(levelButton(root, 'R').textContent?.replace(/\s/g, '')).toBe('R3');
    });
});

describe('CitizensListComponent - lien profond (?citizen=)', (): void => {
    let component: CitizensListComponent;
    let fixture: ComponentFixture<CitizensListComponent>;

    function makeCitizen(id: number, name: string, is_dead: boolean = false): Citizen {
        const citizen: Citizen = new Citizen();
        citizen.id = id;
        citizen.name = name;
        citizen.is_dead = is_dead;
        citizen.daily_actions = [];
        return citizen;
    }

    function filteredIds(): number[] {
        return component['citizen_list'].filteredData.map((citizen: Citizen): number => citizen.id);
    }

    beforeEach(async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [CitizensListComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([])]
        }).compileComponents();

        const info: CitizenInfo = new CitizenInfo();
        info.citizens = [makeCitizen(1, 'Alice'), makeCitizen(2, 'Bob'), makeCitizen(3, 'Carole', true)];
        vi.spyOn(TestBed.inject(TownService), 'getCitizens').mockReturnValue(of(info));
        fixture = TestBed.createComponent(CitizensListComponent);
        component = fixture.componentInstance;
        // Sans rendu : le tableau et ses cellules différées (IntersectionObserver) n'existent pas
        // sous jsdom. ngOnInit suffit à brancher filtres, lien profond et chargement.
        component.ngOnInit();
    });

    it('highlights the requested citizen, lifting a filter that hides it', async (): Promise<void> => {
        component['filter_store'].setNames([component['citizen_list'].data[0].id]);
        component['applyCitizenFilters']();
        expect(filteredIds()).toEqual([1]);

        await TestBed.inject(Router).navigateByUrl('/?citizen=2');

        expect(component['targeted_citizen_id']()).toBe(2);
        expect(filteredIds()).toEqual([1, 2]);
    });

    it('highlights a dead citizen too', async (): Promise<void> => {
        await TestBed.inject(Router).navigateByUrl('/?citizen=3');

        expect(component['targeted_citizen_id']()).toBe(3);
    });

    it('ignores a citizen who is not in the town', async (): Promise<void> => {
        await TestBed.inject(Router).navigateByUrl('/?citizen=99');

        expect(component['targeted_citizen_id']()).toBeNull();
    });
});

describe('CitizensListComponent — actions selon les chantiers construits', (): void => {
    /**
     * Crée le composant avec les chantiers construits donnés.
     * @param {ReadonlySet<string> | null} built Uids construits (nul = inconnu).
     * @param {Citizen[]} [citizens] Citoyens vivants chargés.
     * @returns {string[]} Clés des actions quotidiennes affichées.
     */
    async function displayedActions(built: ReadonlySet<string> | null, citizens: Citizen[] = []): Promise<string[]> {
        await TestBed.configureTestingModule({
            imports: [CitizensListComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([]),
                { provide: BuiltBuildingsService, useValue: { builtUids: (): Observable<ReadonlySet<string> | null> => of(built) } }
            ]
        }).compileComponents();
        type ActionsTestable = { citizen_list: { data: Citizen[] }; buildValueOptions(): void; daily_action_keys: () => DailyActionEnum[] };
        const instance: ActionsTestable = TestBed.createComponent(CitizensListComponent).componentInstance as unknown as ActionsTestable;
        instance.citizen_list.data = citizens;
        instance.buildValueOptions();
        return instance.daily_action_keys().map((action: DailyActionEnum): string => action.key);
    }

    it('masque les actions dont le chantier n\'est pas construit', async (): Promise<void> => {
        expect(await displayedActions(new Set<string>(['small_gallery_#00']))).toEqual(['home_clean', 'home_scavenge', 'item_dice', 'item_cards', 'item_soccer']);
    });

    it('n\'affiche que les actions sans chantier si les chantiers sont inconnus', async (): Promise<void> => {
        expect(await displayedActions(null)).toEqual(['home_clean', 'item_dice', 'item_cards', 'item_soccer']);
    });

    it('affiche la sieste dès qu\'un citoyen a un Coin sieste', async (): Promise<void> => {
        const without_rest: Citizen = new Citizen();
        const with_rest: Citizen = new Citizen();
        with_rest.home = Object.assign(new Home(), { content: [{ element: HomeEnum.REST_LEVEL, value: 1 }] });

        expect(await displayedActions(null, [without_rest, with_rest])).toEqual(['home_clean', 'home_rest', 'item_dice', 'item_cards', 'item_soccer']);
    });

    describe('bain', (): void => {
        type BathTestable = {
            daily_action_keys: () => DailyActionEnum[];
            daily_action_columns: () => DailyActionEnum[];
            status_lists: () => { list: StatusEnum[] }[];
        };

        /**
         * Crée le composant avec les chantiers construits donnés.
         * @param {ReadonlySet<string> | null} built Uids construits (nul = inconnu).
         * @returns {BathTestable} Composant.
         */
        async function create(built: ReadonlySet<string> | null): Promise<BathTestable> {
            await TestBed.configureTestingModule({
                imports: [CitizensListComponent],
                providers: [
                    provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([]),
                    { provide: BuiltBuildingsService, useValue: { builtUids: (): Observable<ReadonlySet<string> | null> => of(built) } }
                ]
            }).compileComponents();
            return TestBed.createComponent(CitizensListComponent).componentInstance as unknown as BathTestable;
        }

        it('n\'a plus de colonne bain, mais garde le bain pour les filtres et le tri', async (): Promise<void> => {
            const instance: BathTestable = await create(new Set<string>(['small_pool_#00']));

            expect(instance.daily_action_keys()).toContain(DailyActionEnum.HOME_POOL);
            expect(instance.daily_action_columns()).not.toContain(DailyActionEnum.HOME_POOL);
        });

        it('propose good_smell dans les états seulement si le bassin est construit', async (): Promise<void> => {
            expect((await create(new Set<string>(['small_pool_#00']))).status_lists()[0].list).toContain(GOOD_SMELL_STATUS);
            TestBed.resetTestingModule();
            expect((await create(null)).status_lists()[0].list).not.toContain(GOOD_SMELL_STATUS);
        });
    });
});
