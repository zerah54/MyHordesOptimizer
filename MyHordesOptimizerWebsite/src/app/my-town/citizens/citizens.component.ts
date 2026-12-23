import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, Signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { environment } from '../../../environments/environment';
import { Imports } from '../../_abstract_model/types/_types';
import { TownContextService } from '../../_core/services/town-context.service';
import { PageTitleComponent } from '../../_shared/page-title/page-title.component';

const angular_common: Imports = [CommonModule, RouterLink, RouterLinkActive, RouterOutlet];
const components: Imports = [PageTitleComponent];
const pipes: Imports = [];
const material_modules: Imports = [MatCardModule, MatTabsModule];

@Component({
    selector: 'mho-citizens',
    templateUrl: './citizens.component.html',
    styleUrls: ['./citizens.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class CitizensComponent {

    private readonly town_context: TownContextService = inject(TownContextService);

    protected readonly links: Signal<Link[]> = computed((): Link[] => [
        {
            label: $localize`Citoyens`,
            path: 'list',
            displayed: true
        },
        {
            label: $localize`Fouilles`,
            path: 'digs',
            displayed: true
        },
        {
            label: $localize`Actions quotidiennes`,
            path: 'daily-actions',
            displayed: true
        },
        {
            label: $localize`Goules`,
            path: 'ghouls',
            // État caché dans le jeu : le suivi n'est lisible que par les citoyens de la ville.
            displayed: this.town_context.isCitizen() && !this.town_context.isPreTown()
        },
        {
            label: $localize`Disponibilités`,
            path: 'dispo',
            displayed: !environment.production
        }
    ]);
}

interface Link {
    label: string;
    path: string;
    displayed: boolean;
}
