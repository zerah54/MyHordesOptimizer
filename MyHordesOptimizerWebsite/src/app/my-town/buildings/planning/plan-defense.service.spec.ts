import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { PlanningDataService, PlanningDay, PlanningStatic } from '../../../_abstract_model/services/planning-data.service';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { BuildingPlanDTO, emptyPlanContent } from './plan.types';
import { PlanDefenseService } from './plan-defense.service';

function plan(id: number, day: number, def: number): BuildingPlanDTO {
    return {
        id, day, name: `Plan ${id}`, isEffective: true, version: 1, authorId: 1, authorName: null, lastUpdateInfo: null,
        content: { ...emptyPlanContent(), defenseSources: [{ label: 'Pièges', pa: 0, def, qty: 1 }] }
    };
}

function staticData(plans: BuildingPlanDTO[]): PlanningStatic {
    return {
        plans: { access: { isCitizen: true, canEdit: true }, plans, itemValues: {}, settingsVersion: 1 },
        state: {
            buildings: [],
            defense: { total: 1000, base: null, buildings: null, upgrades: null, items: null, itemsMul: null, citizenHomes: null, citizenGuardians: null, watchmen: null, souls: null, temp: 0, cadavers: null, bonus: null }
        },
        buildings: [],
        items: [],
        homes: { levels: [], upgrades: [] },
        citizens: [Object.assign(new Citizen(), { id: 1, name: 'A', is_dead: false })],
        bank: [],
        upgrades: {},
        item_emotes: {}
    };
}

describe('PlanDefenseService', (): void => {
    let load_static: () => Observable<PlanningStatic>;
    let service: PlanDefenseService;

    beforeEach((): void => {
        load_static = (): Observable<PlanningStatic> => of(staticData([plan(7, 10, 30), plan(8, 11, 40)]));
        TestBed.configureTestingModule({
            providers: [{
                provide: PlanningDataService, useValue: {
                    loadStatic: (): Observable<PlanningStatic> => load_static(),
                    loadDay: (): Observable<PlanningDay> => of({ expeditions: [], attack: null, attack_theoretical: false })
                }
            }]
        });
        service = TestBed.inject(PlanDefenseService);
    });

    it('défense projetée d\'un plan du jour courant', (): void => {
        let result: number | null | undefined;
        service.projectedDefense(7, 10).subscribe((value: number | null): void => {
            result = value;
        });
        expect(result).toBe(1030);
    });

    it('plan d\'un jour à venir : évalué en chaînant depuis le jour courant', (): void => {
        let result: number | null | undefined;
        service.projectedDefense(8, 10).subscribe((value: number | null): void => {
            result = value;
        });
        expect(result).toBeGreaterThan(1000);
    });

    it('plan introuvable ou passé : nul', (): void => {
        const results: (number | null)[] = [];
        service.projectedDefense(99, 10).subscribe((value: number | null): void => {
            results.push(value);
        });
        service.projectedDefense(7, 11).subscribe((value: number | null): void => {
            results.push(value);
        });
        expect(results).toEqual([null, null]);
    });

    it('échec du chargement : nul', (): void => {
        load_static = (): Observable<PlanningStatic> => throwError((): Error => new Error('boom'));
        let result: number | null | undefined;
        service.projectedDefense(7, 10).subscribe((value: number | null): void => {
            result = value;
        });
        expect(result).toBeNull();
    });
});
