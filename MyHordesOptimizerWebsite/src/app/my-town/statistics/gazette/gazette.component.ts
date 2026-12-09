import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Params, RouterLink } from '@angular/router';
import moment from 'moment';
import { catchError, EMPTY, Observable, of } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { GazetteDeathDTO, GazetteEvolutionDTO, TownGazetteDayDTO } from '../../../_abstract_model/dto/town-gazette-day.dto';
import { Direction } from '../../../_abstract_model/enum/direction.enum';
import { ApiService } from '../../../_abstract_model/services/api.service';
import { TownStatisticsService } from '../../../_abstract_model/services/town-statistics.service';
import { Dictionary, Imports } from '../../../_abstract_model/types/_types';
import { Building } from '../../../_abstract_model/types/building.class';
import { CauseOfDeath } from '../../../_abstract_model/types/cause-of-death.class';
import { DEEP_LINK_PARAMS } from '../../../_core/utilities/deep-link.util';
import { localizedLabel } from '../../../_core/utilities/string.utils';
import { CompassRoseComponent } from '../../../_shared/compass-rose/compass-rose.component';
import { GazetteRegenChartsComponent } from './gazette-regen-charts.component';

const angular_common: Imports = [RouterLink];
const components: Imports = [CompassRoseComponent, GazetteRegenChartsComponent];
const material_modules: Imports = [MatButtonModule, MatIconModule, MatTableModule, MatTooltipModule];

/** Un mort annoncé par la gazette, avec sa cause. */
interface GazetteDeathRow {
    name: string;
    cause: CauseOfDeath | null;
}

/** Direction de régénération : sélection de la rose et nom en toutes lettres. */
interface GazetteRegen {
    zone: Dictionary<boolean>;
    label: string;
}

/** Une ligne du tableau : un jour de la gazette prêt à afficher. */
interface GazetteRow {
    day: TownGazetteDayDTO;
    deaths: GazetteDeathRow[];
    evolutions: string[];
    evolutions_range: string | null;
    /** Chantiers construits depuis la capture précédente (libellés) ; vide si aucun ou inconnu. */
    built: string[];
    /** Chantiers détruits depuis la capture précédente (libellés) ; vide si aucun ou inconnu. */
    destroyed: string[];
    regen: GazetteRegen | null;
    query_params: Params;
}

@Component({
    selector: 'mho-gazette',
    templateUrl: './gazette.component.html',
    styleUrls: ['./gazette.component.scss'],
    imports: [...angular_common, ...components, ...material_modules],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GazetteComponent implements OnInit {

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly columns: string[] = ['day', 'attack', 'defense', 'waterLost', 'deaths', 'evolutions', 'regen', 'links'];

    private readonly town_statistics_service: TownStatisticsService = inject(TownStatisticsService);
    private readonly api: ApiService = inject(ApiService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);

    private readonly days: WritableSignal<TownGazetteDayDTO[]> = signal([]);
    /** Jours dépliés : chantiers construits et détruits affichés sous la ligne. */
    protected readonly expanded: WritableSignal<ReadonlySet<number>> = signal(new Set<number>());
    /** Vrai une fois la gazette reçue : les graphiques ne sont construits qu'avec leurs données. */
    protected readonly loaded: WritableSignal<boolean> = signal(false);
    private readonly buildings: Signal<Building[]> = toSignal(this.api.getBuildings().pipe(catchError((): Observable<Building[]> => of([]))), { initialValue: [] });

    /** Jours dont la direction de régénération est connue, source des graphiques. */
    protected readonly days_with_direction: Signal<TownGazetteDayDTO[]> = computed((): TownGazetteDayDTO[] =>
        this.days().filter((day: TownGazetteDayDTO): boolean => day.regenDirection !== null));

    /** Lignes du tableau, du jour le plus récent au plus ancien. */
    protected readonly rows: Signal<GazetteRow[]> = computed((): GazetteRow[] => {
        const locale: string = moment.locale();
        const labels: Dictionary<string> = {};
        this.buildings().forEach((building: Building): void => { labels[building.uid] = localizedLabel(building.label, locale) || building.uid; });
        return [...this.days()]
            .sort((a: TownGazetteDayDTO, b: TownGazetteDayDTO): number => b.day - a.day)
            .map((day: TownGazetteDayDTO): GazetteRow => ({
                day,
                deaths: day.deaths.map((death: GazetteDeathDTO): GazetteDeathRow => ({ name: death.name, cause: death.causeOfDeath ? new CauseOfDeath(death.causeOfDeath) : null })),
                evolutions: day.evolutions.map((evolution: GazetteEvolutionDTO): string => {
                    const label: string = labels[evolution.buildingUid] ?? evolution.buildingUid;
                    return $localize`${label}:label: niv. ${evolution.level}:level:`;
                }),
                evolutions_range: day.evolutionsSinceDay !== null && day.evolutions.length > 0
                    ? $localize`entre le jour ${day.evolutionsSinceDay}:since: et le jour ${day.day}:day:` : null,
                built: (day.built ?? []).map((uid: string): string => labels[uid] ?? uid),
                destroyed: (day.destroyed ?? []).map((uid: string): string => labels[uid] ?? uid),
                regen: GazetteComponent.regen(day.regenDirection),
                query_params: { [DEEP_LINK_PARAMS.day]: day.day }
            }));
    });

    /** Charge les jours de la gazette. */
    public ngOnInit(): void {
        this.town_statistics_service.getGazette().pipe(catchError((): Observable<TownGazetteDayDTO[]> => EMPTY), takeUntilDestroyed(this.destroy_ref))
            .subscribe((days: TownGazetteDayDTO[]): void => {
                this.days.set(days);
                this.loaded.set(true);
            });
    }

    /**
     * Déplie ou replie les chantiers d'un jour.
     * @param {number} day Jour de la gazette.
     */
    protected toggle(day: number): void {
        this.expanded.update((expanded: ReadonlySet<number>): ReadonlySet<number> => {
            const next: Set<number> = new Set<number>(expanded);
            if (!next.delete(day)) {
                next.add(day);
            }
            return next;
        });
    }

    /** Rose des vents du jour (les huit directions, seule celle du jour à vrai) et nom de la direction. */
    private static regen(key: string | null): GazetteRegen | null {
        const direction: Direction | undefined = key === null ? undefined : Direction.getByKey<Direction>(key);
        if (direction === undefined) return null;
        const zone: Dictionary<boolean> = {};
        Direction.getAllValues<Direction>().forEach((value: Direction): void => { zone[value.key] = value.key === direction.key; });
        return { zone, label: direction.getLabel() };
    }
}
