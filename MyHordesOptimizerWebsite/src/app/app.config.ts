import { isPlatformBrowser } from '@angular/common';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import {
    ApplicationConfig,
    ErrorHandler,
    importProvidersFrom,
    inject,
    LOCALE_ID,
    PLATFORM_ID,
    provideAppInitializer,
    provideZonelessChangeDetection,
} from '@angular/core';
import { MAT_ICON_DEFAULT_OPTIONS, MatIconDefaultOptions } from '@angular/material/icon';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { provideMomentDateAdapter } from '@angular/material-moment-adapter';
import { BrowserModule } from '@angular/platform-browser';
import { NavigationError, provideRouter, Router, RouteReuseStrategy, TitleStrategy, withNavigationErrorHandler, withRouterConfig } from '@angular/router';
import * as Sentry from '@sentry/angular';
import { initializeApp } from 'firebase/app';

import { environment } from '../environments/environment';
import { Modules } from './_abstract_model/types/_types';
import { MhoPaginatorIntl } from './_core/intl/mho-paginator.intl';
import { AnalyticsService } from './_core/services/analytics.service';
import { AppVersionService } from './_core/services/app-version.service';
import { errorInterceptor } from './_core/services/errors-interceptor.service';
import { headersInterceptor } from './_core/services/headers-interceptor.service';
import { loadingInterceptor } from './_core/services/loading-interceptor.service';
import { MapThemeStateService } from './_core/services/map-theme-state.service';
import { MhoErrorHandler } from './_core/services/mho-error-handler';
import { ReloadableRouteReuseStrategy } from './_core/services/page-reload.service';
import { SeoTitleStrategy } from './_core/services/seo-title-strategy';
import { ROUTES, ROUTES_OPTIONS } from './routes';

const angular_modules: Modules = [BrowserModule];

export const appConfig: ApplicationConfig = {
    providers: [
        provideZonelessChangeDetection(),
        provideRouter(
            ROUTES,
            withRouterConfig(ROUTES_OPTIONS),
            withNavigationErrorHandler((e: NavigationError): void => {
                if (AppVersionService.isChunkLoadError(e.error)) {
                    inject(AppVersionService).notifyUpdate();
                }
            }),
        ),
        // Réutilisation des routes par défaut, sauf rechargement demandé de la page (PageReloadService)
        { provide: RouteReuseStrategy, useExisting: ReloadableRouteReuseStrategy },
        { provide: TitleStrategy, useClass: SeoTitleStrategy },
        importProvidersFrom(...angular_modules),
        provideHttpClient(withXhr(), withInterceptors([headersInterceptor, loadingInterceptor, errorInterceptor])),
        provideMomentDateAdapter(),
        {
            provide: LOCALE_ID,
            useFactory: (): string | null => localStorage.getItem('mho-locale') || 'fr'
        },
        provideAppInitializer(() => {inject(Sentry.TraceService);}),
        // Ni suivi, ni thème de carte, ni détection de version pendant le prérendu.
        provideAppInitializer((): Promise<void> | void => {
            if (!isPlatformBrowser(inject(PLATFORM_ID))) {
                return;
            }
            inject(MapThemeStateService);
            inject(AppVersionService).init();
            return inject(AnalyticsService).init(initializeApp(environment.firebase_config));
        }),
        {
            provide: ErrorHandler,
            useFactory: (): ErrorHandler => new MhoErrorHandler(Sentry.createErrorHandler()),
        },
        {
            provide: Sentry.TraceService,
            deps: [Router],
        },
        { provide: MatPaginatorIntl, useClass: MhoPaginatorIntl },
        {
            provide: MAT_ICON_DEFAULT_OPTIONS,
            useValue: { fontSet: 'material-symbols-rounded' } as MatIconDefaultOptions
        },

    ]

};
