import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, switchMap } from 'rxjs';

import { DayAttack, PlanningDataService, PlanningDay, PlanningStatic } from '../../_abstract_model/services/planning-data.service';
import { BuildingPlanDTO } from '../buildings/planning/plan.types';

const UNKNOWN_ATTACK: DayAttack = { attack: null, theoretical: false };

/** Attaque d'un jour, lue comme le plan de chantiers : surcharge du plan de chantiers effectif, sinon attaque du jour du site (affinée, calculée, estimée ou théorique). */
@Injectable({ providedIn: 'root' })
export class NightwatchAttackService {

    private readonly data_service: PlanningDataService = inject(PlanningDataService);

    /**
     * Attaque estimée d'un jour.
     * @param {number} day Jour de la veille.
     * @returns {Observable<DayAttack>} Émet une fois ; attaque nulle seulement en cas d'échec de chargement.
     */
    public attackOfDay(day: number): Observable<DayAttack> {
        return this.data_service.loadStatic().pipe(
            switchMap((data: PlanningStatic): Observable<DayAttack> => {
                const override: number | null | undefined = data.plans.plans
                    .find((plan: BuildingPlanDTO): boolean => plan.day === day && plan.isEffective)?.content.attackOverride;
                return override !== null && override !== undefined
                    ? of({ attack: override, theoretical: false })
                    : this.data_service.loadDay(day).pipe(map((loaded: PlanningDay): DayAttack => ({ attack: loaded.attack, theoretical: loaded.attack_theoretical })));
            }),
            catchError((): Observable<DayAttack> => of(UNKNOWN_ATTACK))
        );
    }
}
