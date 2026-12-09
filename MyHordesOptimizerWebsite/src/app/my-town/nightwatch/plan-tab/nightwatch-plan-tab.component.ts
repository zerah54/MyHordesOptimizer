import { ChangeDetectionStrategy, Component, computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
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
import { NightwatchStore, NightwatchWatcherRow, SimulationDayView } from '../nightwatch.store';
import { NightwatchPlanContentDTO } from '../nightwatch.types';
import { AddableCitizen, addableCitizens, AddableCitizenSort } from '../nightwatch-addable-citizens.util';
import { SurvivalPercent, survivalPercent, toPercent } from '../nightwatch-model.util';
import { StockLine } from '../nightwatch-stock.util';
import { NightwatchSimulationDayComponent } from '../simulations-tab/day/nightwatch-simulation-day.component';
import { NightwatchWatcherComponent } from './watcher/nightwatch-watcher.component';

const components: Imports = [NightwatchSimulationDayComponent, NightwatchWatcherComponent, PastAttackComponent];
const angular_common: Imports = [RouterLink];
const material_modules: Imports = [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatTooltipModule];

/** Ordres proposés pour la liste d'ajout de veilleurs. */
const SORT_OPTIONS: readonly { value: AddableCitizenSort; label: string }[] = [
    { value: 'name', label: $localize`Alphabétique` },
    { value: 'job', label: $localize`Métier` },
    { value: 'risk', label: $localize`Chance de survie` }
];

/** Objet attribué en quantité supérieure au disponible, une fois retranché le récupérable. */
interface Shortage {
    item_id: number;
    label: string;
    icon: string;
    missing: number;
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

    /** Cartes des veilleurs par ordre alphabétique. */
    protected readonly sorted_rows: Signal<NightwatchWatcherRow[]> = computed((): NightwatchWatcherRow[] =>
        [...this.store.watcher_rows()].sort((a: NightwatchWatcherRow, b: NightwatchWatcherRow): number => a.name.localeCompare(b.name, this.locale, { sensitivity: 'base' })));

    /** Ordre choisi pour la liste d'ajout. */
    protected readonly citizen_sort: WritableSignal<AddableCitizenSort> = signal<AddableCitizenSort>('name');
    /** Clé principale du tri inversée (Z → A, survie croissante). */
    protected readonly citizen_sort_reversed: WritableSignal<boolean> = signal<boolean>(false);
    protected readonly sort_options: readonly { value: AddableCitizenSort; label: string }[] = SORT_OPTIONS;

    /** Citoyens vivants pas encore inscrits comme veilleurs, dans l'ordre choisi. */
    protected readonly addable_citizens: Signal<AddableCitizen[]> = computed((): AddableCitizen[] =>
        addableCitizens(this.store.state()?.citizens ?? [], this.store.draft()?.watchers ?? [], this.locale, this.store.candidate_risks(), this.citizen_sort(),
                        this.citizen_sort_reversed()));

    /** Lien vers la page Chantiers, sur le jour affiché et la proposition retenue par la veille. */
    protected readonly buildings_link: Signal<Params> = computed((): Params => {
        const plan_id: number | null = this.store.planned_buildings()?.plan_id ?? null;
        return { [DEEP_LINK_PARAMS.day]: this.store.selected_day(), [DEEP_LINK_PARAMS.plan]: plan_id };
    });

    /** Objets qui manquent encore une fois comptés les cassés réparables et les formes vides à recharger. */
    protected readonly shortages: Signal<Shortage[]> = computed((): Shortage[] =>
        this.store.stock_lines()
            .filter((line: StockLine): boolean => line.remaining - line.recoverable > 0)
            .map((line: StockLine): Shortage => ({
                item_id: line.item_id, label: itemLabel(this.items(), line.item_id, this.locale), icon: itemIcon(this.items(), line.item_id),
                missing: line.remaining - line.recoverable
            })));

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
    /** Chance de survie plafonnée d'un risque, dépassement à part. */
    protected readonly survival: (risk: number) => SurvivalPercent = survivalPercent;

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
     * Choisit l'ordre de la liste d'ajout ; rechoisir l'ordre actif en inverse le sens.
     * @param {AddableCitizenSort} sort Ordre choisi.
     */
    protected selectSort(sort: AddableCitizenSort): void {
        if (this.citizen_sort() === sort) {
            this.citizen_sort_reversed.update((reversed: boolean): boolean => !reversed);
        } else {
            this.citizen_sort.set(sort);
            this.citizen_sort_reversed.set(false);
        }
    }

    /**
     * Flèche du sens affiché, comme les en-têtes de tableau : montante = croissant (A → Z, survie croissante).
     * @param {AddableCitizenSort} sort Ordre actif.
     * @returns {string} Icône.
     */
    protected sortArrow(sort: AddableCitizenSort): string {
        // Risque croissant par défaut = survie décroissante.
        const ascending: boolean = (sort === 'risk') === this.citizen_sort_reversed();
        return ascending ? 'arrow_upward' : 'arrow_downward';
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
