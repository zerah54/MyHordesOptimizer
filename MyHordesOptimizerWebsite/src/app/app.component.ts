import { BreakpointObserver } from '@angular/cdk/layout';
import { CommonModule, isPlatformBrowser, NgOptimizedImage } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    LOCALE_ID,
    OnInit,
    PLATFORM_ID,
    Signal,
    signal,
    viewChild,
    WritableSignal
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSidenavContainer, MatSidenavModule } from '@angular/material/sidenav';
import { Event, NavigationCancel, NavigationEnd, NavigationSkipped, NavigationStart, Router, RouterOutlet } from '@angular/router';
import moment from 'moment';
import { filter } from 'rxjs';

import { BREAKPOINTS } from './_abstract_model/const';
import { AuthenticationService } from './_abstract_model/services/authentication.service';
import { Imports } from './_abstract_model/types/_types';
import { LoadingOverlayService } from './_core/services/loading-overlay.service';
import { ThemeFamily, ThemeService } from './_core/services/theme.service';
import { ApiUnavailableBannerComponent } from './structure/api-unavailable-banner/api-unavailable-banner.component';
import { HeaderComponent } from './structure/header/header.component';
import { MenuComponent } from './structure/menu/menu.component';

const angular_common: Imports = [CommonModule, NgOptimizedImage, RouterOutlet];
const components: Imports = [ApiUnavailableBannerComponent, HeaderComponent, MenuComponent];
const pipes: Imports = [];
const material_modules: Imports = [MatCardModule, MatProgressSpinnerModule, MatSidenavModule];

@Component({
    selector: 'mho-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    host: {
        '(window:resize)': 'onResize()'
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class AppComponent implements OnInit {
    private router: Router = inject(Router);
    private breakpoint_observer: BreakpointObserver = inject(BreakpointObserver);
    private locale_id: string = inject(LOCALE_ID);


    private readonly sidenav_container: Signal<MatSidenavContainer> = viewChild.required<MatSidenavContainer>('sidenavContainer');

    protected readonly is_gt_xs: WritableSignal<boolean> = signal(this.breakpoint_observer.isMatched(BREAKPOINTS['gt-xs']));
    private loading_service: LoadingOverlayService = inject(LoadingOverlayService);
    protected readonly is_loading: Signal<boolean> = toSignal(this.loading_service.is_loading_obs, { initialValue: false });
    protected readonly ready: WritableSignal<boolean> = signal(false);
    /** Injecté ici pour que le thème soit posé sur <html> dès le démarrage de l'application. */
    private readonly theme_service: ThemeService = inject(ThemeService);
    private readonly is_browser: boolean = isPlatformBrowser(inject(PLATFORM_ID));
    /** Seuls les décors saisonniers du gabarit (guirlande, araignée, fantôme) en dépendent. */
    /** Décor saisonnier ; aucun au prérendu, la saison étant celle du jour d'affichage. */
    protected readonly decor: Signal<ThemeFamily | null> = computed((): ThemeFamily | null => this.is_browser ? this.theme_service.family() : null);

    private authentication_api: AuthenticationService = inject(AuthenticationService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);

    /** Migré depuis `@HostListener('window:resize')` vers `host: {}` (voir décorateur ci-dessus). */
    protected onResize(): void {
        this.is_gt_xs.set(this.breakpoint_observer.isMatched(BREAKPOINTS['gt-xs']));
    }

    public constructor() {
        moment.locale(this.locale_id);
    }

    public ngOnInit(): void {

        this.router.events.subscribe(() => {
            if (!this.is_gt_xs()) {
                this.sidenav_container().close();
            }
        });

        this.loaderOnRouting();

        this.authentication_api.getMe()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: () => {
                    this.ready.set(true);
                },
                error: () => {
                    this.ready.set(true);
                },
                complete: () => {
                    this.ready.set(true);
                }
            });
    }

    private loaderOnRouting(): void {
        this.router.events
            .pipe(filter((event: Event) => event instanceof NavigationStart || event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationSkipped), takeUntilDestroyed(this.destroy_ref))
            .subscribe((event: Event) => {
                this.loading_service.setLoading(event instanceof NavigationStart);
            });
    }
}
