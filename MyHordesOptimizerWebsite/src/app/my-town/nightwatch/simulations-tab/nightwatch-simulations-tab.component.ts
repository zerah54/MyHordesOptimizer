import { ChangeDetectionStrategy, Component, computed, inject, LOCALE_ID, output, OutputEmitterRef, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, Observable, of } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { JobEnum } from '../../../_abstract_model/enum/job.enum';
import { ApiService } from '../../../_abstract_model/services/api.service';
import { Imports, ListForAddRemove } from '../../../_abstract_model/types/_types';
import { Item } from '../../../_abstract_model/types/item.class';
import { ListElementAddRemoveComponent } from '../../../_shared/list-elements-add-remove/list-element-add-remove.component';
import { PlanLockState } from '../../buildings/planning/planning.store';
import { NightwatchStore, SimulationDayView, SimulationWatcherView } from '../nightwatch.store';
import { NightwatchCitizenStateDTO, NightwatchSimulationDTO } from '../nightwatch.types';
import { bagItems } from '../nightwatch-bag.util';
import { toPercent } from '../nightwatch-model.util';

const material_modules: Imports = [MatCheckboxModule, MatExpansionModule, MatIconModule, MatTableModule, MatTooltipModule];

/** Case d'un citoyen pour un jour : inscrit ou non, et son risque de mort (réel s'il est inscrit, hypothétique sinon). */
interface SimulationGridCell {
    enrolled: boolean;
    risk: number | null;
}

/** Ligne du tableau : un citoyen, sa défense de base, son nombre de veilles et sa case de chaque jour. */
interface SimulationGridRow {
    user_id: number;
    name: string;
    job: JobEnum | null;
    defense: number | null;
    watch_count: number;
    cells: ReadonlyMap<number, SimulationGridCell>;
}

/** Colonne d'un jour : valeurs d'en-tête, verrou et état des coches. */
interface SimulationGridColumn {
    id: string;
    day: number;
    plan_id: number;
    enrolled: number;
    required: number | null;
    view: SimulationDayView;
    lock_name: string | null;
    disabled: boolean;
}

/** Colonnes fixes (collantes) du tableau. */
const FIXED_COLUMNS: readonly string[] = ['citizen', 'defense', 'watch_count'];

