import { TestBed } from '@angular/core/testing';
import { Observable, of, Subscriber, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { TownContextService } from '../../_core/services/town-context.service';
import { BuildingUpgradesDTO } from '../../my-town/buildings/planning/building-upgrades.types';
import { HomeReferentialDTO } from '../../my-town/buildings/planning/home-referential.types';
import { BuildingPlansDTO, BuildingPlanStateDTO } from '../../my-town/buildings/planning/plan.types';
import { ItemEmotesDTO } from '../dto/item.dto';
import { RefinementViewDTO } from '../dto/refinement.dto';
import { BankInfo } from '../types/bank-info.class';
import { Building } from '../types/building.class';
import { Citizen } from '../types/citizen.class';
import { CitizenInfo } from '../types/citizen-info.class';
import { Estimations } from '../types/estimations.class';
import { EstimationsResult } from '../types/estimations-result.class';
import { Expedition } from '../types/expedition.class';
import { Item } from '../types/item.class';
import { ApiService } from './api.service';
import { BuildingPlanService } from './building-plan.service';
import { ExpeditionService } from './expedition.service';
import { DayAttack, PlanningDataService, PlanningDay, PlanningStatic } from './planning-data.service';
import { TownService } from './town.service';
import { TownStatisticsService } from './town-statistics.service';

describe('PlanningDataService', (): void => {
    const plans: BuildingPlansDTO = { access: { isCitizen: true, canEdit: true }, plans: [], itemValues: {}, settingsVersion: 0 };
    const state: BuildingPlanStateDTO = { buildings: [], defense: null };
    const homes: HomeReferentialDTO = { levels: [], upgrades: [] };
    const upgrades: BuildingUpgradesDTO = { 'small_gather_#00': { maxLevel: 5 } };
    const item_emotes: ItemEmotesDTO = { 'wire_#00': ':item_wire:' };
    const item: Item = Object.assign(new Item(), { id: 5, bank_count: 3 });
    const citizen: Citizen = Object.assign(new Citizen(), { id: 1, name: 'A' });
    const expedition: Expedition = new Expedition();

    const get_plans: Mock<() => Observable<BuildingPlansDTO>> = vi.fn();
    const get_state: Mock<() => Observable<BuildingPlanStateDTO>> = vi.fn();
    const get_home_referential: Mock<() => Observable<HomeReferentialDTO>> = vi.fn();
    const get_upgrades: Mock<() => Observable<BuildingUpgradesDTO>> = vi.fn();
    const get_buildings: Mock<() => Observable<Building[]>> = vi.fn();
    const get_items: Mock<() => Observable<Item[]>> = vi.fn();
    const get_item_emotes: Mock<() => Observable<ItemEmotesDTO>> = vi.fn();
    const get_citizens: Mock<() => Observable<CitizenInfo>> = vi.fn();
    const get_bank: Mock<() => Observable<BankInfo>> = vi.fn();
    const get_expeditions: Mock<(day: number) => Observable<Expedition[]>> = vi.fn();
    const get_refinement: Mock<(day: number) => Observable<RefinementViewDTO>> = vi.fn();
    const get_attack_calculation: Mock<(day: number, beta: boolean, quiet: boolean) => Observable<EstimationsResult>> = vi.fn();
    const get_estimations: Mock<(day: number, quiet: boolean) => Observable<Estimations>> = vi.fn();
    let service: PlanningDataService;

    beforeEach((): void => {
        vi.resetAllMocks();
        get_plans.mockReturnValue(of(plans));
        get_state.mockReturnValue(of(state));
        get_home_referential.mockReturnValue(of(homes));
        get_upgrades.mockReturnValue(of(upgrades));
        get_buildings.mockReturnValue(of([]));
        get_items.mockReturnValue(of([item]));
        get_item_emotes.mockReturnValue(of(item_emotes));
        get_citizens.mockReturnValue(of(Object.assign(new CitizenInfo(), { citizens: [citizen] })));
        get_bank.mockReturnValue(of(Object.assign(new BankInfo(), { items: [item] })));
        get_expeditions.mockReturnValue(of([expedition]));

        TestBed.configureTestingModule({
            providers: [
                { provide: BuildingPlanService, useValue: { getPlans: get_plans, getState: get_state, getHomeReferential: get_home_referential, getBuildingUpgrades: get_upgrades } },
                { provide: ApiService, useValue: { getBuildings: get_buildings, getItems: get_items, getItemEmotes: get_item_emotes } },
                { provide: TownService, useValue: { getCitizens: get_citizens, getBank: get_bank } },
                { provide: ExpeditionService, useValue: { getExpeditions: get_expeditions } },
                { provide: TownStatisticsService, useValue: { getRefinement: get_refinement, getAttackCalculation: get_attack_calculation, getEstimations: get_estimations } }
            ]
        });
        service = TestBed.inject(PlanningDataService);
    });

    it('loadStatic regroupe les huit sources', (): void => {
        let result: PlanningStatic | undefined;
        service.loadStatic().subscribe((loaded: PlanningStatic): void => {
            result = loaded;
        });

        expect(result?.plans).toBe(plans);
        expect(result?.state).toBe(state);
        expect(result?.homes).toBe(homes);
        expect(result?.buildings).toEqual([]);
        expect(result?.items).toEqual([item]);
        expect(result?.citizens).toEqual([citizen]);
        expect(result?.bank).toEqual([item]);
        expect(result?.upgrades).toBe(upgrades);
        expect(result?.item_emotes).toBe(item_emotes);
        expect(get_plans).toHaveBeenCalledTimes(1);
        expect(get_bank).toHaveBeenCalledTimes(1);
    });

    it('loadStatic en pré-ville : citoyens simulés à la place des citoyens reçus', (): void => {
        const context: TownContextService = TestBed.inject(TownContextService);
        context.setPreTownEditable(true);
        context.setSimulatedCitizens(3);
        let result: PlanningStatic | undefined;
        service.loadStatic().subscribe((loaded: PlanningStatic): void => {
            result = loaded;
        });

        expect(result?.citizens.map((loaded: Citizen): number => loaded.id)).toEqual([-1, -2, -3]);
        context.clear();
    });

    it('loadStatic émet même si les services ne complètent jamais leur flux', (): void => {
        const never_completing: <T>(value: T) => Observable<T> = <T>(value: T): Observable<T> => new Observable<T>((sub: Subscriber<T>): void => sub.next(value));
        get_plans.mockReturnValue(never_completing(plans));
        get_state.mockReturnValue(never_completing(state));
        get_home_referential.mockReturnValue(never_completing(homes));
        get_upgrades.mockReturnValue(never_completing(upgrades));
        get_buildings.mockReturnValue(never_completing<Building[]>([]));
        get_items.mockReturnValue(never_completing([item]));
        get_item_emotes.mockReturnValue(never_completing(item_emotes));
        get_citizens.mockReturnValue(never_completing(Object.assign(new CitizenInfo(), { citizens: [citizen] })));
        get_bank.mockReturnValue(never_completing(Object.assign(new BankInfo(), { items: [item] })));
        let result: PlanningStatic | undefined;
        service.loadStatic().subscribe((loaded: PlanningStatic): void => {
            result = loaded;
        });

        expect(result?.citizens).toEqual([citizen]);
    });

    it('loadDay émet même si les expéditions ne complètent jamais leur flux', (): void => {
        get_expeditions.mockReturnValue(new Observable<Expedition[]>((sub: Subscriber<unknown>): void => sub.next([expedition])));
        get_refinement.mockReturnValue(new Observable<RefinementViewDTO>((sub: Subscriber<unknown>): void => sub.next(<RefinementViewDTO>{ attackMax: 1450 })));
        let result: PlanningDay | undefined;
        service.loadDay(10).subscribe((loaded: PlanningDay): void => {
            result = loaded;
        });

        expect(result?.attack).toBe(1450);
    });

    it('loadDay renvoie les expéditions et l\'attaque maximale de l\'affinage', (): void => {
        get_refinement.mockReturnValue(of(<RefinementViewDTO>{ attackMin: 1400, attackMax: 1450 }));
        let result: PlanningDay | undefined;
        service.loadDay(10).subscribe((loaded: PlanningDay): void => {
            result = loaded;
        });

        expect(get_expeditions).toHaveBeenCalledWith(10);
        expect(get_refinement).toHaveBeenCalledWith(10);
        expect(result?.expeditions).toEqual([expedition]);
        expect(result?.attack).toBe(1450);
        expect(result?.attack_theoretical).toBe(false);
    });

    it('attackOf : affinage connu → refined', (): void => {
        get_refinement.mockReturnValue(of(<RefinementViewDTO>{ attackMin: 1400, attackMax: 1450 }));
        let result: DayAttack | undefined;
        service.attackOf(10).subscribe((loaded: DayAttack): void => {
            result = loaded;
        });

        expect(result).toEqual({ attack: 1450, kind: 'refined' });
    });

    it('attackOf : toutes les sources échouent → theoretical', (): void => {
        get_refinement.mockReturnValue(throwError((): Error => new Error('400')));
        get_attack_calculation.mockReturnValue(throwError((): Error => new Error('400')));
        get_estimations.mockReturnValue(throwError((): Error => new Error('404')));
        let result: DayAttack | undefined;
        service.attackOf(10).subscribe((loaded: DayAttack): void => {
            result = loaded;
        });

        expect(result).toEqual({ attack: 1464, kind: 'theoretical' });
    });

    it('loadDay retombe sur l\'attaque minimale quand le maximum est inconnu', (): void => {
        get_refinement.mockReturnValue(of(<RefinementViewDTO>{ attackMin: 1400, attackMax: null }));
        let result: PlanningDay | undefined;
        service.loadDay(10).subscribe((loaded: PlanningDay): void => {
            result = loaded;
        });

        expect(result?.attack).toBe(1400);
        expect(result?.attack_theoretical).toBe(false);
    });

    it('loadDay renvoie l\'attaque théorique sans faire échouer les expéditions quand toutes les sources échouent', (): void => {
        get_refinement.mockReturnValue(throwError((): Error => new Error('400')));
        get_attack_calculation.mockReturnValue(throwError((): Error => new Error('400')));
        get_estimations.mockReturnValue(throwError((): Error => new Error('404')));
        let result: PlanningDay | undefined;
        service.loadDay(10).subscribe((loaded: PlanningDay): void => {
            result = loaded;
        });

        expect(result?.attack).toBe(1464);
        expect(result?.attack_theoretical).toBe(true);
        expect(result?.expeditions).toEqual([expedition]);
    });

    describe('sans affinage', (): void => {
        const no_refinement: Observable<RefinementViewDTO> = of(<RefinementViewDTO>{ attackMin: null, attackMax: null });

        /**
         * Données renvoyées par loadDay.
         * @param {number} day Jour chargé.
         * @returns {PlanningDay | undefined} Données du jour.
         */
        function dayOf(day: number = 10): PlanningDay | undefined {
            let result: PlanningDay | undefined;
            service.loadDay(day).subscribe((loaded: PlanningDay): void => {
                result = loaded;
            });
            return result;
        }

        it('prend le max calculé', (): void => {
            get_refinement.mockReturnValue(no_refinement);
            get_attack_calculation.mockReturnValue(of(Object.assign(new EstimationsResult(), { result: { min: 1200, max: 1300 } })));

            const result: PlanningDay | undefined = dayOf();
            expect(result?.attack).toBe(1300);
            expect(result?.attack_theoretical).toBe(false);
            let attack: DayAttack | undefined;
            service.attackOf(10).subscribe((loaded: DayAttack): void => {
                attack = loaded;
            });
            expect(attack).toEqual({ attack: 1300, kind: 'estimated' });
            expect(get_attack_calculation).toHaveBeenCalledWith(10, false, true);
            expect(get_estimations).not.toHaveBeenCalled();
        });

        it('sans calcul, prend le max de l\'estimation TDG la plus précise', (): void => {
            get_refinement.mockReturnValue(throwError((): Error => new Error('400')));
            get_attack_calculation.mockReturnValue(throwError((): Error => new Error('400')));
            get_estimations.mockReturnValue(of(Object.assign(new Estimations(), {
                estim: { 33: { min: 900, max: 1500 }, 66: { min: 1000, max: 1400 }, 100: { min: undefined, max: undefined } }
            })));

            const result: PlanningDay | undefined = dayOf();
            expect(result?.attack).toBe(1400);
            expect(result?.attack_theoretical).toBe(false);
            let attack: DayAttack | undefined;
            service.attackOf(10).subscribe((loaded: DayAttack): void => {
                attack = loaded;
            });
            expect(attack).toEqual({ attack: 1400, kind: 'estimated' });
            expect(get_estimations).toHaveBeenCalledWith(10, true);
        });

        it('sans aucune estimation, attaque théorique max du jour', (): void => {
            get_refinement.mockReturnValue(no_refinement);
            get_attack_calculation.mockReturnValue(of(Object.assign(new EstimationsResult(), { result: { min: undefined, max: undefined } })));
            get_estimations.mockReturnValue(throwError((): Error => new Error('404')));

            const result: PlanningDay | undefined = dayOf();
            expect(result?.attack).toBe(1464);
            expect(result?.attack_theoretical).toBe(true);
        });

        it('jour 1 sans source : attaque théorique 38', (): void => {
            get_refinement.mockReturnValue(no_refinement);
            get_attack_calculation.mockReturnValue(throwError((): Error => new Error('400')));
            get_estimations.mockReturnValue(throwError((): Error => new Error('404')));

            const result: PlanningDay | undefined = dayOf(1);
            expect(result?.attack).toBe(38);
            expect(result?.attack_theoretical).toBe(true);
        });
    });
});
