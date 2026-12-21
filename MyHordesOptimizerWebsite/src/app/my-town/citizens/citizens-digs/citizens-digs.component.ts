import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, EventEmitter, inject, OnInit, Signal, signal, viewChild, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTable, MatTableDataSource, MatTableModule } from '@angular/material/table';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { StandardColumn } from '../../../_abstract_model/interfaces';
import { DigsService } from '../../../_abstract_model/services/digs.service';
import { TownService } from '../../../_abstract_model/services/town.service';
import { Imports } from '../../../_abstract_model/types/_types';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../../_abstract_model/types/citizen-info.class';
import { Dig } from '../../../_abstract_model/types/dig.class';
import { TypedCellDefDirective } from '../../../_core/directives/typed-cell-def.directive';
import { ColumnIdPipe } from '../../../_core/pipes/column-id.pipe';
import { TownContextService } from '../../../_core/services/town-context.service';
import { getTown } from '../../../_core/utilities/localstorage.util';
import { createFilterReader } from '../../../_core/utilities/table-filter.util';
import { AvatarComponent } from '../../../_shared/avatar/avatar.component';
import { CitizenInfoComponent } from '../../../_shared/citizen-info/citizen-info.component';
import { DaySelectorComponent } from '../../../_shared/day-selector/day-selector.component';
import { DaysUpToPipe } from '../../../_shared/day-selector/days-up-to.pipe';
import { DigComponent } from '../../../_shared/dig/dig.component';
import { HeaderWithSelectFilterComponent } from '../../../_shared/lists/header-with-select-filter/header-with-select-filter.component';

const angular_common: Imports = [CommonModule];
const components: Imports = [AvatarComponent, DaySelectorComponent, DigComponent, HeaderWithSelectFilterComponent, CitizenInfoComponent];
const directives: Imports = [TypedCellDefDirective];
const pipes: Imports = [ColumnIdPipe, DaysUpToPipe];
const material_modules: Imports = [MatSortModule, MatTableModule];


@Component({
    selector: 'mho-citizens-digs',
    templateUrl: './citizens-digs.component.html',
    styleUrls: ['./citizens-digs.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...directives, ...material_modules, ...pipes]
})
export class CitizensDigsComponent implements OnInit {

    private readonly sort: Signal<MatSort | undefined> = viewChild(MatSort);
    public readonly table: Signal<MatTable<DigsByCitizen> | undefined> = viewChild(MatTable);

    /** La liste des citoyens. Signal : réassigné depuis le subscribe de getCitizens() et lu par le template. */
    protected readonly citizen_info: WritableSignal<CitizenInfo | undefined> = signal(undefined);
    /** La liste des fouilles */
    private digs!: Dig[];
    /** La datasource pour le tableau */
    protected datasource: MatTableDataSource<DigsByCitizen> = new MatTableDataSource();
    /** Le dossier dans lequel sont stockées les images */
    public readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    /** La locale */
    public readonly locale: string = moment.locale();
    /** La liste des citoyens a été mise à jour */
    protected citizen_filter_change: EventEmitter<void> = new EventEmitter<void>();
    /** La liste des colonnes */
    protected readonly columns: StandardColumn[] = [
        { id: 'avatar_name', header: $localize`Citoyen`, class: 'center', sticky: true },
        { id: 'today_digs', header: $localize`Fouilles du jour`, class: '' },
    ];
    protected readonly current_day: number = getTown()?.day || 1;
    /** Ville observée : les fouilles se consultent sans se modifier. */
    protected readonly is_readonly: Signal<boolean> = inject(TownContextService).isReadonly;
    protected filters: DigFilter = {
        selected_day: this.current_day,
        citizen: []
    };
    /** La fouille qu'on est en train de modifier */
    public dig_to_update!: Dig | undefined;

    private readonly digs_service: DigsService = inject(DigsService);
    private readonly town_service: TownService = inject(TownService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);

    public constructor() {
        // Le tableau (donc MatSort) n'existe qu'une fois citizen_info chargé (@if côté template) :
        // le viewChild ne se résout qu'à ce moment-là, jamais de façon synchrone dans ngOnInit.
        effect((): void => {
            const sort: MatSort | undefined = this.sort();
            if (sort) this.datasource.sort = sort;
        });
    }

    public ngOnInit(): void {
        this.datasource = new MatTableDataSource();

        this.createDigsByCitizenAndDay();
        this.citizen_filter_change
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe(() => {
                this.datasource.filter = JSON.stringify(this.filters);
                this.createDigsByCitizenAndDay();
            });

        this.datasource.filterPredicate = (data: DigsByCitizen, filter: string): boolean => this.customFilter(data, filter);
        this.getDigs();

        this.getCitizens();
    }

    protected deletedDig(dig_to_delete: Dig): void {
        const delete_dig: number = this.digs.findIndex((dig: Dig) => {
            return dig.cell_id === dig_to_delete?.cell_id
                && dig.digger_id === dig_to_delete?.digger_id
                && dig.day === dig_to_delete?.day;
        });
        this.digs.splice(delete_dig, 1);
        this.createDigsByCitizenAndDay();
    }

    protected updatedDig(new_digs: Dig[]): void {
        const replace_dig: number = this.digs.findIndex((dig: Dig) => {
            return dig.cell_id === new_digs[0].cell_id
                && dig.digger_id === new_digs[0].digger_id
                && dig.day === new_digs[0].day;
        });

        if (replace_dig > -1) {
            this.digs[replace_dig] = new_digs[0];
        } else {
            this.digs.push(new_digs[0]);
        }

        this.dig_to_update = undefined;
        this.createDigsByCitizenAndDay();
    }

    /** Filtre du tableau, désérialisé une fois par changement et non pour chaque ligne */
    private readonly read_filter: (filter: string) => DigFilter = createFilterReader<DigFilter>();

    /** Remplace la fonction qui vérifie si un élément doit être remonté par le filtre */
    private customFilter(data: DigsByCitizen, filter: string): boolean {
        const filter_object: DigFilter = this.read_filter(filter);
        if (!filter_object.citizen || filter_object.citizen.length === 0) return true;
        if (filter_object.citizen.some((citizen: Citizen) => citizen.id === data.citizen.id)) return true;
        return false;
    }

    private getDigs(): void {
        this.digs_service
            .getDigs()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (digs: Dig[]) => {
                    this.digs = digs;
                    this.createDigsByCitizenAndDay();
                }
            });
    }

    private createDigsByCitizenAndDay(): void {
        const citizen_info: CitizenInfo | undefined = this.citizen_info();
        if (this.digs && citizen_info) {

            this.datasource.data = [...citizen_info.citizens.map((citizen: Citizen) => {
                return {
                    citizen: citizen,
                    digs: this.digs.filter((dig: Dig) => dig.digger_id === citizen.id && dig.day === this.filters.selected_day)
                };
            })];
        }
    }

    private getCitizens(): void {
        this.town_service
            .getCitizens()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (citizen_info: CitizenInfo) => {
                    citizen_info.citizens = citizen_info.citizens.filter((citizen: Citizen) => !citizen.is_dead);
                    this.citizen_info.set(citizen_info);
                    this.createDigsByCitizenAndDay();
                }
            });
    }
}

interface DigsByCitizen {
    citizen: Citizen;
    digs: Dig[];
}

interface DigFilter {
    citizen: Citizen[];
    selected_day: number;
}
