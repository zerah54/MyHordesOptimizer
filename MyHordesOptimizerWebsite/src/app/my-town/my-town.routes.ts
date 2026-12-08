import { inject } from '@angular/core';
import { Route } from '@angular/router';
import { Observable } from 'rxjs';

import { InDevModeGuard } from '../_core/guards/in-dev-mode.guard';
import { BankComponent } from './bank/bank.component';
import { BuildingsComponent } from './buildings/buildings.component';
import { CampingsComponent } from './campings/campings.component';
import { CitizensComponent } from './citizens/citizens.component';
import { CitizensDailyActionsComponent } from './citizens/citizens-daily-actions/citizens-daily-actions.component';
import { CitizensDigsComponent } from './citizens/citizens-digs/citizens-digs.component';
import { CitizensDispoComponent } from './citizens/citizens-dispo/citizens-dispo.component';
import { CitizensListComponent } from './citizens/citizens-list/citizens-list.component';
import { ExpeditionsComponent } from './expeditions/expeditions.component';
import { MapComponent } from './map/map.component';
import { NightwatchComponent } from './nightwatch/nightwatch.component';
import { MyProgramComponent } from './program/my-program.component';
import { EstimationsComponent } from './statistics/estimations/estimations.component';
import { GazetteComponent } from './statistics/gazette/gazette.component';
import { RegistryComponent } from './statistics/registry/registry.component';
import { StatisticsComponent } from './statistics/statistics.component';
import { WishlistComponent } from './wishlist/wishlist.component';

export const MY_TOWN_ROUTES: Route[] = [
    { path: '', redirectTo: 'citizens/list', pathMatch: 'full' },
    { path: 'citizens', redirectTo: 'citizens/list', pathMatch: 'full' },
    { path: 'stats', redirectTo: 'stats/estimations', pathMatch: 'full' },
    {
        path: 'bank',
        component: BankComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Banque`,
    },
    {
        path: 'buildings',
        component: BuildingsComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Chantiers`,
        canDeactivate: [(component: BuildingsComponent): Observable<boolean> => component.canLeave()]
    },
    {
        path: 'campings',
        component: CampingsComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Campings`,
        canActivate: [(): boolean => inject(InDevModeGuard).canActivate()]
    },
    {
        path: 'citizens',
        component: CitizensComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Citoyens`,
        children: [
            {
                path: 'list',
                component: CitizensListComponent,
                canActivate: [],
            },
            {
                path: 'digs',
                component: CitizensDigsComponent,
            },
            {
                path: 'daily-actions',
                component: CitizensDailyActionsComponent,
                canActivate: [],
            },
            {
                path: 'dispo',
                component: CitizensDispoComponent,
                canActivate: [(): boolean => inject(InDevModeGuard).canActivate()],
            }
        ]
    },
    {
        path: 'expeditions',
        component: ExpeditionsComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Expéditions`
    },
    {
        path: 'map',
        component: MapComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Carte`,
    },
    {
        path: 'nightwatch',
        component: NightwatchComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Veilles`,
    },
    {
        path: 'program',
        component: MyProgramComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Mon programme`,
        canActivate: [(): boolean => inject(InDevModeGuard).canActivate()]
    },
    {
        path: 'stats',
        component: StatisticsComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Statistiques`,
        children: [
            {
                path: 'estimations',
                component: EstimationsComponent,
            },
            {
                path: 'gazette',
                component: GazetteComponent,
            },
            {
                path: 'scrutateur',
                redirectTo: 'gazette',
            },
            {
                path: 'registry',
                component: RegistryComponent,
            }
        ]
    },
    {
        path: 'wishlist',
        component: WishlistComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Ma ville` + ' - ' + $localize`Liste de courses`,
    }
];

export default MY_TOWN_ROUTES;
