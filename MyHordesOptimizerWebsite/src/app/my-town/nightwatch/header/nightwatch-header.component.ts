import { ChangeDetectionStrategy, Component, computed, inject, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';

import { Imports } from '../../../_abstract_model/types/_types';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../_shared/confirm-dialog/confirm-dialog.component';
import { DaySelectorComponent } from '../../../_shared/day-selector/day-selector.component';
import {
    PlanningCopyDayDialogComponent,
    PlanningCopyDayDialogData,
    PlanningCopyDayDialogResult
} from '../../buildings/planning/copy-day-dialog/planning-copy-day-dialog.component';
import { NightwatchStore } from '../nightwatch.store';
import { NightwatchPlanDTO, NightwatchSimulationDTO } from '../nightwatch.types';
import { watchableDays } from '../nightwatch-planned-buildings.util';
import {
    NightwatchSimulationDialogComponent,
    NightwatchSimulationDialogData,
    NightwatchSimulationDialogResult
} from '../simulations-tab/nightwatch-simulation-dialog.component';

const components: Imports = [DaySelectorComponent];
const material_modules: Imports = [MatButtonModule, MatDialogModule, MatIconModule, MatMenuModule, MatTooltipModule];

/** En-tête de la page Veilles : scénarios en puces (menu par élément), jour (menu de copie), état de l'enregistrement. */
@Component({
    selector: 'mho-nightwatch-header',
    templateUrl: './nightwatch-header.component.html',
    styleUrls: ['./nightwatch-header.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...components, ...material_modules]
})
export class NightwatchHeaderComponent {

    protected readonly store: NightwatchStore = inject(NightwatchStore);

    /** Jours du sélecteur : sans Chemin de ronde, les jours passés sans veilleur prévu sont masqués. */
    protected readonly selectable_days: Signal<number[]> = computed((): number[] => {
        const planned_days: number[] = this.store.plans()
            .filter((plan: NightwatchPlanDTO): boolean => plan.simulationId === this.store.selected_simulation_id() && plan.content.watchers.length > 0)
            .map((plan: NightwatchPlanDTO): number => plan.day);
        return watchableDays(this.store.days(), this.store.current_day, this.store.state()?.builtBuildingUids ?? [], planned_days, this.store.selected_day());
    });

    private readonly dialog: MatDialog = inject(MatDialog);

    /**
     * Affiche un autre scénario ; sans effet s'il l'est déjà (un scénario reste toujours choisi).
     * @param {number} simulation_id Scénario choisi.
     */
    protected selectSimulation(simulation_id: number): void {
        if (simulation_id !== this.store.selected_simulation_id()) {
            this.store.selectSimulation(simulation_id);
        }
    }

    /**
     * Scénario affiché.
     * @returns {NightwatchSimulationDTO | null} Scénario, nul sans scénario.
     */
    protected selectedSimulation(): NightwatchSimulationDTO | null {
        return this.store.simulations().find((simulation: NightwatchSimulationDTO): boolean => simulation.id === this.store.selected_simulation_id()) ?? null;
    }

    /** Crée un scénario : nom et dernier jour à défendre. */
    protected newSimulation(): void {
        this.askSimulation({ title: $localize`Nouveau scénario`, name: '', last_day: this.store.current_day, min_day: this.store.current_day },
                           (result: NightwatchSimulationDialogResult): void => this.store.createSimulation(result.name ?? '', result.last_day ?? this.store.current_day));
    }

    /** Renomme le scénario affiché. */
    protected renameSimulation(): void {
        const simulation: NightwatchSimulationDTO | null = this.selectedSimulation();
        if (simulation !== null) {
            this.askSimulation({ title: $localize`Renommer le scénario`, name: simulation.name, last_day: null, min_day: this.store.current_day },
                               (result: NightwatchSimulationDialogResult): void => this.store.renameSimulation(result.name ?? simulation.name));
        }
    }

    /** Change le dernier jour à défendre du scénario ; raccourcir (propositions supprimées) demande confirmation. */
    protected changeLastDay(): void {
        const simulation: NightwatchSimulationDTO | null = this.selectedSimulation();
        if (simulation === null) {
            return;
        }
        this.askSimulation({ title: $localize`Changer le dernier jour`, name: null, last_day: simulation.lastDay, min_day: this.store.current_day },
                           (result: NightwatchSimulationDialogResult): void => {
                               const last_day: number = result.last_day ?? simulation.lastDay;
                               if (last_day >= simulation.lastDay) {
                                   this.store.setSimulationLastDay(last_day);
                                   return;
                               }
                               this.confirm({ title: $localize`Raccourcir le scénario`, text: $localize`Les propositions du scénario après le jour ${last_day}:day: seront supprimées.` },
                                            (): void => this.store.setSimulationLastDay(last_day));
                           });
    }

    /** Duplique le scénario affiché (avec ses propositions) sous un nouveau nom. */
    protected duplicateSimulation(): void {
        const simulation: NightwatchSimulationDTO | null = this.selectedSimulation();
        if (simulation !== null) {
            this.askSimulation({ title: $localize`Dupliquer le scénario`, name: $localize`${simulation.name}:name: (copie)`, last_day: null, min_day: this.store.current_day },
                               (result: NightwatchSimulationDialogResult): void => this.store.duplicateSimulation(result.name ?? simulation.name));
        }
    }

    /** Supprime le scénario affiché après confirmation (il est partagé par toute la ville). */
    protected removeSimulation(): void {
        const simulation: NightwatchSimulationDTO | null = this.selectedSimulation();
        if (simulation !== null) {
            this.confirm({ title: $localize`Supprimer le scénario`, text: $localize`Le scénario « ${simulation.name}:name: » sera supprimé pour toute la ville.` },
                         (): void => this.store.deleteSimulation());
        }
    }

    /**
     * Affiche un autre jour.
     * @param {number} day Jour choisi.
     */
    protected selectDay(day: number): void {
        if (day !== this.store.selected_day()) {
            this.store.selectDay(day);
        }
    }

    /** Remplace veilleurs et consignes de la proposition affichée par ceux d'un autre jour (choisi dans la boîte). */
    protected copyFromDay(): void {
        this.askDay($localize`Copier depuis le jour`, (result: PlanningCopyDayDialogResult): void => this.store.copyPlanFromDay(result.day));
    }

    /**
     * Demande un jour puis applique l'action ; une boîte annulée ne fait rien.
     * @param {string} title Titre de la boîte.
     * @param {(result: PlanningCopyDayDialogResult) => void} apply Action à appliquer.
     */
    private askDay(title: string, apply: (result: PlanningCopyDayDialogResult) => void): void {
        const data: PlanningCopyDayDialogData = {
            title, name: '', day: this.store.selected_day(), days: this.store.days(), today: this.store.current_day,
            askParts: false, askName: false
        };
        this.dialog.open<PlanningCopyDayDialogComponent, PlanningCopyDayDialogData, PlanningCopyDayDialogResult>(PlanningCopyDayDialogComponent, { data, width: '24rem', maxWidth: '95vw' })
            .afterClosed()
            .subscribe((result: PlanningCopyDayDialogResult | undefined): void => {
                if (result !== undefined) {
                    apply(result);
                }
            });
    }

    /**
     * Demande confirmation puis applique l'action.
     * @param {ConfirmDialogData} data Titre et texte.
     * @param {() => void} apply Action confirmée.
     */
    private confirm(data: ConfirmDialogData, apply: () => void): void {
        this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
            .afterClosed()
            .subscribe((confirmed: boolean | undefined): void => {
                if (confirmed === true) {
                    apply();
                }
            });
    }

    /**
     * Ouvre la boîte de saisie d'un scénario puis applique l'action ; une boîte annulée ne fait rien.
     * @param {NightwatchSimulationDialogData} data Paramètres de la boîte.
     * @param {(result: NightwatchSimulationDialogResult) => void} apply Action à appliquer.
     */
    private askSimulation(data: NightwatchSimulationDialogData, apply: (result: NightwatchSimulationDialogResult) => void): void {
        this.dialog.open<NightwatchSimulationDialogComponent, NightwatchSimulationDialogData, NightwatchSimulationDialogResult>(
            NightwatchSimulationDialogComponent, { data, width: '24rem', maxWidth: '95vw' })
            .afterClosed()
            .subscribe((result: NightwatchSimulationDialogResult | undefined): void => {
                if (result !== undefined) {
                    apply(result);
                }
            });
    }
}