/** Onglet Simulations : stock de départ replié, puis tableau citoyens × jours dont les coches inscrivent les veilleurs. */
@Component({
    selector: 'mho-nightwatch-simulations-tab',
    templateUrl: './nightwatch-simulations-tab.component.html',
    styleUrls: ['./nightwatch-simulations-tab.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ListElementAddRemoveComponent, ...material_modules]
})
export class NightwatchSimulationsTabComponent {

    protected readonly store: NightwatchStore = inject(NightwatchStore);

    /** Ouvre la lecture des attaques des jours du scénario, différée jusqu'ici. */
    public constructor() {
        this.store.showSimulationAttacks();
    }

    /** Simulation ouverte. */
    protected readonly selected: Signal<NightwatchSimulationDTO | null> = computed((): NightwatchSimulationDTO | null =>
        this.store.simulations().find((simulation: NightwatchSimulationDTO): boolean => simulation.id === this.store.selected_simulation_id()) ?? null);

    /** Jour ajouté par « + » : le lendemain du dernier jour, au moins le jour courant (les jours passés ne se planifient plus). */
    protected readonly next_day: Signal<number | null> = computed((): number | null => {
        const simulation: NightwatchSimulationDTO | null = this.selected();
        return simulation === null ? null : Math.max(simulation.lastDay + 1, this.store.current_day);
    });

    /** Objets du jeu. */
    private readonly items: Signal<readonly Item[]> = toSignal(inject(ApiService).getItems().pipe(catchError((): Observable<Item[]> => of([]))),
                                                               { initialValue: [] as Item[] });

    /** Stock de départ de la simulation ouverte. */
    private readonly stock: Signal<Record<number, number>> = computed((): Record<number, number> => this.selected()?.stock ?? {});

    /** Nombre d'objets du stock de départ. */
    protected readonly stock_count: Signal<number> = computed((): number =>
        Object.values(this.stock()).reduce((sum: number, quantity: number): number => sum + quantity, 0));

    /** Stock de départ pour le composant de sac : un objet par exemplaire, objets hors catalogue omis. */
    protected readonly stock_bag: Signal<Item[]> = computed((): Item[] => bagItems(this.stock(), this.items(), false));

    /** Onglets d'ajout au stock de départ : objets en banque (avec leur quantité) et tous. */
    protected readonly stock_lists: Signal<ListForAddRemove[]> = computed((): ListForAddRemove[] => {
        const bank: Record<number, number> = this.store.state()?.bank ?? {};
        const bank_counts: ReadonlyMap<number, number> = new Map<number, number>(Object.entries(bank)
            .map(([item_id, count]: [string, number]): [number, number] => [Number(item_id), count]));
        return [
            { label: $localize`Banque`, list: this.items().filter((item: Item): boolean => (bank[item.id] ?? 0) > 0), counts: bank_counts },
            { label: $localize`Tous`, list: [...this.items()] }
        ];
    });

    private readonly locale: string = inject(LOCALE_ID);

    /** Jour dont l'en-tête a été cliqué, pour l'afficher dans l'onglet Plan. */
    public readonly openDay: OutputEmitterRef<number> = output<number>();

    /** Préfixe de la valeur d'image des métiers. */
    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;

    /** Fraction en pourcentage, au centième. */
    protected readonly percent: (fraction: number) => number = toPercent;

    /** Colonnes de jours : en-tête, droit de coche et verrou du plan par un autre utilisateur. */
    protected readonly day_columns: Signal<SimulationGridColumn[]> = computed((): SimulationGridColumn[] => {
        const editable: boolean = this.store.can_edit_simulations();
        return this.store.simulation_days().map((view: SimulationDayView): SimulationGridColumn => {
            const lock: PlanLockState = this.store.planLock(view.plan_id);
            const lock_user: number | null = lock.kind === 'other' ? lock.userId : null;
            return {
                id: `day_${view.day}`,
                day: view.day,
                plan_id: view.plan_id,
                enrolled: view.watchers.length,
                required: view.verdict === null || view.verdict.missing_watchers === null ? null : view.watchers.length + view.verdict.missing_watchers,
                view,
                lock_name: lock_user === null ? null : (this.store.citizenState(lock_user)?.name ?? `#${lock_user}`),
                disabled: !editable || view.day < this.store.current_day || lock.kind === 'other'
            };
        });
    });

    /** Identifiants des colonnes affichées. */
    protected readonly displayed_columns: Signal<string[]> = computed((): string[] =>
        [...FIXED_COLUMNS, ...this.day_columns().map((column: SimulationGridColumn): string => column.id)]);

    /** Une ligne par citoyen de l'état ou inscrit dans le scénario, par ordre alphabétique. */
    protected readonly rows: Signal<SimulationGridRow[]> = computed((): SimulationGridRow[] => {
        const days: SimulationDayView[] = this.store.simulation_days();
        const watchers_of_day: ReadonlyMap<number, ReadonlyMap<number, SimulationWatcherView>> = new Map<number, ReadonlyMap<number, SimulationWatcherView>>(
            days.map((day: SimulationDayView): [number, ReadonlyMap<number, SimulationWatcherView>] => [
                day.day, new Map<number, SimulationWatcherView>(day.watchers.map((watcher: SimulationWatcherView): [number, SimulationWatcherView] => [watcher.user_id, watcher]))
            ]));
        const defenses: ReadonlyMap<number, number> = this.store.base_watch_defenses();
        return this.store.simulation_citizen_ids()
            .map((user_id: number): SimulationGridRow => {
                const citizen: NightwatchCitizenStateDTO | undefined = this.store.citizenState(user_id);
                const cells: Map<number, SimulationGridCell> = new Map<number, SimulationGridCell>(days.map((day: SimulationDayView): [number, SimulationGridCell] => {
                    const watcher: SimulationWatcherView | undefined = watchers_of_day.get(day.day)?.get(user_id);
                    return [day.day, { enrolled: watcher !== undefined, risk: watcher?.risk ?? day.candidate_risks.get(user_id) ?? null }];
                }));
                const job_uid: string | null | undefined = citizen?.jobUid;
                return {
                    user_id,
                    name: citizen?.name ?? `#${user_id}`,
                    job: job_uid === null || job_uid === undefined ? null : (JobEnum.getByKey<JobEnum>(job_uid) ?? null),
                    defense: defenses.get(user_id) ?? null,
                    watch_count: Array.from(cells.values()).filter((cell: SimulationGridCell): boolean => cell.enrolled).length,
                    cells
                };
            })
            .sort((a: SimulationGridRow, b: SimulationGridRow): number => a.name.localeCompare(b.name, this.locale, { sensitivity: 'base' }));
    });

    /** Identité stable d'une ligne. */
    protected readonly trackRow: (index: number, row: SimulationGridRow) => number = (_index: number, row: SimulationGridRow): number => row.user_id;

    /**
     * Libellé accessible d'une case.
     * @param {SimulationGridRow} row Citoyen.
     * @param {SimulationGridColumn} column Jour.
     * @returns {string} Libellé.
     */
    protected checkboxLabel(row: SimulationGridRow, column: SimulationGridColumn): string {
        return $localize`Veille de ${row.name}:name: au jour ${column.day}:day:`;
    }

    /**
     * Inscrit ou retire un citoyen d'un jour ; la case reprend son état tant que la réponse du serveur n'a pas changé la donnée.
     * @param {MatCheckboxChange} event Changement de la case.
     * @param {SimulationGridColumn} column Jour.
     * @param {SimulationGridRow} row Citoyen.
     */
    protected toggle(event: MatCheckboxChange, column: SimulationGridColumn, row: SimulationGridRow): void {
        const before: boolean = row.cells.get(column.day)?.enrolled === true;
        event.source.checked = before;
        this.store.toggleSimulationWatcher(column.plan_id, row.user_id, event.checked);
    }

    /**
     * Ajoute ou retire un exemplaire au stock de départ.
     * @param {number} item_id Objet.
     * @param {number} delta +1 ou -1.
     */
    protected changeStock(item_id: number, delta: number): void {
        this.store.setSimulationStock(item_id, Math.max(0, (this.stock()[item_id] ?? 0) + delta));
    }
}
