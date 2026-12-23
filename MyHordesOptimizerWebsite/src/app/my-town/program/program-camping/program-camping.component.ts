import { ChangeDetectionStrategy, Component, computed, input, InputSignal, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { Imports } from '../../../_abstract_model/types/_types';
import { Cell } from '../../../_abstract_model/types/cell.class';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { Ruin } from '../../../_abstract_model/types/ruin.class';
import { Town } from '../../../_abstract_model/types/town.class';
import { CampingCamperNightDTO, CampingNightDTO, CampingSpotCamperDTO } from '../../campings/campings.types';
import { ChanceView, chanceView } from '../../campings/campings.util';
import { cellCoordinates, placeOf } from '../../campings/campings-cells.util';
import { cellKey } from '../../expeditions/expedition-orders/expedition-orders.util';
import { camperNight, MyCampingPlace } from '../my-camping.util';

const angular_common: Imports = [RouterLink];
const material_modules: Imports = [MatButtonModule, MatIconModule, MatTooltipModule];

/** Case du lieu de camping. */
interface PlaceView {
    readonly name: string;
    readonly coordinates: string;
    readonly nb_km: number;
}

/** Campeur du lieu, dans l'ordre de cachette. */
interface CamperView {
    readonly user_id: number;
    readonly name: string;
    readonly is_me: boolean;
}

/** Consignes de camping du citoyen connecté : où dormir, dans quel ordre se cacher, quoi préparer. */
@Component({
    selector: 'mho-program-camping',
    templateUrl: './program-camping.component.html',
    styleUrls: ['./program-camping.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...material_modules]
})
export class ProgramCampingComponent {
    public readonly place: InputSignal<MyCampingPlace> = input.required<MyCampingPlace>();
    /** Calcul de la nuit ; nul tant qu'il manque. */
    public readonly night: InputSignal<CampingNightDTO | null> = input.required<CampingNightDTO | null>();
    public readonly day: InputSignal<number> = input.required<number>();
    public readonly map: InputSignal<Town | undefined> = input.required<Town | undefined>();
    public readonly ruins: InputSignal<readonly Ruin[]> = input.required<readonly Ruin[]>();
    public readonly citizens: InputSignal<readonly Citizen[]> = input.required<readonly Citizen[]>();

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    private readonly locale: string = moment.locale();

    protected readonly me: Signal<CampingSpotCamperDTO> = computed((): CampingSpotCamperDTO => this.place().spot.campers[this.place().rank]);
    private readonly my_night: Signal<CampingCamperNightDTO | null> = computed((): CampingCamperNightDTO | null => camperNight(this.night(), this.me().userId));

    protected readonly cell: Signal<PlaceView | null> = computed((): PlaceView | null => {
        const key: string = cellKey(this.place().spot);
        const cell: Cell | undefined = this.map()?.cells.find((candidate: Cell): boolean => cellKey(candidate) === key);
        return cell === undefined ? null : {
            name: placeOf(cell, this.ruins().find((ruin: Ruin): boolean => ruin.id === cell.ruin_id), this.locale),
            coordinates: cellCoordinates(cell),
            nb_km: cell.nb_km
        };
    });

    protected readonly campers: Signal<CamperView[]> = computed((): CamperView[] => this.place().spot.campers.map((camper: CampingSpotCamperDTO): CamperView => ({
        user_id: camper.userId,
        name: this.citizens().find((citizen: Citizen): boolean => citizen.id === camper.userId)?.name ?? '?',
        is_me: camper.userId === this.me().userId
    })));

    /** Objets de camping à porter : ceux du plan, sinon ceux du sac. */
    protected readonly objects: Signal<number> = computed((): number => this.me().objects ?? this.my_night()?.objects ?? 0);
    protected readonly vest: Signal<boolean> = computed((): boolean => this.me().vest ?? this.my_night()?.vest ?? false);

    protected readonly chance: Signal<ChanceView | null> = computed((): ChanceView | null => {
        const night: CampingCamperNightDTO | null = this.my_night();
        return night === null || night.odds === null ? null : chanceView(night.odds, this.locale);
    });
}
