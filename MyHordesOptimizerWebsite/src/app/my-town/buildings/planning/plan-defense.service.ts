import { inject, Injectable } from '@angular/core';
import moment from 'moment';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { PlanningDataService, PlanningDay, PlanningStatic } from '../../../_abstract_model/services/planning-data.service';
import { getTown } from '../../../_core/utilities/localstorage.util';
import { BuildingPlanDTO } from './plan.types';
import { evaluatePlanChain, PlanningContext, planPoolContext } from './plan-inputs.util';

/** Défense projetée d'une proposition de chantiers, avec l'évaluation de la page Chantiers. */
@Injectable({ providedIn: 'root' })
export class PlanDefenseService {

    private readonly data_service: PlanningDataService = inject(PlanningDataService);

    /**
     * Défense projetée au soir du jour de la proposition, chaînée depuis le jour courant.
     * @param {number} plan_id Proposition.
     * @param {number} current_day Jour courant de la ville.
     * @returns {Observable<number | null>} Émet une fois ; nulle pour une proposition introuvable, d'un jour passé ou en cas d'échec.
     */
    public projectedDefense(plan_id: number, current_day: number): Observable<number | null> {
        return this.data_service.loadStatic().pipe(
            switchMap((data: PlanningStatic): Observable<number | null> => {
                const plan: BuildingPlanDTO | undefined = data.plans.plans.find((candidate: BuildingPlanDTO): boolean => candidate.id === plan_id);
                if (plan === undefined || plan.day < current_day) {
                    return of(null);
                }
                const days: number[] = Array.from({ length: plan.day - current_day + 1 }, (_: unknown, index: number): number => current_day + index);
                return forkJoin(days.map((day: number): Observable<PlanningDay> => this.data_service.loadDay(day).pipe(
                    catchError((): Observable<PlanningDay> => of({ expeditions: [], attack: null, attack_theoretical: false }))
                ))).pipe(map((loaded: PlanningDay[]): number | null => {
                    const locale: string = moment.locale();
                    const context: PlanningContext = {
                        data,
                        days: new Map<number, PlanningDay>(days.map((day: number, index: number): [number, PlanningDay] => [day, loaded[index]])),
                        hard_mode: getTown()?.town_type === 'PANDE',
                        locale
                    };
                    return evaluatePlanChain(context, current_day, plan.day, plan.content, planPoolContext(data, plan.content, locale), getTown()?.is_chaos === true)?.projectedDefense ?? null;
                }));
            }),
            catchError((): Observable<null> => of(null))
        );
    }
}
