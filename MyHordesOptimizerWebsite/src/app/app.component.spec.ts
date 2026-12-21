import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ANIMATION_MODULE_TYPE, ChangeDetectionStrategy, Component, input, InputSignal, output, OutputEmitterRef, PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSidenavContainer } from '@angular/material/sidenav';
import { provideRouter } from '@angular/router';
import moment from 'moment';
import { BehaviorSubject } from 'rxjs';

import { environment } from '../environments/environment';
import { ApiAvailabilityService } from './_core/services/api-availability.service';
import { LoadingOverlayService } from './_core/services/loading-overlay.service';
import { ThemeFamily, ThemeService } from './_core/services/theme.service';
import { AppComponent } from './app.component';
import { HeaderComponent } from './structure/header/header.component';
import { MenuComponent } from './structure/menu/menu.component';

/** Remplace mho-header : évite de tirer AdminService/HeaderService/AuthenticationService réels. */
@Component({ selector: 'mho-header', template: '', changeDetection: ChangeDetectionStrategy.OnPush,
             standalone: true })
class HeaderStubComponent {
    public readonly changeSidenavStatus: OutputEmitterRef<void> = output();
}

/** Remplace mho-menu : évite AdminService/TownContextService/ChartsThemingService réels. */
@Component({ selector: 'mho-menu', template: '', changeDetection: ChangeDetectionStrategy.OnPush,
             standalone: true })
class MenuStubComponent {
    public readonly sidenavContainer: InputSignal<MatSidenavContainer> = input.required();
}

describe('AppComponent', (): void => {
    let fixture: ComponentFixture<AppComponent>;
    let breakpointObserver: BreakpointObserver;
    let original_locale: string;

    beforeEach(async (): Promise<void> => {
        // Le composant règle la langue globale de moment sur LOCALE_ID : rétablie après chaque test, sinon elle fuit vers
        // les fichiers suivants (Vitest non isolé), dont les libellés attendus changent de langue.
        original_locale = moment.locale();
        await TestBed.configureTestingModule({
            imports: [AppComponent],
            providers: [provideRouter([]), provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' }]
        })
            .overrideComponent(AppComponent, {
                remove: { imports: [HeaderComponent, MenuComponent] },
                add: { imports: [HeaderStubComponent, MenuStubComponent] }
            })
            .compileComponents();

        breakpointObserver = TestBed.inject(BreakpointObserver);
        vi.useFakeTimers();
    });

    afterEach((): void => {
        vi.useRealTimers();
        moment.locale(original_locale);
    });

    function create(is_gt_xs: boolean = true): void {
        vi.spyOn(breakpointObserver, 'isMatched').mockReturnValue(is_gt_xs);
        fixture = TestBed.createComponent(AppComponent);
    }

    it('shows the router outlet once getMe() resolves (no external app id in test environment)', (): void => {
        create();
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
    });

    it('renders the sidenav in "side" mode when the gt-xs breakpoint matches', (): void => {
        create(true);
        fixture.detectChanges();

        const sidenav: HTMLElement = fixture.nativeElement.querySelector('mat-sidenav');
        expect(sidenav.classList).toContain('mat-drawer-side');
    });

    it('renders the sidenav in "over" mode when the gt-xs breakpoint does not match', (): void => {
        create(false);
        fixture.detectChanges();

        const sidenav: HTMLElement = fixture.nativeElement.querySelector('mat-sidenav');
        expect(sidenav.classList).toContain('mat-drawer-over');
    });

    it('switches the sidenav mode when the gt-xs breakpoint is crossed', (): void => {
        const states: BehaviorSubject<BreakpointState> = new BehaviorSubject<BreakpointState>({ matches: true, breakpoints: {} });
        vi.spyOn(breakpointObserver, 'observe').mockReturnValue(states);
        create(true);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('mat-sidenav').classList).toContain('mat-drawer-side');

        states.next({ matches: false, breakpoints: {} });
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('mat-sidenav').classList).toContain('mat-drawer-over');
    });

    it('shows the loading overlay once LoadingOverlayService reports loading past the debounce delay', async (): Promise<void> => {
        create();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.mho-loading')).toBeNull();

        TestBed.inject(LoadingOverlayService).setLoading(true);
        await vi.advanceTimersByTimeAsync(200);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.mho-loading')).not.toBeNull();

        TestBed.inject(LoadingOverlayService).setLoading(false);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.mho-loading')).toBeNull();
    });

    it('shows the unavailability banner only while the API is unavailable', (): void => {
        create();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();

        TestBed.inject(ApiAvailabilityService).reportFailure((): void => { });
        TestBed.inject(HttpTestingController).expectOne(`${environment.api_url}/health`).flush('', { status: 503, statusText: 'KO' });
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    });
});

describe('AppComponent (décor saisonnier)', (): void => {
    let original_locale: string;

    /**
     * Rend l'application sur la plateforme donnée, avec le thème de Noël choisi.
     * @param {string} platform `browser` ou `server` (prérendu).
     * @returns {HTMLElement} Élément racine rendu.
     */
    async function renderWithNoel(platform: string): Promise<HTMLElement> {
        await TestBed.configureTestingModule({
            imports: [AppComponent],
            providers: [
                provideRouter([]), provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: PLATFORM_ID, useValue: platform },
                { provide: ThemeService, useValue: { family: signal<ThemeFamily>('noel') } }
            ]
        })
            .overrideComponent(AppComponent, {
                remove: { imports: [HeaderComponent, MenuComponent] },
                add: { imports: [HeaderStubComponent, MenuStubComponent] }
            })
            .compileComponents();
        const fixture: ComponentFixture<AppComponent> = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        return fixture.nativeElement;
    }

    beforeEach((): void => {
        original_locale = moment.locale();
    });

    afterEach((): void => {
        moment.locale(original_locale);
    });

    it('shows the seasonal decor in the browser', async (): Promise<void> => {
        expect((await renderWithNoel('browser')).querySelector('.lightrope')).not.toBeNull();
    });

    it('leaves it out of prerendered pages, whose season is the build date', async (): Promise<void> => {
        expect((await renderWithNoel('server')).querySelector('.lightrope')).toBeNull();
    });
});
