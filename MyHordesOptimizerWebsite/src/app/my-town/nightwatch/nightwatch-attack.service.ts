import { inject, Injectable } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';

import { DayAttack, PlanningDataService } from '../../_abstract_model/services/planning-data.service';

const UNKNOWN_ATTACK: DayAttack = { attack: null, kind: null };

/** Attaque d'un jour lue par le site (affinée, calculée, estimée ou théorique) ; la surcharge des Chantiers est appliquée par le store. */
@Injectable({ providedIn: 'root' })
export class NightwatchAttackService {

    private readonly data_service: PlanningDataService = inject(PlanningDataService);

    /**
     * Attaque estimée d'un jour.
     * @param {number} day Jour de la veille.
     * @returns {Observable<DayAttack>} Émet une fois ; attaque nulle seulement en cas d'échec de chargement.
     */
    public attackOfDay(day: number): Observable<DayAttack> {
        return this.data_service.attackOf(day).pipe(catchError((): Observable<DayAttack> => of(UNKNOWN_ATTACK)));
    }
}
