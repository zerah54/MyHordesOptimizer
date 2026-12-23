import { ChangeDetectionStrategy, Component, computed, inject, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { filter, map } from 'rxjs';

import { Imports } from '../../../_abstract_model/types/_types';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../_shared/confirm-dialog/confirm-dialog.component';
import {
    NightwatchSimulationDialogComponent,
    NightwatchSimulationDialogData,
    NightwatchSimulationDialogResult
} from '../../nightwatch/simulations-tab/nightwatch-simulation-dialog.component';
import { CampingsStore } from '../campings.store';
import { CampingSimulationDTO } from '../campings.types';

const material_modules: Imports = [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule];

/** Scénarios de camping de la ville, en puces comme sur la page Veilles : chacun a ses nuits, un seul est retenu. */
@Component({
    selector: 'mho-campings-scenarios',
    templateUrl: './campings-scenarios.component.html',
    styleUrls: ['./campings-scenarios.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...material_modules]
})
export class CampingsScenariosComponent {
    protected readonly store: CampingsStore = inject(CampingsStore);
    private readonly dialog: MatDialog = inject(MatDialog);

    protected readonly selected: Signal<CampingSimulationDTO | null> = computed((): CampingSimulationDTO | null =>
        this.store.simulations().find((simulation: CampingSimulationDTO): boolean => simulation.id === this.store.selected_simulation_id()) ?? null);

    /** Un enregistrement en cours doit finir avant de modifier les scénarios. */
    protected readonly locked: Signal<boolean> = computed((): boolean => this.store.busy() || this.store.saving());

    protected create(): void {
        this.askName($localize`Nouveau scénario`, this.store.nextSimulationName(), (name: string): void => this.store.createSimulation(name));
    }

    protected rename(): void {
        this.askName($localize`Renommer le scénario`, this.selected()?.name ?? '', (name: string): void => this.store.renameSimulation(name));
    }

    protected duplicate(): void {
        this.askName($localize`Dupliquer le scénario`, $localize`${this.selected()?.name ?? ''}:name: (copie)`, (name: string): void => this.store.duplicateSimulation(name));
    }

    protected remove(): void {
        const data: ConfirmDialogData = {
            title: $localize`Supprimer le scénario`,
            text: $localize`Le scénario « ${this.selected()?.name ?? ''}:name: » sera supprimé pour toute la ville.`
        };
        this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
            .afterClosed()
            .pipe(filter((confirmed: boolean | undefined): boolean => confirmed === true))
            .subscribe((): void => this.store.deleteSimulation());
    }

    private askName(title: string, name: string, apply: (name: string) => void): void {
        const data: NightwatchSimulationDialogData = { title, name, last_day: null, min_day: 1 };
        this.dialog.open<NightwatchSimulationDialogComponent, NightwatchSimulationDialogData, NightwatchSimulationDialogResult>(
            NightwatchSimulationDialogComponent, { data, width: '24rem', maxWidth: '95vw' })
            .afterClosed()
            .pipe(map((result: NightwatchSimulationDialogResult | undefined): string | null => result?.name ?? null),
                  filter((chosen: string | null): chosen is string => chosen !== null))
            .subscribe(apply);
    }
}
