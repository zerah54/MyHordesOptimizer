import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
import {
    PlanningNameDialogComponent,
    PlanningNameDialogData,
    PlanningNameDialogResult
} from '../../buildings/planning/name-dialog/planning-name-dialog.component';
import { NightwatchStore } from '../nightwatch.store';
import { NightwatchPlanDTO, NightwatchSimulationDTO } from '../nightwatch.types';
import { defaultPlanName } from '../nightwatch-plan-name';
import {
    NightwatchSimulationDialogComponent,
    NightwatchSimulationDialogData,
    NightwatchSimulationDialogResult
} from '../simulations-tab/nightwatch-simulation-dialog.component';

const components: Imports = [DaySelectorComponent];
const material_modules: Imports = [MatButtonModule, MatDialogModule, MatIconModule, MatMenuModule, MatTooltipModule];

/** En-tête de la page Veilles : scénarios en puces, jour, propositions en puces (menu par élément), état de l'enregistrement. */
@Component({
    selector: 'mho-nightwatch-header',
    templateUrl: './nightwatch-header.component.html',
    styleUrls: ['./nightwatch-header.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...components, ...material_modules]
})
export class NightwatchHeaderComponent {

    protected readonly store: NightwatchStore = inject(NightwatchStore);

    private readonly dialog: MatDialog = inject(MatDialog);

    /**
     * Vrai pour la proposition affichée.
     * @param {NightwatchPlanDTO} plan Proposition.
     * @returns {boolean} Vrai si sélectionnée.
     */
    protected isSelected(plan: NightwatchPlanDTO): boolean {
        return this.store.selected_plan()?.id === plan.id;
    }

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

    /**
     * Affiche une autre proposition.
     * @param {number} plan_id Proposition choisie.
     */
    protected selectPlan(plan_id: number): void {
        if (plan_id !== this.store.selected_plan()?.id) {
            this.store.selectPlan(plan_id);
        }
    }

    /** Crée une proposition : vide, ou copie de la proposition affichée. */
    protected newPlan(): void {
        this.askName({ title: $localize`Nouvelle proposition`, name: defaultPlanName(), offerCopy: this.store.selected_plan() !== null },
                     (result: PlanningNameDialogResult): void => {
                         if (result.copy) {
                             this.store.duplicatePlan(result.name);
                         } else {
                             this.store.createPlan(result.name);
                         }
                     });
    }

    /** Renomme la proposition affichée. */
    protected rename(): void {
        const plan: NightwatchPlanDTO | null = this.store.selected_plan();
        if (plan !== null) {
            this.askName({ title: $localize`Renommer la proposition`, name: plan.name, offerCopy: false },
                         (result: PlanningNameDialogResult): void => this.store.renamePlan(result.name));
        }
    }

    /** Duplique la proposition affichée sous un nouveau nom. */
    protected duplicate(): void {
        const plan: NightwatchPlanDTO | null = this.store.selected_plan();
        if (plan !== null) {
            this.askName({ title: $localize`Dupliquer la proposition`, name: plan.name, offerCopy: false },
                         (result: PlanningNameDialogResult): void => this.store.duplicatePlan(result.name));
        }
    }

    /** Remplace veilleurs et consignes de la proposition affichée par ceux d'un autre jour (choisi dans la boîte). */
    protected copyFromDay(): void {
        this.askDay($localize`Copier depuis le jour`, false, false, (result: PlanningCopyDayDialogResult): void => this.store.copyPlanFromDay(result.day));
    }

    /** Copie la proposition du jour affiché vers un autre jour (choisi dans la boîte), sous un nouveau nom. */
    protected copyToDay(): void {
        this.askDay($localize`Copier vers le jour`, true, true, (result: PlanningCopyDayDialogResult): void =>
            this.store.copyPlanBetweenDays(this.store.selected_day(), result.day, result.name));
    }

    /** Supprime la proposition affichée après confirmation (elle est partagée par toute la ville). */
    protected remove(): void {
        const plan: NightwatchPlanDTO | null = this.store.selected_plan();
        if (plan === null) {
            return;
        }
        this.confirm({ title: $localize`Supprimer la proposition`, text: $localize`La proposition « ${plan.name}:name: » sera supprimée pour toute la ville.` },
                     (): void => this.store.deletePlan());
    }

    /**
     * Demande un jour (et un nom pour une copie vers un jour) puis applique l'action ; une boîte annulée ne fait rien.
     * @param {string} title Titre de la boîte.
     * @param {boolean} future_only Ne propose que les jours à partir d'aujourd'hui (cible d'une copie).
     * @param {boolean} ask_name Demande le nom de la nouvelle proposition.
     * @param {(result: PlanningCopyDayDialogResult) => void} apply Action à appliquer.
     */
    private askDay(title: string, future_only: boolean, ask_name: boolean, apply: (result: PlanningCopyDayDialogResult) => void): void {
        const plan: NightwatchPlanDTO | null = this.store.selected_plan();
        const today: number = this.store.current_day;
        const days: number[] = future_only ? this.store.days().filter((day: number): boolean => day >= today) : this.store.days();
        const data: PlanningCopyDayDialogData = {
            title, name: plan === null ? '' : $localize`${plan.name}:name: (copie)`, day: Math.max(this.store.selected_day(), future_only ? today : 0), days, today,
            askParts: false, askName: ask_name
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
     * Demande un nom puis applique l'action ; une boîte annulée ne fait rien.
     * @param {PlanningNameDialogData} data Paramètres de la boîte.
     * @param {(result: PlanningNameDialogResult) => void} apply Action à appliquer.
     */
    private askName(data: PlanningNameDialogData, apply: (result: PlanningNameDialogResult) => void): void {
        this.dialog.open<PlanningNameDialogComponent, PlanningNameDialogData, PlanningNameDialogResult>(PlanningNameDialogComponent, { data, width: '24rem', maxWidth: '95vw' })
            .afterClosed()
            .subscribe((result: PlanningNameDialogResult | undefined): void => {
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
