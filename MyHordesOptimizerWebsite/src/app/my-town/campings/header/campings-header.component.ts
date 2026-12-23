import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, Injector, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { filter } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { Imports } from '../../../_abstract_model/types/_types';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../_shared/confirm-dialog/confirm-dialog.component';
import { DaySelectorComponent } from '../../../_shared/day-selector/day-selector.component';
import { IconApComponent } from '../../../_shared/icon-ap/icon-ap.component';
import { CampingsStore } from '../campings.store';
import { CampingNightDTO, CampingStockDTO } from '../campings.types';
import { townObjects } from '../campings-suggestion.util';
import { CampingsScenariosComponent } from '../scenarios/campings-scenarios.component';
import { openSuggestion } from '../suggestion-dialog/camping-suggestion-dialog.component';

const angular_common: Imports = [DecimalPipe, NgOptimizedImage];
const components: Imports = [CampingsScenariosComponent, DaySelectorComponent, IconApComponent];
const material_modules: Imports = [MatButtonModule, MatCheckboxModule, MatIconModule, MatMenuModule, MatTooltipModule];

/** En-tête de la page Campings : scénario, jour, hypothèses de la nuit et bilan (survivants attendus, places, PA, objets). */
@Component({
    selector: 'mho-campings-header',
    templateUrl: './campings-header.component.html',
    styleUrls: ['./campings-header.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules]
})
export class CampingsHeaderComponent {
    protected readonly store: CampingsStore = inject(CampingsStore);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly injector: Injector = inject(Injector);

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly townObjects: (stock: CampingStockDTO) => number = townObjects;

    /** La dévastation réelle n'est pas modifiable : seule celle à venir se prévoit. */
    protected readonly can_plan_devastation: Signal<boolean> = computed((): boolean => this.store.can_edit() && this.store.night()?.isTownDevastated === false);
    protected readonly devastated: Signal<boolean> = computed((): boolean => {
        const night: CampingNightDTO | null = this.store.night();
        return (this.can_plan_devastation() ? this.store.content()?.devastated : night?.devastated) ?? false;
    });

    /** Il en est prévu plus que la ville n'en a. */
    protected isShort(stock: CampingStockDTO): boolean {
        return stock.planned > townObjects(stock);
    }

    /** Où se trouvent les objets que la ville possède. */
    protected stockLabel({ bags, chests, bank, map }: CampingStockDTO): string {
        return $localize`Prévus / disponibles : sacs ${bags}:bags:, coffres ${chests}:chests:, banque ${bank}:bank:, carte ${map}:map:`;
    }

    /** Propose l'équipement de tous les lieux qui ne sont pas prêts. */
    protected suggest(): void {
        openSuggestion(this.dialog, this.injector, null);
    }

    protected deleteNight(): void {
        const data: ConfirmDialogData = {
            title: $localize`Supprimer cette nuit ?`,
            text: $localize`Les lieux et les campeurs du jour ${this.store.selected_day()}:day: seront supprimés de ce scénario, pour toute la ville.`
        };
        this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
            .afterClosed()
            .pipe(filter((confirmed: boolean | undefined): boolean => confirmed === true))
            .subscribe((): void => this.store.deleteNight());
    }
}
