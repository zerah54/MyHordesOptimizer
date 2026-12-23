import { CdkDrag, CdkDragDrop, CdkDropList, DragDropModule } from '@angular/cdk/drag-drop';
import { DecimalPipe, formatNumber, NgOptimizedImage } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    Injector,
    input,
    InputSignal,
    linkedSignal,
    LOCALE_ID,
    model,
    ModelSignal,
    Signal,
    WritableSignal
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { filter } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { Imports } from '../../../_abstract_model/types/_types';
import { CompactStepperComponent } from '../../../_shared/compact-stepper/compact-stepper.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../_shared/confirm-dialog/confirm-dialog.component';
import { CampingCamperComponent } from '../camper/camping-camper.component';
import { CampingsStore, SpotRow } from '../campings.store';
import { CampingHint, CampingImprovementSource, MAX_SPOT_CAMPERS } from '../campings.types';
import { canHost, DRAG_DELAY, toImprovements, toPoints } from '../campings.util';
import { CampingCell, cellCoordinates } from '../campings-cells.util';
import { hintText, missingHints, withHints } from '../campings-suggestion.util';
import { CampingCellPickerComponent } from '../cell-picker/camping-cell-picker.component';
import { openSuggestion } from '../suggestion-dialog/camping-suggestion-dialog.component';

const angular_common: Imports = [DecimalPipe, NgOptimizedImage];
const components: Imports = [CampingCamperComponent, CampingCellPickerComponent, CompactStepperComponent];
const material_modules: Imports = [DragDropModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule,
                                   MatTooltipModule];

/** Champ de la case en cours de saisie. */
type EditedField = 'label' | 'cell' | 'improvement' | null;

/** Nombre de la ligne d'un lieu, dans l'ordre des colonnes titrées par leur icône. */
interface SpotFigure {
    readonly key: string;
    readonly icon: string;
    readonly value: number;
}

