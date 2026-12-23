import { DragDropModule } from '@angular/cdk/drag-drop';
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { filter } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { JobEnum } from '../../../_abstract_model/enum/job.enum';
import { Imports } from '../../../_abstract_model/types/_types';
import { hasHeroSkills, MAX_HERO_SKILL_LEVEL } from '../../../_abstract_model/types/hero-skill-levels';
import { CompactStepperComponent } from '../../../_shared/compact-stepper/compact-stepper.component';
import { CompactToggleComponent } from '../../../_shared/compact-toggle/compact-toggle.component';
import { NoteDialogComponent, NoteDialogData } from '../../../_shared/note-dialog/note-dialog.component';
import { CamperRow, CampingsStore, SpotRow } from '../campings.store';
import { canHost } from '../campings.util';

const angular_common: Imports = [NgOptimizedImage];
const components: Imports = [CompactStepperComponent, CompactToggleComponent];
const material_modules: Imports = [DragDropModule, MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule];

/** Campeur d'un lieu : place dans l'ordre, chance de survie, réglages de la nuit et consignes. À poser dans une liste `cdkDropList`. */
@Component({
    selector: 'mho-camping-camper',
    templateUrl: './camping-camper.component.html',
    styleUrls: ['./camping-camper.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules]
})
export class CampingCamperComponent {
    public readonly row: InputSignal<CamperRow> = input.required<CamperRow>();
    /** Rang dans le lieu, à partir de 0. */
    public readonly rank: InputSignal<number> = input.required<number>();

    protected readonly store: CampingsStore = inject(CampingsStore);
    private readonly dialog: MatDialog = inject(MatDialog);

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly MAX_HERO_SKILL_LEVEL: number = MAX_HERO_SKILL_LEVEL;
    /** Limite de l'API. */
    protected readonly MAX_OBJECTS: number = 30;

    protected readonly recluse_label: string = $localize`Capacité Repos (1 à 4) : Campeur pro et plafond en découlent. « ? » : inconnue, comptée sans`;
    protected readonly tomb_label: string = $localize`Tombe`;
    protected readonly vest_label: string = $localize`Tenue de camouflage`;

    protected readonly is_scout: Signal<boolean> = computed((): boolean => this.row().citizen?.job?.key === JobEnum.SCOUT.key);
    protected readonly has_recluse_level: Signal<boolean> = computed((): boolean => hasHeroSkills(this.row().citizen?.job));
    protected readonly planned_nights: Signal<number> = computed((): number => this.row().night?.plannedNights ?? 0);

    protected readonly campings_label: Signal<string> = computed((): string => this.planned_nights() === 0
        ? $localize`Nombre de campings déjà effectués`
        : $localize`Nombre de campings avant cette nuit (nuits du plan comprises : ${this.planned_nights()}:count:)`);

    protected readonly vest: Signal<boolean> = computed((): boolean => this.row().camper.vest ?? this.row().night?.vest ?? false);
    /** Les objets ou la tenue saisis remplacent ceux du sac. */
    protected readonly has_forced_bag: Signal<boolean> = computed((): boolean => this.row().camper.objects !== null || this.row().camper.vest !== null);
    protected readonly objects_label: Signal<string> = computed((): string => this.row().camper.objects === null
        ? $localize`Objets de camping, d'après le sac`
        : $localize`Objets de camping (saisis)`);

    /** Autres lieux où le déplacer. */
    protected readonly other_spots: Signal<SpotRow[]> = computed((): SpotRow[] => this.store.spots()
        .filter((spot: SpotRow): boolean => !spot.campers.some((camper: CamperRow): boolean => camper.camper.userId === this.row().camper.userId)
            && canHost(spot.spot, this.row().camper.userId)));

    /** Campings effectués avant cette nuit : les nuits du plan restent comptées à part. */
    protected setCampings(value: number): void {
        this.store.editCitizen(this.row().camper.userId, { campings: Math.max(0, value - this.planned_nights()) });
    }

    /** Pas de niveau 0 pour un héros : le compteur passe directement de « ? » à 1. */
    protected setRecluseLevel(value: number): void {
        const recluse_level: number | null = value === 0 ? (this.row().recluse_level === null ? 1 : null) : value;
        this.store.editCitizen(this.row().camper.userId, { recluse_level });
    }

    /** Revient aux objets et à la tenue du sac. */
    protected useBag(): void {
        this.store.updateCamper(this.row().camper.userId, { objects: null, vest: null });
    }

    protected editInstructions(): void {
        const { userId: user_id, instructions }: CamperRow['camper'] = this.row().camper;
        const data: NoteDialogData = { initialContent: instructions };
        this.dialog.open<NoteDialogComponent, NoteDialogData, string>(NoteDialogComponent, { data })
            .afterClosed()
            .pipe(filter((content: string | undefined): content is string => content !== undefined))
            .subscribe((content: string): void => this.store.updateCamper(user_id, { instructions: content.trim() || null }));
    }
}
