import { computed, DestroyRef, inject, Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, map, merge, Observable, startWith, Subject, switchMap } from 'rxjs';

import { RealtimeCampingPlansService } from '../../_abstract_model/realtime-services/realtime-camping-plans.service';
import { CampingPlanService } from '../../_abstract_model/services/camping-plan.service';
import { Me } from '../../_abstract_model/types/me.class';
import { TownContextService } from '../../_core/services/town-context.service';
import { getTown, user } from '../../_core/utilities/localstorage.util';
import { CampingDayDTO, CampingDeletedDayDTO, CampingNightDTO, CampingPlanDTO, CampingPlansDTO } from '../campings/campings.types';
import { MyCampingPlace, myCampingPlace, retainedNight, retainedSimulationId } from './my-camping.util';

/** Nuit dont le calcul est à lire. */
interface NightRef {
    readonly simulation_id: number;
    readonly day: number;
}

/**
 * Ma place dans la nuit de camping retenue pour un jour, tenue à jour par le hub des campings. Fourni par la page « Mon programme »
 * (jamais `providedIn: 'root'` : il ouvre le hub temps réel).
 */
@Injectable()
export class MyCampingStore {
    private readonly plan_service: CampingPlanService = inject(CampingPlanService);
    private readonly realtime: RealtimeCampingPlansService = inject(RealtimeCampingPlansService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly is_readonly_town: boolean = inject(TownContextService).isReadonly();
    /** Ville de la page, relevée à l'ouverture. */
    private readonly map_id: number | null = getTown()?.town_id ?? null;

    private readonly day: WritableSignal<number | null> = signal<number | null>(null);
    private readonly plans: WritableSignal<CampingPlansDTO | null> = signal<CampingPlansDTO | null>(null);
    private readonly last_night: WritableSignal<CampingNightDTO | null> = signal<CampingNightDTO | null>(null);
    /** Le calcul est à relire sans que la nuit affichée ait changé. */
    private readonly refresh_night: Subject<void> = new Subject<void>();

    /** Nuit retenue pour le jour affiché ; nulle si rien n'est prévu, ou tant que les plans ne sont pas lus. */
    public readonly plan: Signal<CampingPlanDTO | null> = computed((): CampingPlanDTO | null => {
        const plans: CampingPlansDTO | null = this.plans();
        const day: number | null = this.day();
        return plans === null || day === null ? null : retainedNight(plans, day);
    });

    /** Ma place ; nulle si je ne suis dans aucun lieu. */
    public readonly place: Signal<MyCampingPlace | null> = computed((): MyCampingPlace | null => {
        const plan: CampingPlanDTO | null = this.plan();
        const me: Me | null = user();
        return plan === null || me === null ? null : myCampingPlace(plan, +me.id);
    });

    /** Calcul de la nuit affichée ; nul tant qu'il manque. */
    public readonly night: Signal<CampingNightDTO | null> = computed((): CampingNightDTO | null => {
        const night: CampingNightDTO | null = this.last_night();
        return night?.day === this.day() ? night : null;
    });

    private readonly night_ref: Signal<NightRef | null> = computed((): NightRef | null => {
        const simulation_id: number | null = retainedSimulationId(this.plans()?.simulations ?? []);
        const day: number | null = this.day();
        return simulation_id === null || day === null || this.place() === null ? null : { simulation_id, day };
    }, { equal: (previous: NightRef | null, current: NightRef | null): boolean => previous?.simulation_id === current?.simulation_id && previous?.day === current?.day });

    public constructor() {
        toObservable(this.night_ref).pipe(
            switchMap((ref: NightRef | null): Observable<NightRef | null> => this.refresh_night.pipe(startWith(undefined), map((): NightRef | null => ref))),
            switchMap((ref: NightRef | null): Observable<CampingNightDTO> => ref === null || this.map_id === null ? EMPTY
                : this.plan_service.getNight(this.map_id, ref.simulation_id, ref.day).pipe(catchError((): Observable<never> => EMPTY))),
            takeUntilDestroyed()
        ).subscribe((night: CampingNightDTO): void => this.last_night.set(night));

        if (!this.is_readonly_town) {
            this.realtime.day_saved$.pipe(takeUntilDestroyed()).subscribe((day: CampingDayDTO): void => this.applyDay(day));
            this.realtime.day_deleted$.pipe(takeUntilDestroyed()).subscribe((night: CampingDeletedDayDTO): void => this.forgetDay(night));
            merge(this.realtime.simulations_changed$, this.realtime.reconnected$).pipe(takeUntilDestroyed()).subscribe((): void => this.load());
        }
    }

    /** Lit les nuits de la ville ; en cas d'échec, celles déjà lues restent (message affiché par l'intercepteur). */
    public load(): void {
        if (this.map_id === null) {
            return;
        }
        this.plan_service.getPlans(this.map_id).pipe(catchError((): Observable<never> => EMPTY), takeUntilDestroyed(this.destroy_ref))
            .subscribe((plans: CampingPlansDTO): void => {
                this.plans.set(plans);
                this.refresh_night.next();
                if (!this.is_readonly_town) {
                    void this.realtime.ensureTown().catch((error: unknown): void => console.warn('EnsureTown', error));
                }
            });
    }

    public showDay(day: number): void {
        this.day.set(day);
    }

    private applyDay({ plan, night }: CampingDayDTO): void {
        this.replaceDay({ simulationId: plan.simulationId, day: plan.day }, [plan]);
        if (this.plan() === plan) {
            this.last_night.set(night);
        } else if (plan.day < (this.day() ?? 0)) {
            // Une nuit antérieure compte dans mes campings et dans l'aménagement des lieux.
            this.refresh_night.next();
        }
    }

    private forgetDay(night: CampingDeletedDayDTO): void {
        this.replaceDay(night, []);
    }

    private replaceDay({ simulationId: simulation_id, day }: Pick<CampingPlanDTO, 'simulationId' | 'day'>, replacement: readonly CampingPlanDTO[]): void {
        this.plans.update((dto: CampingPlansDTO | null): CampingPlansDTO | null => dto === null ? null : {
            ...dto,
            plans: [...dto.plans.filter((plan: CampingPlanDTO): boolean => plan.day !== day || plan.simulationId !== simulation_id), ...replacement]
        });
    }
}
