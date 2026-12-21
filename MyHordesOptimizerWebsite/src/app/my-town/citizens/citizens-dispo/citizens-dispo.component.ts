import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, EventEmitter, inject, OnInit, Signal, signal, viewChild, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTable, MatTableDataSource, MatTableModule } from '@angular/material/table';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { StandardColumn } from '../../../_abstract_model/interfaces';
import { TownService } from '../../../_abstract_model/services/town.service';
import { Imports } from '../../../_abstract_model/types/_types';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../../_abstract_model/types/citizen-info.class';
import { Dig } from '../../../_abstract_model/types/dig.class';
import { TypedCellDefDirective } from '../../../_core/directives/typed-cell-def.directive';
import { ColumnIdPipe } from '../../../_core/pipes/column-id.pipe';
import { getTown } from '../../../_core/utilities/localstorage.util';
import { createFilterReader } from '../../../_core/utilities/table-filter.util';
import { AvatarComponent } from '../../../_shared/avatar/avatar.component';
import { CitizenInfoComponent } from '../../../_shared/citizen-info/citizen-info.component';
import { DaySelectorComponent } from '../../../_shared/day-selector/day-selector.component';
import { DaysUpToPipe } from '../../../_shared/day-selector/days-up-to.pipe';
import { HeaderWithSelectFilterComponent } from '../../../_shared/lists/header-with-select-filter/header-with-select-filter.component';

const angular_common: Imports = [CommonModule];
const components: Imports = [AvatarComponent, DaySelectorComponent, HeaderWithSelectFilterComponent, CitizenInfoComponent];
const directives: Imports = [TypedCellDefDirective];
const pipes: Imports = [ColumnIdPipe, DaysUpToPipe];
const material_modules: Imports = [MatSortModule, MatTableModule];


@Component({
    selector: 'mho-citizens-dispo',
    templateUrl: './citizens-dispo.component.html',
    styleUrls: ['./citizens-dispo.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...directives, ...material_modules, ...pipes]
})
export class CitizensDispoComponent implements OnInit {

    private readonly sort: Signal<MatSort | undefined> = viewChild(MatSort);
    public readonly table: Signal<MatTable<DispoByCitizen> | undefined> = viewChild(MatTable);

    /** La liste des citoyens. Signal : réassigné depuis le subscribe de getCitizens() et lu par le template. */
    protected readonly citizen_info: WritableSignal<CitizenInfo | undefined> = signal(undefined);
    /** La datasource pour le tableau */
    protected datasource: MatTableDataSource<DispoByCitizen> = new MatTableDataSource();
    /** Le dossier dans lequel sont stockées les images */
    public readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    /** La locale */
    public readonly locale: string = moment.locale();
    /** La liste des citoyens a été mise à jour */
    protected citizen_filter_change: EventEmitter<void> = new EventEmitter<void>();
    /** La liste des colonnes */
    protected readonly columns: StandardColumn[] = [
        { id: 'avatar_name', header: $localize`Citoyen`, class: 'center' },
        { id: 'today_dispo', header: $localize`Disponibilités du jour`, class: '' },
    ];
    protected readonly current_day: number = getTown()?.day || 1;
    protected filters: DispoFilter = {
        selected_day: this.current_day,
        citizen: []
    };

    private town_service: TownService = inject(TownService);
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

        this.citizen_filter_change
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe(() => {
                this.datasource.filter = JSON.stringify(this.filters);
            });

        this.datasource.filterPredicate = (data: DispoByCitizen, filter: string): boolean => this.customFilter(data, filter);

        this.getCitizens();
    }

    /** Dernier jour proposé : le lendemain du jour affiché, sans limite dans le futur. */
    protected lastDay(): number {
        return Math.max(this.current_day, this.filters.selected_day) + 1;
    }

    /** Filtre du tableau, désérialisé une fois par changement et non pour chaque ligne */
    private readonly read_filter: (filter: string) => DispoFilter = createFilterReader<DispoFilter>();

    /** Remplace la fonction qui vérifie si un élément doit être remonté par le filtre */
    private customFilter(data: DispoByCitizen, filter: string): boolean {
        const filter_object: DispoFilter = this.read_filter(filter);
        if (!filter_object.citizen || filter_object.citizen.length === 0) return true;
        if (filter_object.citizen.some((citizen: Citizen) => citizen.id === data.citizen.id)) return true;
        return false;
    }

    private getCitizens(): void {
        this.town_service
            .getCitizens()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((citizen_info: CitizenInfo) => {
                citizen_info.citizens = citizen_info.citizens.filter((citizen: Citizen) => !citizen.is_dead);
                this.citizen_info.set(citizen_info);
            });
    }
}

interface DispoByCitizen {
    citizen: Citizen;
    dispo: Dig[];
}

interface DispoFilter {
    citizen: Citizen[];
    selected_day: number;
}
