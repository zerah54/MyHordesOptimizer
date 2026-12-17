import { Route } from '@angular/router';

import { ROUTE_DESCRIPTION_KEY } from '../_core/services/seo-title-strategy';
import { PictosGameComponent } from './368-pictos/368-pictos.component';
import { MinesweeperComponent } from './minesweeper/minesweeper.component';

export default [
    { path: '', redirectTo: 'minesweeper', pathMatch: 'full' },
    {
        path: 'minesweeper',
        component: MinesweeperComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Jeux` + ' - ' + $localize`Démineur`,
        data: { [ROUTE_DESCRIPTION_KEY]: $localize`Un démineur aux couleurs de MyHordes, jouable dans le navigateur.` }
    },
    {
        path: '368-pictos',
        component: PictosGameComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Jeux` + ' - ' + $localize`368 Pictos`,
        data: { [ROUTE_DESCRIPTION_KEY]: $localize`368 Pictos : un jeu de casse-tête avec les pictos de MyHordes, jouable dans le navigateur.` }
    },
] satisfies Route[];

