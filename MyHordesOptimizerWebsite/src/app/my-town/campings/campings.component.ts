import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, Signal, signal, WritableSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { Imports } from '../../_abstract_model/types/_types';
import { PageTitleComponent } from '../../_shared/page-title/page-title.component';
import { CampingsStore, SpotRow } from './campings.store';
import { DRAG_DELAY } from './campings.util';
import { CampingCellPickerComponent } from './cell-picker/camping-cell-picker.component';
import { CampingsHeaderComponent } from './header/campings-header.component';
import { CampingSpotComponent } from './spot/camping-spot.component';

const angular_common: Imports = [DecimalPipe, NgOptimizedImage];
const components: Imports = [CampingCellPickerComponent, CampingsHeaderComponent, CampingSpotComponent, PageTitleComponent];
const pipes: Imports = [];
const material_modules: Imports = [DragDropModule, MatButtonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule, MatTooltipModule];

/** Colonne chiffrée du tableau, titrée par son icône. */
interface IconColumn {
    readonly icon: string;
    readonly label: string;
}

/** Totaux des lieux de la nuit. */
interface SpotTotals {
    readonly campers: number;
    readonly improvements: number;
    readonly defense_objects: number;
    readonly tombs: number;
    readonly objects: number;
    readonly done: number;
}

/** Camping massif : pour chaque nuit, qui dort où, dans quel ordre, et avec quelles chances. */
@Component({
    selector: 'mho-campings',
    templateUrl: './campings.component.html',
    styleUrls: ['./campings.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '(window:beforeunload)': 'onBeforeUnload($event)'
    },
    providers: [CampingsStore],
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class CampingsComponent implements OnInit {
    protected readonly store: CampingsStore = inject(CampingsStore);

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly DRAG_DELAY: typeof DRAG_DELAY = DRAG_DELAY;
    protected readonly add_spot_label: string = $localize`Ajouter un lieu`;
    /** Dans l'ordre des cellules d'un lieu. */
    protected readonly icon_columns: readonly IconColumn[] = [
        { icon: 'emotes/zombie.gif', label: $localize`Zombies sur la case` },
        { icon: 'icons/small_refine.gif', label: $localize`Améliorations simples à faire` },
        { icon: 'item/cat_def.gif', label: $localize`Objets de défense à installer` },
        { icon: 'building/small_cemetery.gif', label: $localize`Tombes à creuser` },
        { icon: 'emotes/bag.gif', label: $localize`Objets de camping portés` }
    ];

    /** Détail des lieux ouvert ; `toggled` liste ceux qui font exception. */
    protected readonly all_expanded: WritableSignal<boolean> = signal(false);
    private readonly toggled: WritableSignal<ReadonlySet<number>> = signal<ReadonlySet<number>>(new Set<number>());
    protected readonly expand_all_label: Signal<string> = computed((): string => this.all_expanded() ? $localize`Replier tous les lieux` : $localize`Déplier tous les lieux`);

    protected readonly totals: Signal<SpotTotals> = computed((): SpotTotals => this.store.spots().reduce((sum: SpotTotals, row: SpotRow): SpotTotals => ({
        campers: sum.campers + row.living_count,
        improvements: sum.improvements + row.spot.improvements,
        defense_objects: sum.defense_objects + row.spot.defenseObjects,
        tombs: sum.tombs + row.tombs,
        objects: sum.objects + row.objects,
        done: sum.done + Number(row.spot.isDone)
    }), { campers: 0, improvements: 0, defense_objects: 0, tombs: 0, objects: 0, done: 0 }));

    public ngOnInit(): void {
        this.store.load();
    }

    /**
     * Fermeture ou rechargement de l'onglet : le navigateur demande confirmation tant qu'une modification attend son enregistrement.
     * @param {BeforeUnloadEvent} event Événement du navigateur.
     */
    protected onBeforeUnload(event: BeforeUnloadEvent): void {
        if (this.store.saving()) {
            event.preventDefault();
        }
    }

    protected isExpanded(spot_id: number): boolean {
        return this.all_expanded() !== this.toggled().has(spot_id);
    }

    protected toggle(spot_id: number): void {
        this.toggled.update((toggled: ReadonlySet<number>): ReadonlySet<number> => {
            const changed: Set<number> = new Set<number>(toggled);
            if (!changed.delete(spot_id)) {
                changed.add(spot_id);
            }
            return changed;
        });
    }

    protected toggleAll(): void {
        this.all_expanded.update((expanded: boolean): boolean => !expanded);
        this.toggled.set(new Set<number>());
    }

    /** Un campeur lâché dans la liste des non placés quitte son lieu. */
    protected unplace(event: CdkDragDrop<unknown, unknown, number>): void {
        if (event.previousContainer !== event.container) {
            this.store.removeCamper(event.item.data);
        }
    }
}
