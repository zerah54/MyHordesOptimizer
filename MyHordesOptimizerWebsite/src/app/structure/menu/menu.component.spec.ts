import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSidenavContainer } from '@angular/material/sidenav';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { AdminService } from '../../_abstract_model/services/admin.service';
import { ThemeService } from '../../_core/services/theme.service';
import { TownContextService } from '../../_core/services/town-context.service';
import { setTown, setUser } from '../../_core/utilities/localstorage.util';
import { MenuComponent } from './menu.component';

interface SidenavLink {
    label: string;
    icon?: string;
    path?: string;
    townSuffix?: string;
    isTownRoot?: boolean;
    returnHome?: boolean;
    heading?: boolean;
    children?: SidenavLink[];
    displayed: boolean;
    authorized: () => boolean;
    expanded?: boolean;
    spoil: boolean;
}

interface Theme {
    label: string;
    class: string;
}

interface TestableComponent {
    selected_theme: {
        (): Theme | undefined;
    };
    site_language: {
        code: string;
        label: string;
        default?: boolean;
    } | undefined;
    routes: SidenavLink[];
    sidenavContainer: {
        set(value: MatSidenavContainer): void;
    };
    ngOnInit(): void;
    changeTheme(theme: Theme): void;
    changeLanguage(language: {
        code: string;
        label: string;
    }): void;
    toggleDisplayChildren(route: SidenavLink): void;
    resolvePath(route: SidenavLink): string | undefined;
    resolveLabel(route: SidenavLink): string;
    reloadPage(): void;
    openGroupOfCurrentRoute(): void;
}

