import { Route } from '@angular/router';

import { ROUTE_DESCRIPTION_KEY } from '../_core/services/seo-title-strategy';
import { CampingComponent } from './camping/camping.component';
import { OverflowComponent } from './overflow/overflow.component';
import { ProbabilitiesComponent } from './probabilities/probabilities.component';
import { StateManagerComponent } from './state-manager/state-manager.component';

export default [
    { path: '', redirectTo: 'camping', pathMatch: 'full' },
    { path: 'camping', component: CampingComponent, title: 'MyHordes Optimizer' + ' - ' + $localize`Outils` + ' - ' + $localize`Camping`,
      data: { [ROUTE_DESCRIPTION_KEY]: $localize`Calculateur de camping pour MyHordes : estimez vos chances de survivre à la nuit dehors selon la case, votre métier et vos objets.` } },
    {
        path: 'probabilities',
        component: ProbabilitiesComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Outils` + ' - ' + $localize`Chances de survie`,
        data: { [ROUTE_DESCRIPTION_KEY]: $localize`Simulez les chances de survie dans MyHordes : morts et survivants en moyenne, et issue la plus probable.` }
    },
    {
        path: 'overflow',
        component: OverflowComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Outils` + ' - ' + $localize`Simulateur de débordement`,
        data: { [ROUTE_DESCRIPTION_KEY]: $localize`Simulateur de débordement pour MyHordes : comparez l'attaque estimée à la défense de la ville pour prévoir les zombies qui entreront.` }
    },
    {
        path: 'state-manager',
        component: StateManagerComponent,
        title: 'MyHordes Optimizer' + ' - ' + $localize`Outils` + ' - ' + $localize`Gestionnaire d'état`,
        data: { [ROUTE_DESCRIPTION_KEY]: $localize`Gestionnaire d'état pour MyHordes : trouvez le meilleur ordre de consommation pour gérer vos statuts.` }
    },
] satisfies Route[];
