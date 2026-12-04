import { ChangeDetectionStrategy, Component, computed, inject, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import { Imports } from '../../../../_abstract_model/types/_types';
import { basePlanOf, BuildingPlanContentDTO, BuildingPlanDTO } from '../plan.types';
import { PlanningStore, PreviousDay } from '../planning.store';

/** Choix d'un jour précédent : proposition retenue, aucun programme, ou id d'une autre proposition du jour. */
type BasePlanChoice = 'effective' | 'none' | number;

/** Ligne affichée pour un jour précédent. */
interface BasePlanRow {
    day: number;
    label: string;
    effective_name: string | null;
    others: BuildingPlanDTO[];
    choice: BasePlanChoice;
    chosen_name: string | null;
}

const material_modules: Imports = [MatButtonModule, MatFormFieldModule, MatSelectModule];

/** Plan de base des jours précédant un jour à venir : proposition appliquée chaque jour pour simuler le jour affiché. */
@Component({
    selector: 'mho-planning-base-plans',
    templateUrl: './planning-base-plans.component.html',
    styleUrls: ['./planning-base-plans.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...material_modules]
})
export class PlanningBasePlansComponent {

    protected readonly store: PlanningStore = inject(PlanningStore);

    /** Une ligne par jour précédent, choix lu par la même résolution que l'évaluation. */
    protected readonly rows: Signal<BasePlanRow[]> = computed((): BasePlanRow[] => {
        const base_plans: Record<string, number | null> | null | undefined = this.store.draft()?.basePlans;
        return this.store.previous_days().map((entry: PreviousDay): BasePlanRow => {
            const chosen: BuildingPlanDTO | null = basePlanOf(entry.plans, entry.day, base_plans);
            const pinned: boolean = chosen !== null && chosen.id === base_plans?.[entry.day];
            const choice: BasePlanChoice = base_plans?.[entry.day] === null ? 'none' : chosen !== null && (!chosen.isEffective || pinned) ? chosen.id : 'effective';
            return {
                day: entry.day,
                label: $localize`J${entry.day}:day:`,
                effective_name: entry.plans.find((plan: BuildingPlanDTO): boolean => plan.isEffective)?.name ?? null,
                others: entry.plans.filter((plan: BuildingPlanDTO): boolean => !plan.isEffective || (pinned && plan.id === chosen?.id)),
                choice,
                chosen_name: chosen?.name ?? null
            };
        });
    });

    /**
     * Choisit la proposition appliquée un jour précédent ; « retenue » retire le jour des plans de base.
     * @param {number} day Jour précédent.
     * @param {BasePlanChoice} choice Choix.
     */
    protected select(day: number, choice: BasePlanChoice): void {
        this.write((base_plans: Record<string, number | null>): void => {
            if (choice === 'effective') {
                delete base_plans[day];
            } else {
                base_plans[day] = choice === 'none' ? null : choice;
            }
        });
    }

    /** Aucun programme pour tous les jours précédents. */
    protected noneForAll(): void {
        this.write((base_plans: Record<string, number | null>): void => {
            this.store.previous_days().forEach((entry: PreviousDay): void => {
                base_plans[entry.day] = null;
            });
        });
    }

    /**
     * Modifie les plans de base de la copie de travail, limités aux jours précédents ; vides, ils sont retirés.
     * @param {(base_plans: Record<string, number | null>) => void} mutate Modification.
     */
    private write(mutate: (base_plans: Record<string, number | null>) => void): void {
        const days: Set<string> = new Set<string>(this.store.previous_days().map((entry: PreviousDay): string => String(entry.day)));
        this.store.updateDraft((content: BuildingPlanContentDTO): void => {
            const base_plans: Record<string, number | null> = Object.fromEntries(
                Object.entries(content.basePlans ?? {}).filter(([day]: [string, number | null]): boolean => days.has(day)));
            mutate(base_plans);
            if (Object.keys(base_plans).length === 0) {
                delete content.basePlans;
            } else {
                content.basePlans = base_plans;
            }
        });
    }
}