describe('MenuComponent', (): void => {
    let component: MenuComponent;
    let fixture: ComponentFixture<MenuComponent>;
    let testable: TestableComponent;
    let townContext: TownContextService;

    beforeEach(async (): Promise<void> => {
        localStorage.clear();
        setUser(null);
        setTown(null);
        // `changeTheme`/`changeLanguage`/`resizeSidenav` planifient un `setTimeout` : avec un timer réel,
        // le callback peut s'exécuter après le teardown Jasmine (spies restaurés) et déclencher un vrai
        // rechargement de page pendant un AUTRE test. Horloge falsifiée pour rester synchrone.
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [MenuComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([])]
        }).compileComponents();

        fixture = TestBed.createComponent(MenuComponent);
        component = fixture.componentInstance;
        testable = component as unknown as TestableComponent;
        testable.sidenavContainer.set({ autosize: false } as unknown as MatSidenavContainer);
        townContext = TestBed.inject(TownContextService);
        vi.spyOn(TestBed.inject(AdminService), 'checkIsAdmin').mockReturnValue(of(false));
        // `changeTheme`/`changeLanguage` planifient `this.document.location.reload()` : `location.reload`
        // n'est ni espionnable ni redéfinissable sous Chrome Headless (voir header.component.spec.ts).
        vi.spyOn(testable, 'reloadPage' as never);
    });

    afterEach((): void => {
        vi.advanceTimersByTime(1);
        vi.useRealTimers();
        localStorage.clear();
        setUser(null);
        setTown(null);
    });

    describe('changeTheme', (): void => {
        it('sets the selected theme and persists the choice, without reloading the page', (): void => {
            const theme: Theme = { label: 'Rose', class: 'pink' };

            testable.changeTheme(theme);
            vi.advanceTimersByTime(1);

            // L'entrée cochée est celle de la liste du menu, pas l'objet passé : on compare la famille.
            expect(testable.selected_theme()?.class).toBe('pink');
            expect(localStorage.getItem('theme')).toBe('pink');
            // Les couleurs basculent par `color-scheme` / `light-dark()` : plus de rechargement.
            expect(testable.reloadPage).not.toHaveBeenCalled();
        });
    });

    describe('pumpkin', (): void => {
        it('is shown when "Par défaut" resolves to the Halloween theme', (): void => {
            vi.setSystemTime(new Date(2026, 9, 29));
            TestBed.inject(ThemeService).setPreference('auto');

            fixture.detectChanges();

            expect((fixture.nativeElement as HTMLElement).querySelector('.pumpkin')).not.toBeNull();
        });
    });

    describe('largeur réglable', (): void => {
        /** Évènement de pointeur à l'abscisse donnée (jsdom ne connaît pas PointerEvent). */
        function pointer(type: string, client_x: number): MouseEvent {
            const event: MouseEvent = new MouseEvent(type, { clientX: client_x, bubbles: true });
            Object.defineProperty(event, 'pointerId', { value: 1 });
            return event;
        }

        /** Volet du menu. */
        function menu(): HTMLElement {
            return (fixture.nativeElement as HTMLElement).querySelector('.app-menu') as HTMLElement;
        }

        it('garde 248 px par défaut', (): void => {
            fixture.detectChanges();

            expect(menu().style.width).toBe('248px');
        });

        it('restaure la largeur enregistrée et ignore une valeur hors bornes', (): void => {
            localStorage.setItem('MENU_WIDTH', '320');
            const restored: ComponentFixture<MenuComponent> = TestBed.createComponent(MenuComponent);
            restored.componentRef.setInput('sidenavContainer', { autosize: false } as unknown as MatSidenavContainer);
            restored.detectChanges();
            expect((restored.nativeElement as HTMLElement).querySelector<HTMLElement>('.app-menu')?.style.width).toBe('320px');

            localStorage.setItem('MENU_WIDTH', '5000');
            const invalid: ComponentFixture<MenuComponent> = TestBed.createComponent(MenuComponent);
            invalid.componentRef.setInput('sidenavContainer', { autosize: false } as unknown as MatSidenavContainer);
            invalid.detectChanges();
            expect((invalid.nativeElement as HTMLElement).querySelector<HTMLElement>('.app-menu')?.style.width).toBe('248px');
        });

        it('s\'élargit en tirant la poignée vers la droite et n\'enregistre qu\'au lâcher', (): void => {
            fixture.detectChanges();
            const handle: HTMLElement = (fixture.nativeElement as HTMLElement).querySelector('.menu-resizer') as HTMLElement;

            handle.dispatchEvent(pointer('pointerdown', 100));
            handle.dispatchEvent(pointer('pointermove', 160));
            fixture.detectChanges();
            expect(menu().style.width).toBe('308px');
            expect(localStorage.getItem('MENU_WIDTH')).toBeNull();

            handle.dispatchEvent(pointer('pointerup', 160));
            expect(localStorage.getItem('MENU_WIDTH')).toBe('308');
        });

        it('ne descend pas sous 220 px, la largeur de la citrouille d\'Halloween', (): void => {
            fixture.detectChanges();
            const handle: HTMLElement = (fixture.nativeElement as HTMLElement).querySelector('.menu-resizer') as HTMLElement;

            handle.dispatchEvent(pointer('pointerdown', 300));
            handle.dispatchEvent(pointer('pointermove', 0));
            fixture.detectChanges();

            expect(menu().style.width).toBe('220px');
        });
    });

    describe('changeLanguage', (): void => {
        it('sets the selected language and persists the choice', (): void => {
            const language: {
                code: string;
                label: string;
            } = { code: 'de', label: 'Deutsch' };

            testable.changeLanguage(language);
            vi.advanceTimersByTime(1);

            expect(testable.site_language).toBe(language as never);
            expect(localStorage.getItem('mho-locale')).toBe('de');
            expect(testable.reloadPage).toHaveBeenCalled();
        });
    });

    describe('toggleDisplayChildren', (): void => {
        it('propagates the expanded state to displayed children, collapsing their own children', (): void => {
            const grandchild: SidenavLink = { label: 'gc', displayed: true, expanded: true, authorized: (): boolean => true, spoil: false };
            const child: SidenavLink = {
                label: 'c', displayed: true, expanded: false, authorized: (): boolean => true, spoil: false,
                children: [grandchild]
            };
            const route: SidenavLink = { label: 'r', displayed: true, expanded: true, authorized: (): boolean => true, spoil: false, children: [child] };

            testable.toggleDisplayChildren(route);
            vi.advanceTimersByTime(1);

            expect(child.displayed).toBe(true);
            expect(grandchild.displayed).toBe(false);
            expect(grandchild.expanded).toBe(false);
        });

        it('réaffiche les pages des intertitres quand on rouvre la rubrique', (): void => {
            const page: SidenavLink = { label: 'Carte', path: 'map', displayed: true, authorized: (): boolean => true, spoil: false };
            const heading: SidenavLink = {
                label: 'Ville', heading: true, displayed: true, expanded: true, authorized: (): boolean => true, spoil: false, children: [page]
            };
            const route: SidenavLink = { label: 'Ma ville', displayed: true, expanded: true, authorized: (): boolean => true, spoil: false, children: [heading] };

            route.expanded = false;
            testable.toggleDisplayChildren(route);
            expect(page.displayed).toBe(false);
            route.expanded = true;
            testable.toggleDisplayChildren(route);

            expect(heading.expanded).toBe(true);
            expect(page.displayed).toBe(true);
        });

        it('does nothing when the route has no children', (): void => {
            const route: SidenavLink = { label: 'r', displayed: true, authorized: (): boolean => true, spoil: false, children: [] };

            expect((): void => testable.toggleDisplayChildren(route)).not.toThrow();
        });
    });

    describe('icônes des entrées', (): void => {
        it('affiche l\'icône d\'une entrée qui en a une, à sa taille native, et rien pour les autres', (): void => {
            testable.routes = [
                { label: 'Banque', icon: 'icons/bank.gif', path: 'bank', displayed: true, authorized: (): boolean => true, spoil: false },
                { label: 'Carte', path: 'map', displayed: true, authorized: (): boolean => true, spoil: false }
            ];
            fixture.detectChanges();

            const images: HTMLImageElement[] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('mat-list img'));
            expect(images.length).toBe(1);
            expect(images[0].getAttribute('src')).toBe(`${HORDES_IMG_REPO}icons/bank.gif`);
            expect(images[0].getAttribute('alt')).toBe('');
            expect(images[0].hasAttribute('width')).toBe(false);
            expect(images[0].hasAttribute('height')).toBe(false);
        });
    });

    describe('intertitres et alignement', (): void => {
        /** Rubrique « Ma ville » dépliée, avec un intertitre « Ville » contenant une page. */
        function townWithHeading(heading_authorized: boolean = true): SidenavLink[] {
            return [{
                label: 'Ma ville', displayed: true, expanded: true, authorized: (): boolean => true, spoil: false, children: [{
                    label: 'Ville', heading: true, displayed: true, expanded: true, authorized: (): boolean => heading_authorized, spoil: false,
                    children: [{ label: 'Carte', path: 'map', displayed: true, authorized: (): boolean => true, spoil: false }]
                }]
            }];
        }

        it('rend un intertitre comme un texte non cliquable', (): void => {
            testable.routes = townWithHeading();
            fixture.detectChanges();
            const element: HTMLElement = fixture.nativeElement as HTMLElement;
            const heading: HTMLElement | null = element.querySelector('.menu-heading');

            expect(heading?.textContent?.trim()).toBe('Ville');
            expect(heading?.closest('a')).toBeNull();
            expect(heading?.getAttribute('role')).toBe('heading');
            expect(heading?.getAttribute('aria-level')).toBe('3');
            expect(Array.from(element.querySelectorAll('a')).some((link: HTMLAnchorElement): boolean => link.textContent?.includes('Carte') === true)).toBe(true);
        });

        it('n\'affiche pas un intertitre dont aucune page n\'est autorisée', (): void => {
            testable.routes = townWithHeading(false);
            fixture.detectChanges();

            expect((fixture.nativeElement as HTMLElement).querySelector('.menu-heading')).toBeNull();
        });

        it('place le chevron avant l\'icône', (): void => {
            testable.routes = townWithHeading();
            fixture.detectChanges();
            const group: HTMLElement | null = (fixture.nativeElement as HTMLElement).querySelector('a.mat-mdc-list-item .menu-link');

            expect(group?.firstElementChild?.matches('.chevron-slot')).toBe(true);
            expect(group?.querySelector('.chevron-slot > mat-icon.chevron')).not.toBeNull();
        });

        it('réserve la place du chevron sur les entrées sans enfants', (): void => {
            testable.routes = [{ label: 'Carte', path: 'map', displayed: true, authorized: (): boolean => true, spoil: false }];
            fixture.detectChanges();
            const link: HTMLElement | null = (fixture.nativeElement as HTMLElement).querySelector('a.mat-mdc-list-item .menu-link');

            expect(link?.firstElementChild?.matches('.chevron-slot')).toBe(true);
            expect(link?.querySelector('mat-icon')).toBeNull();
        });

        it('réserve la colonne d\'icône même sans icône', (): void => {
            testable.routes = [
                { label: 'Banque', icon: 'icons/bank.gif', path: 'bank', displayed: true, authorized: (): boolean => true, spoil: false },
                { label: 'Carte', path: 'map', displayed: true, authorized: (): boolean => true, spoil: false }
            ];
            fixture.detectChanges();
            const links: HTMLElement[] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a.mat-mdc-list-item'));

            expect(links.map((link: HTMLElement): number => link.querySelectorAll('.icon-slot').length)).toEqual([1, 1]);
            const image: HTMLImageElement | null = links[0].querySelector('.icon-slot > img');
            expect(image).not.toBeNull();
            expect(image?.hasAttribute('width')).toBe(false);
            expect(image?.hasAttribute('height')).toBe(false);
        });

        it('n\'affiche une infobulle que sur un libellé tronqué', (): void => {
            testable.routes = [
                { label: 'Carte', path: 'map', displayed: true, authorized: (): boolean => true, spoil: false },
                { label: 'Simulateur de débordement', path: 'overflow', displayed: true, authorized: (): boolean => true, spoil: false }
            ];
            fixture.detectChanges();
            const [short, long]: HTMLElement[] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.label'));
            Object.defineProperty(long, 'scrollWidth', { value: 190 });
            Object.defineProperty(long, 'clientWidth', { value: 176 });

            short.dispatchEvent(new MouseEvent('mouseenter'));
            long.dispatchEvent(new MouseEvent('mouseenter'));

            expect(short.title).toBe('');
            expect(long.title).toBe('Simulateur de débordement');
        });

        it('ouvre « Ma ville » sur une navigation directe vers une page sous intertitre', (): void => {
            const page: SidenavLink = { label: 'Chantiers', path: 'my-town/buildings', displayed: false, authorized: (): boolean => true, spoil: false };
            const heading: SidenavLink = {
                label: 'Organisation', heading: true, displayed: false, expanded: false, authorized: (): boolean => true, spoil: false, children: [page]
            };
            const root: SidenavLink = { label: 'Ma ville', displayed: true, expanded: false, authorized: (): boolean => true, spoil: false, children: [heading] };
            testable.routes = [root];
            vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/my-town/buildings');

            testable.openGroupOfCurrentRoute();

            expect(root.expanded).toBe(true);
            expect(heading.displayed).toBe(true);
            expect(page.displayed).toBe(true);
        });
    });

    describe('resolvePath', (): void => {
        it('returns the town-relative path for a townSuffix route, prefixed by "my-town" outside observer mode', (): void => {
            vi.spyOn(townContext, 'observedTown').mockReturnValue(null);
            const route: SidenavLink = { label: 'Banque', townSuffix: 'bank', displayed: true, authorized: (): boolean => true, spoil: false };

            expect(testable.resolvePath(route)).toBe('my-town/bank');
        });

        it('returns the plain path for a route with no townSuffix/returnHome', (): void => {
            const route: SidenavLink = { label: 'Camping', path: 'tools/camping', displayed: true, authorized: (): boolean => true, spoil: false };

            expect(testable.resolvePath(route)).toBe('tools/camping');
        });
    });

    describe('resolveLabel', (): void => {
        it('returns the plain label when not observing a town', (): void => {
            vi.spyOn(townContext, 'isReadonly').mockReturnValue(false);
            const route: SidenavLink = { label: 'Ma ville', isTownRoot: true, displayed: true, authorized: (): boolean => true, spoil: false };

            expect(testable.resolveLabel(route)).toBe('Ma ville');
        });

        it('returns the observed town name when in observer mode for the town-root route', (): void => {
            vi.spyOn(townContext, 'isReadonly').mockReturnValue(true);
            vi.spyOn(townContext, 'observedTownName').mockReturnValue('Ville-Test');
            const route: SidenavLink = { label: 'Ma ville', isTownRoot: true, displayed: true, authorized: (): boolean => true, spoil: false };

            expect(testable.resolveLabel(route)).toBe('Ville-Test');
        });
    });
});
