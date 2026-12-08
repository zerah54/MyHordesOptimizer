import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { DayAttack, PlanningDataService } from '../../_abstract_model/services/planning-data.service';
import { NightwatchAttackService } from './nightwatch-attack.service';

describe('NightwatchAttackService', (): void => {
    let attack_of: ReturnType<typeof vi.fn>;
    let load_static: ReturnType<typeof vi.fn>;

    function service(): NightwatchAttackService {
        TestBed.configureTestingModule({ providers: [{ provide: PlanningDataService, useValue: { attackOf: attack_of, loadStatic: load_static } }] });
        return TestBed.inject(NightwatchAttackService);
    }

    async function attack(day: number): Promise<DayAttack> {
        return new Promise<DayAttack>((resolve: (value: DayAttack) => void): void => {
            service().attackOfDay(day).subscribe((value: DayAttack): void => resolve(value));
        });
    }

    beforeEach((): void => {
        attack_of = vi.fn((): Observable<DayAttack> => of({ attack: null, kind: null }));
        load_static = vi.fn();
    });

    afterEach((): void => {
        TestBed.resetTestingModule();
    });

    it('lit l\'attaque du jour seule, sans recharger les données de la page Chantiers', async (): Promise<void> => {
        attack_of.mockReturnValue(of({ attack: 650, kind: null }));

        expect(await attack(10)).toEqual({ attack: 650, kind: null });
        expect(attack_of).toHaveBeenCalledWith(10);
        expect(load_static).not.toHaveBeenCalled();
    });

    it('repli théorique : signalé', async (): Promise<void> => {
        attack_of.mockReturnValue(of({ attack: 1464, kind: 'theoretical' }));

        expect(await attack(10)).toEqual({ attack: 1464, kind: 'theoretical' });
    });

    it('échec de chargement : attaque nulle, jamais d\'erreur', async (): Promise<void> => {
        attack_of.mockReturnValue(throwError((): Error => new Error('api')));

        expect(await attack(10)).toEqual({ attack: null, kind: null });
    });
});