/** Lieu de camping : une ligne de récapitulatif, et en dessous, une fois dépliée, ses réglages et ceux de ses campeurs. */
@Component({
    selector: 'mho-camping-spot',
    templateUrl: './camping-spot.component.html',
    styleUrls: ['./camping-spot.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules]
})
export class CampingSpotComponent {
    public readonly row: InputSignal<SpotRow> = input.required<SpotRow>();
    public readonly expanded: ModelSignal<boolean> = model<boolean>(false);

    protected readonly store: CampingsStore = inject(CampingsStore);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly injector: Injector = inject(Injector);
    private readonly locale_id: string = inject(LOCALE_ID);

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly DRAG_DELAY: typeof DRAG_DELAY = DRAG_DELAY;
    protected readonly MAX_SPOT_CAMPERS: number = MAX_SPOT_CAMPERS;
    protected readonly coordinates: (cell: CampingCell) => string = cellCoordinates;
    protected readonly toImprovements: (points: number) => number = toImprovements;

    protected readonly zombies_label: string = $localize`Nombre de zombies sur la case`;
    protected readonly improvements_label: string = $localize`Améliorations simples à faire`;
    protected readonly defense_objects_label: string = $localize`Objets de défense à installer`;
    protected readonly change_cell_label: string = $localize`Nouvelle case`;
    private readonly source_labels: Readonly<Record<CampingImprovementSource, string>> = {
        None: $localize`Rien de saisi sur la case : compté à 0`,
        Cell: $localize`D'après la saisie de la carte`,
        Plan: $localize`Reste des nuits précédentes`,
        Manual: $localize`Saisi ici`
    };

    /** Champ ouvert ; se referme quand le lieu change de case. */
    protected readonly edited: WritableSignal<EditedField> = linkedSignal<string, EditedField>({
        source: (): string => `${this.row().spot.x},${this.row().spot.y}`,
        computation: (): EditedField => null
    });

    protected readonly zombies: Signal<number> = computed((): number => this.row().spot.zombies ?? this.row().night?.zombies ?? 0);
    protected readonly source_label: Signal<string> = computed((): string => this.source_labels[this.row().night?.previousImprovementSource ?? 'None']);
    /** Plus de campeurs que de places dans le bâtiment. */
    protected readonly is_overcrowded: Signal<boolean> = computed((): boolean => {
        const capacity: number = this.row().night?.capacity ?? 0;
        return capacity > 0 && this.row().living_count > capacity;
    });

    protected readonly figures: Signal<SpotFigure[]> = computed((): SpotFigure[] => {
        const { spot, tombs, objects }: SpotRow = this.row();
        return [
            { key: 'zombies', icon: 'emotes/zombie.gif', value: this.zombies() },
            { key: 'improvements', icon: 'icons/small_refine.gif', value: spot.improvements },
            { key: 'defense-objects', icon: 'item/cat_def.gif', value: spot.defenseObjects },
            { key: 'tombs', icon: 'building/small_cemetery.gif', value: tombs },
            { key: 'objects', icon: 'emotes/bag.gif', value: objects }
        ];
    });

    /** Aménagements que le jeu refusera ; vide s'il n'y en a pas. */
    protected readonly refused_label: Signal<string> = computed((): string => {
        const refused: number = this.row().night?.refusedImprovements ?? 0;
        if (refused === 0) {
            return '';
        }
        return refused === 1
            ? $localize`1 aménagement en trop : à 10 améliorations, la case n'en accepte plus.`
            : $localize`${refused}:count: aménagements en trop : à 10 améliorations, la case n'en accepte plus.`;
    });

    protected readonly best_order_label: Signal<string> = computed((): string => {
        const expected: string = formatNumber(this.row().night?.bestExpectedSurvivors ?? 0, this.locale_id, '1.0-2');
        return $localize`Ordre conseillé (${expected}:expected: attendus) : ${this.row().best_order.join(' → ')}:order:`;
    });

    /** Consignes déduites du plan, à ajouter à celles du lieu. */
    protected readonly missing_instructions: Signal<string[]> = computed((): string[] =>
        missingHints(this.row().spot.instructions, this.row().night?.hints ?? []).map(hintText));

    /** Limite de l'API : la liste n'accepte un nouveau campeur que s'il y reste une place. */
    protected readonly canEnter: (drag: CdkDrag<number>) => boolean = (drag: CdkDrag<number>): boolean => canHost(this.row().spot, drag.data);

    /**
     * Un campeur, d'un lieu ou de la liste des non placés, est lâché dans ce lieu.
     * @param {CdkDragDrop<unknown, unknown, number>} event Glisser-déposer.
     */
    protected drop(event: CdkDragDrop<CdkDropList, CdkDropList, number>): void {
        if (event.previousContainer !== event.container || event.previousIndex !== event.currentIndex) {
            this.store.placeCamper(event.item.data, this.row().spot.id, event.currentIndex);
        }
    }

    /** Ajoute le citoyen choisi et remet la liste à vide. */
    protected addCamper(select: MatSelect, user_id: number | null): void {
        if (user_id !== null) {
            this.store.placeCamper(user_id, this.row().spot.id);
            select.value = null;
        }
    }

    protected rename(label: string): void {
        this.edited.set(null);
        const trimmed: string | null = label.trim() || null;
        if (trimmed !== this.row().spot.label) {
            this.store.updateSpot(this.row().spot.id, { label: trimmed });
        }
    }

    /** Aménagement de départ saisi en améliorations ; vide = déduit de la case et des nuits précédentes. */
    protected setPreviousImprovement(value: string): void {
        this.edited.set(null);
        const points: number | null = toPoints(value);
        if (points !== this.row().spot.previousImprovement) {
            this.store.updateSpot(this.row().spot.id, { previousImprovement: points });
        }
    }

    protected setInstructions(value: string): void {
        this.store.updateSpot(this.row().spot.id, { instructions: value.trim() || null });
    }

    protected addMissingInstructions(): void {
        const { spot, night }: SpotRow = this.row();
        const hints: readonly CampingHint[] = night?.hints ?? [];
        this.store.updateSpot(spot.id, { instructions: withHints(spot.instructions, hints) });
    }

    /** Propose l'équipement de ce lieu, prêt ou non. */
    protected suggest(): void {
        openSuggestion(this.dialog, this.injector, this.row().spot.id);
    }

    /** Supprime le lieu, après confirmation s'il a des campeurs. */
    protected remove(): void {
        const { spot, title, campers }: SpotRow = this.row();
        if (campers.length === 0) {
            this.store.deleteSpot(spot.id);
            return;
        }
        const data: ConfirmDialogData = {
            title: $localize`Supprimer ce lieu ?`,
            text: $localize`Les campeurs de « ${title}:title: » ne seront plus placés.`
        };
        this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
            .afterClosed()
            .pipe(filter((confirmed: boolean | undefined): boolean => confirmed === true))
            .subscribe((): void => this.store.deleteSpot(spot.id));
    }
}
