import { inject } from '@angular/core';
import { Route, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';

import { InDevModeGuard } from '../_core/guards/in-dev-mode.guard';
import type { BuildingsComponent } from './buildings/buildings.component';

export const MY_TOWN_ROUTES: Route[] = [
    { path: '', redirectTo: 'citizens/list', pathMatch: 'full' },
    { path: 'citizens', redirectTo: 'citizens/list', pathMatch: 'full' },
    { path: 'stats', redirectTo: 'stats/estimations', pathMatch: 'full' },
    {
        path: 'bank',
        loadComponent: () => import('./bank/bank.component')
            .then((m: typeof import('./bank/bank.component')) => m.BankComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Banque`,
    },
    {
        path: 'buildings',
        loadComponent: () => import('./buildings/buildings.component')
            .then((m: typeof import('./buildings/buildings.component')) => m.BuildingsComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Chantiers`,
        canDeactivate: [(component: BuildingsComponent): Observable<boolean> => component.canLeave()]
    },
    {
        path: 'campings',
        loadComponent: () => import('./campings/campings.component')
            .then((m: typeof import('./campings/campings.component')) => m.CampingsComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Campings`,
        canActivate: [(): boolean | UrlTree => inject(InDevModeGuard).canActivate()]
    },
    {
        path: 'citizens',
        loadComponent: () => import('./citizens/citizens.component')
            .then((m: typeof import('./citizens/citizens.component')) => m.CitizensComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Citoyens`,
        children: [
            {
                path: 'list',
                loadComponent: () => import('./citizens/citizens-list/citizens-list.component')
                    .then((m: typeof import('./citizens/citizens-list/citizens-list.component')) => m.CitizensListComponent),
            },
            {
                path: 'digs',
                loadComponent: () => import('./citizens/citizens-digs/citizens-digs.component')
                    .then((m: typeof import('./citizens/citizens-digs/citizens-digs.component')) => m.CitizensDigsComponent),
            },
            {
                path: 'daily-actions',
                loadComponent: () => import('./citizens/citizens-daily-actions/citizens-daily-actions.component')
                    .then((m: typeof import('./citizens/citizens-daily-actions/citizens-daily-actions.component')) => m.CitizensDailyActionsComponent),
            },
            {
                path: 'ghouls',
                loadComponent: () => import('./citizens/citizens-ghouls/citizens-ghouls.component')
                    .then((m: typeof import('./citizens/citizens-ghouls/citizens-ghouls.component')) => m.CitizensGhoulsComponent),
            },
            {
                path: 'dispo',
                loadComponent: () => import('./citizens/citizens-dispo/citizens-dispo.component')
                    .then((m: typeof import('./citizens/citizens-dispo/citizens-dispo.component')) => m.CitizensDispoComponent),
                canActivate: [(): boolean | UrlTree => inject(InDevModeGuard).canActivate()],
            }
        ]
    },
    {
        path: 'expeditions',
        loadComponent: () => import('./expeditions/expeditions.component')
            .then((m: typeof import('./expeditions/expeditions.component')) => m.ExpeditionsComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Expéditions`
    },
    {
        path: 'map',
        loadComponent: () => import('./map/map.component')
            .then((m: typeof import('./map/map.component')) => m.MapComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Carte`,
    },
    {
        path: 'nightwatch',
        loadComponent: () => import('./nightwatch/nightwatch.component')
            .then((m: typeof import('./nightwatch/nightwatch.component')) => m.NightwatchComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Veilles`,
    },
    {
        path: 'program',
        loadComponent: () => import('./program/my-program.component')
            .then((m: typeof import('./program/my-program.component')) => m.MyProgramComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Mon programme`,
        canActivate: [(): boolean | UrlTree => inject(InDevModeGuard).canActivate()]
    },
    {
        path: 'stats',
        loadComponent: () => import('./statistics/statistics.component')
            .then((m: typeof import('./statistics/statistics.component')) => m.StatisticsComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Statistiques`,
        children: [
            {
                path: 'estimations',
                loadComponent: () => import('./statistics/estimations/estimations.component')
                    .then((m: typeof import('./statistics/estimations/estimations.component')) => m.EstimationsComponent),
            },
            {
                path: 'gazette',
                loadComponent: () => import('./statistics/gazette/gazette.component')
                    .then((m: typeof import('./statistics/gazette/gazette.component')) => m.GazetteComponent),
            },
            {
                path: 'scrutateur',
                redirectTo: 'gazette',
            },
            {
                path: 'registry',
                loadComponent: () => import('./statistics/registry/registry.component')
                    .then((m: typeof import('./statistics/registry/registry.component')) => m.RegistryComponent),
            }
        ]
    },
    {
        path: 'wishlist',
        loadComponent: () => import('./wishlist/wishlist.component')
            .then((m: typeof import('./wishlist/wishlist.component')) => m.WishlistComponent),
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Liste de courses`,
    }
];

export default MY_TOWN_ROUTES;
