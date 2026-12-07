import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { DayAttack, PlanningDataService, PlanningDay, PlanningStatic } from '../../_abstract_model/services/planning-data.service';
import { NightwatchAttackService } from './nightwatch-attack.service';

function statics(plans: { day: number; isEffective: boolean; attackOverride: number | null }[]): PlanningStatic {
    return {
        plans: { access: { isCitizen: true, canEdit: true }, plans: plans.map((plan: { day: number; isEffective: boolean; attackOverride: number | null }): unknown => ({
            id: 1, day: plan.day, name: 'P', isEffective: plan.isEffective, content: { attackOverride: plan.attackOverride }
        })) }
    } as unknown as PlanningStatic;
}

describe('NightwatchAttackService', (): void => {
    let load_static: ReturnType<typeof vi.fn>;
    let load_day: ReturnType<typeof vi.fn>;

    function service(): NightwatchAttackService {
        TestBed.configureTestingModule({ providers: [{ provide: PlanningDataService, useValue: { loadStatic: load_static, loadDay: load_day } }] });
        return TestBed.inject(NightwatchAttackService);
    }

    async function attack(day: number): Promise<DayAttack> {
        return new Promise<DayAttack>((resolve: (value: DayAttack) => void): void => {
            service().attackOfDay(day).subscribe((value: DayAttack): void => resolve(value));
        });
    }

    beforeEach((): void => {
        load_static = vi.fn((): Observable<PlanningStatic> => of(statics([])));
        load_day = vi.fn((): Observable<PlanningDay> => of({ expeditions: [], attack: null, attack_theoretical: false }));
    });

    afterEach((): void => {
        TestBed.resetTestingModule();
    });

    it('surcharge du plan de chantiers effectif du jour, sans charger l\'estimation', async (): Promise<void> => {
        load_static.mockReturnValue(of(statics([{ day: 10, isEffective: true, attackOverride: 700 }])));

        expect(await attack(10)).toEqual({ attack: 700, theoretical: false });
        expect(load_day).not.toHaveBeenCalled();
    });

    it('un plan de chantiers non effectif ou d\'un autre jour est ignoré : repli sur l\'estimation', async (): Promise<void> => {
        load_static.mockReturnValue(of(statics([{ day: 10, isEffective: false, attackOverride: 700 }, { day: 11, isEffective: true, attackOverride: 800 }])));
        load_day.mockReturnValue(of({ expeditions: [], attack: 650, attack_theoretical: false }));

        expect(await attack(10)).toEqual({ attack: 650, theoretical: false });
        expect(load_day).toHaveBeenCalledWith(10);
    });

    it('repli théorique : signalé', async (): Promise<void> => {
        load_day.mockReturnValue(of({ expeditions: [], attack: 1464, attack_theoretical: true }));

        expect(await attack(10)).toEqual({ attack: 1464, theoretical: true });
    });

    it('aucun résultat : attaque nulle', async (): Promise<void> => {
        expect(await attack(10)).toEqual({ attack: null, theoretical: false });
    });

    it('échec de chargement : attaque nulle, jamais d\'erreur', async (): Promise<void> => {
        load_static.mockReturnValue(throwError((): Error => new Error('api')));

        expect(await attack(10)).toEqual({ attack: null, theoretical: false });
    });
});
