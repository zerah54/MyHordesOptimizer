import { ChangeDetectionStrategy, Component, computed, inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { Params, RouterLink } from '@angular/router';
import moment from 'moment';
import { catchError, Observable, of } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { ApiService } from '../../../_abstract_model/services/api.service';
import { Imports } from '../../../_abstract_model/types/_types';
import { Item } from '../../../_abstract_model/types/item.class';
import { DEEP_LINK_PARAMS } from '../../../_core/utilities/deep-link.util';
import { PastAttackComponent } from '../../../_shared/past-attack/past-attack.component';
import { itemIcon, itemLabel } from '../../buildings/planning/planning-labels.util';
import { NightwatchStore, SimulationDayView } from '../nightwatch.store';
import { NightwatchPlanContentDTO } from '../nightwatch.types';
import { AddableCitizen, addableCitizens } from '../nightwatch-addable-citizens.util';
import { toPercent } from '../nightwatch-model.util';
import { defaultPlanName } from '../nightwatch-plan-name';
import { StockLine } from '../nightwatch-stock.util';
import { NightwatchSimulationDayComponent } from '../simulations-tab/day/nightwatch-simulation-day.component';
import { NightwatchWatcherComponent } from './watcher/nightwatch-watcher.component';

const components: Imports = [NightwatchSimulationDayComponent, NightwatchWatcherComponent, PastAttackComponent];
const angular_common: Imports = [RouterLink];
const material_modules: Imports = [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule];

/** Objet attribué en quantité supérieure au disponible. */
interface Shortage {
    item_id: number;
    label: string;
    remaining: number;
}

/** Objet global pas encore réparti entre les veilleurs. */
interface UnassignedItem {
    item_id: number;
    label: string;
    icon: string;
    quantity: number;
}

/** Onglet Plan : veilleurs de la proposition affichée, valeurs calculées en direct, totaux, consignes et détail du jour d'un scénario. Lit le store de la page. */
@Component({
    selector: 'mho-nightwatch-plan-tab',
    templateUrl: './nightwatch-plan-tab.component.html',
    styleUrls: ['./nightwatch-plan-tab.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules]
})
export class NightwatchPlanTabComponent {

    protected readonly store: NightwatchStore = inject(NightwatchStore);
    /** Objets du référentiel du jeu (libellés et choix des objets attribuables). */
    protected readonly items: Signal<readonly Item[]> = toSignal(inject(ApiService).getItems().pipe(catchError((): Observable<Item[]> => of([]))), { initialValue: [] as Item[] });

    /** Citoyens vivants pas encore inscrits comme veilleurs, les moins exposés en tête. */
    protected readonly addable_citizens: Signal<AddableCitizen[]> = computed((): AddableCitizen[] =>
        addableCitizens(this.store.state()?.citizens ?? [], this.store.draft()?.watchers ?? [], this.locale, this.store.candidate_risks()));

    /** Lien vers la page Chantiers, sur le jour affiché et la proposition retenue par la veille. */
    protected readonly buildings_link: Signal<Params> = computed((): Params => {
        const plan_id: number | null = this.store.planned_buildings()?.plan_id ?? null;
        return { [DEEP_LINK_PARAMS.day]: this.store.selected_day(), [DEEP_LINK_PARAMS.plan]: plan_id };
    });

    /** Objets attribués en quantité supérieure au disponible (reste à trouver > 0). */
    protected readonly shortages: Signal<Shortage[]> = computed((): Shortage[] =>
        this.store.stock_lines()
            .filter((line: StockLine): boolean => line.remaining > 0)
            .map((line: StockLine): Shortage => ({ item_id: line.item_id, label: itemLabel(this.items(), line.item_id, this.locale), remaining: line.remaining })));

    /** Stuff global d'une proposition de simulation moins les attributions des veilleurs ; vide hors simulation. */
    protected readonly unassigned_items: Signal<UnassignedItem[]> = computed((): UnassignedItem[] => {
        const draft: NightwatchPlanContentDTO | null = this.store.draft();
        const simulation_id: number | null | undefined = this.store.selected_plan()?.simulationId;
        if (draft === null || simulation_id === null || simulation_id === undefined) {
            return [];
        }
        const assigned: Map<number, number> = new Map<number, number>();
        for (const watcher of draft.watchers) {
            for (const [item_id, quantity] of Object.entries(watcher.items)) {
                assigned.set(Number(item_id), (assigned.get(Number(item_id)) ?? 0) + quantity);
            }
        }
        return Object.entries(draft.globalItems ?? {})
            .map(([item_id, quantity]: [string, number]): UnassignedItem => ({
                item_id: Number(item_id), label: itemLabel(this.items(), Number(item_id), this.locale), icon: itemIcon(this.items(), Number(item_id)),
                quantity: quantity - (assigned.get(Number(item_id)) ?? 0)
            }))
            .filter((item: UnassignedItem): boolean => item.quantity > 0);
    });

    /** Détail du jour affiché, seulement pour un plan de scénario. */
    protected readonly day_view: Signal<SimulationDayView | null> = computed((): SimulationDayView | null => {
        if ((this.store.selected_plan()?.simulationId ?? null) === null) {
            return null;
        }
        return this.store.simulation_days().find((view: SimulationDayView): boolean => view.day === this.store.selected_day()) ?? null;
    });

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    private readonly locale: string = moment.locale();

    /** Fraction en pourcentage, au centième. */
    protected readonly percent: (fraction: number) => number = toPercent;

    /** Crée la première proposition du jour. */
    protected create(): void {
        this.store.createPlan(defaultPlanName());
    }

    /**
     * Inscrit le citoyen choisi comme veilleur et remet la liste à vide.
     * @param {MatSelect} select Liste de choix.
     * @param {number | null} user_id Citoyen choisi.
     */
    protected addWatcher(select: MatSelect, user_id: number | null): void {
        if (user_id !== null && user_id !== undefined) {
            this.store.addWatcher(user_id);
            select.value = null;
        }
    }

    /**
     * Fixe l'attaque estimée imposée ; vide = estimation du site.
     * @param {string} value Saisie.
     */
    protected setAttack(value: string): void {
        this.store.setAttackOverride(value.trim() === '' ? null : Math.max(0, Math.floor(Number(value)) || 0));
    }

    /**
     * Fixe les consignes libres du plan.
     * @param {string} value Saisie ; vide = aucune consigne.
     */
    protected setInstructions(value: string): void {
        this.store.setInstructions(value.trim() === '' ? null : value);
    }
}
