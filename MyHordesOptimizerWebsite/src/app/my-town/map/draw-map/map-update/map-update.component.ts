import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import moment from 'moment';

import { DigsService } from '../../../../_abstract_model/services/digs.service';
import { TownService } from '../../../../_abstract_model/services/town.service';
import { Imports } from '../../../../_abstract_model/types/_types';
import { Cell } from '../../../../_abstract_model/types/cell.class';
import { Citizen } from '../../../../_abstract_model/types/citizen.class';
import { Dig } from '../../../../_abstract_model/types/dig.class';
import { Ruin } from '../../../../_abstract_model/types/ruin.class';
import { CitizensFromShortPipe } from '../../../../_core/pipes/citizens-from-short.pipe';
import { MapUpdateCellComponent } from './map-update-cell/map-update-cell.component';
import { MapUpdateCitizensComponent } from './map-update-citizens/map-update-citizens.component';
import { MapUpdateDigsComponent } from './map-update-digs/map-update-digs.component';
import { MapUpdateRuinComponent } from './map-update-ruin/map-update-ruin.component';

const angular_common: Imports = [CommonModule, FormsModule];
const components: Imports = [MapUpdateCellComponent, MapUpdateCitizensComponent, MapUpdateDigsComponent, MapUpdateRuinComponent];
const pipes: Imports = [CitizensFromShortPipe];
const material_modules: Imports = [MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule, MatTabsModule];

@Component({
    selector: 'mho-map-update',
    templateUrl: './map-update.component.html',
    styleUrls: ['./map-update.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class MapUpdateComponent implements OnInit {
    protected readonly data: MapUpdateData = inject<MapUpdateData>(MAT_DIALOG_DATA);

    /** La cellule potentiellement modifiée. Mutée uniquement depuis des événements du propre
     * template (two-way binding des sous-panneaux, ngModel) : reste un champ simple. */
    protected cell: Cell;
    /** Signal : réassigné depuis le subscribe de getDigs() (async) et lu par le propre template. */
    protected readonly digs: WritableSignal<Dig[] | undefined> = signal(undefined);
    /** Fouilles telles qu'enregistrées : celles retirées dans l'onglet sont supprimées à l'enregistrement. */
    private saved_digs: Dig[] = [];
    /** Citoyens présents à l'ouverture : l'enregistrement n'envoie que les ajouts et retraits. */
    private initial_citizen_ids: ReadonlySet<number> = new Set<number>(this.data.cell.citizens.map((citizen: Citizen): number => citizen.id));

    /** Miroir signal de `data.cell` : `data.cell` (objet injecté, pas un signal) est réassigné de
     * façon asynchrone dans saveCell() — sans ce miroir, les boutons [mat-dialog-close] resteraient
     * sur la valeur d'avant sauvegarde sous OnPush (la vue n'est marquée dirty par aucun événement
     * au moment de cette réassignation). */
    protected readonly dialog_close_cell: WritableSignal<Cell> = signal(this.data.cell);

    protected readonly locale: string = moment.locale();

    private readonly digs_service: DigsService = inject(DigsService);
    private readonly town_service: TownService = inject(TownService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);

    public constructor() {
        this.cell = new Cell({ ...this.data.cell.modelToDto() });
    }

    public ngOnInit(): void {
        this.digs_service
            .getDigs()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (digs: Dig[]): void => {
                    this.saved_digs = digs.filter((dig: Dig) => dig.x === this.cell.displayed_x && dig.y === this.cell.displayed_y);
                    this.digs.set([...this.saved_digs]);
                }
            });
    }

    protected saveCell(): void {
        this.town_service
            .saveCell(this.cell, this.initial_citizen_ids)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (): void => {
                    this.data.cell = new Cell({ ...this.cell.modelToDto() });
                    this.initial_citizen_ids = new Set<number>(this.data.cell.citizens.map((citizen: Citizen): number => citizen.id));
                    this.dialog_close_cell.set(this.data.cell);
                }
            });
        const current_digs: Dig[] = this.digs() ?? [];
        if (current_digs.length > 0) {
            this.digs_service
                .updateDig(current_digs)
                .pipe(takeUntilDestroyed(this.destroy_ref))
                .subscribe();
        }
        this.saved_digs
            .filter((dig: Dig): boolean => !current_digs.includes(dig))
            .forEach((removed_dig: Dig): void => {
                this.digs_service
                    .deleteDig(removed_dig)
                    .pipe(takeUntilDestroyed(this.destroy_ref))
                    .subscribe();
            });
        this.saved_digs = [...current_digs];
    }
}

export interface MapUpdateData {
    cell: Cell;
    ruin?: Ruin;
    all_citizens: Citizen[];
    all_ruins: Ruin[];
    /** Ville en chaos ou dévastée : les présents de la case se saisissent à la main. */
    positions_editable?: boolean;
}
