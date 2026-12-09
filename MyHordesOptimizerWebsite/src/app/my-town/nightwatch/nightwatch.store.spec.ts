import { HttpErrorResponse } from '@angular/common/http';
import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap, DefaultUrlSerializer, Params, Router, UrlTree } from '@angular/router';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import type { Mock, MockInstance } from 'vitest';

import { TownGazetteDayDTO } from '../../_abstract_model/dto/town-gazette-day.dto';
import { PlanLockDTO } from '../../_abstract_model/realtime-services/realtime-building-plans.service';
import { RealtimeNightwatchPlansService } from '../../_abstract_model/realtime-services/realtime-nightwatch-plans.service';
import { ApiService } from '../../_abstract_model/services/api.service';
import { BuildingPlanService } from '../../_abstract_model/services/building-plan.service';
import { NightwatchPlanService } from '../../_abstract_model/services/nightwatch-plan.service';
import { DayAttack } from '../../_abstract_model/services/planning-data.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { TownStatisticsService } from '../../_abstract_model/services/town-statistics.service';
import { Building } from '../../_abstract_model/types/building.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../_abstract_model/types/citizen-info.class';
import { Item } from '../../_abstract_model/types/item.class';
import { Me } from '../../_abstract_model/types/me.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { SnackbarService } from '../../_core/services/snackbar.service';
import { TownContextService } from '../../_core/services/town-context.service';
import { setObservedTown, setTown, setUser } from '../../_core/utilities/localstorage.util';
import { displayedBagCapacity } from '../../_shared/bag/bag-capacity.util';
import {
    BuildingPlanContentDTO,
    BuildingPlanDTO,
    BuildingPlansDTO,
    BuildingPlanStateDTO,
    emptyPlanContent,
    TownDefenseStateDTO
} from '../buildings/planning/plan.types';
import { NIGHTWATCH_AUTOSAVE_DELAY_MS, NightwatchStore, SimulationDayView } from './nightwatch.store';
import {
    emptyNightwatchContent,
    NightwatchCitizenStateDTO,
    NightwatchItemDefDTO,
    NightwatchPlanDTO,
    NightwatchPlanRequestDTO,
    NightwatchPlansDTO,
    NightwatchReferentialDTO,
    NightwatchSimulationDTO,
    NightwatchSimulationRequestDTO,
    NightwatchStateDTO,
    NightwatchWatcherDTO
} from './nightwatch.types';
import { NightwatchAttackService } from './nightwatch-attack.service';
import { BuildingNeeds, NightwatchBuildingNeedsService } from './stock-tab/building-needs.service';

const TODAY: number = 10;
/** Joueur connecté. */
const ME: number = 1;

/** Doublure du hub de la page : flux à déclencher à la main, appels espionnés. */
interface FakeRealtime {
    plan_saved$: Subject<NightwatchPlanDTO>;
    plan_deleted$: Subject<number>;
    plan_lock_changed$: Subject<PlanLockDTO>;
    reconnected$: Subject<void>;
    simulations_changed$: Subject<void>;
    connectionId: Mock<() => string | null>;
    acquirePlanLock: Mock<(plan_id: number) => Promise<PlanLockDTO>>;
    takePlanLock: Mock<(plan_id: number) => Promise<PlanLockDTO>>;
    releasePlanLock: Mock<(plan_id: number) => Promise<void>>;
    getPlanLocks: Mock<() => Promise<PlanLockDTO[]>>;
    ensureTown: Mock<() => Promise<void>>;
}

function mineLock(plan_id: number): PlanLockDTO {
    return { planId: plan_id, holderUserId: ME, holderConnectionId: 'conn-me' };
}

function bobLock(plan_id: number): PlanLockDTO {
    return { planId: plan_id, holderUserId: 2, holderConnectionId: 'conn-bob' };
}

/** Hub qui accorde toujours la main à la connexion `conn-me`. */
function fakeRealtime(): FakeRealtime {
    return {
        plan_saved$: new Subject<NightwatchPlanDTO>(),
        plan_deleted$: new Subject<number>(),
        plan_lock_changed$: new Subject<PlanLockDTO>(),
        reconnected$: new Subject<void>(),
        simulations_changed$: new Subject<void>(),
        connectionId: vi.fn((): string | null => 'conn-me'),
        acquirePlanLock: vi.fn((plan_id: number): Promise<PlanLockDTO> => Promise.resolve(mineLock(plan_id))),
        takePlanLock: vi.fn((plan_id: number): Promise<PlanLockDTO> => Promise.resolve(mineLock(plan_id))),
        releasePlanLock: vi.fn((): Promise<void> => Promise.resolve()),
        getPlanLocks: vi.fn((): Promise<PlanLockDTO[]> => Promise.resolve([])),
        ensureTown: vi.fn((): Promise<void> => Promise.resolve())
    };
}

/** Laisse aboutir les promesses en attente (prise de main, enregistrement). */
async function settle(): Promise<void> {
    await vi.advanceTimersByTimeAsync(0);
}

/** Scénario retenu qui porte les propositions des tests. */
const SIM_ID: number = 50;

/** Scénario de test, retenu pour la ville. */
function simulation(overrides: Partial<NightwatchSimulationDTO> = {}): NightwatchSimulationDTO {
    return { id: SIM_ID, name: 'Sim', lastDay: TODAY + 1, stock: { 5: 2 }, isRetained: true, version: 1, lastUpdateInfo: null, ...overrides };
}

function plan(overrides: Partial<NightwatchPlanDTO> = {}): NightwatchPlanDTO {
    return {
        id: 7, day: TODAY, name: 'Plan A', isEffective: true, isRetained: true, simulationId: SIM_ID, version: 3, authorId: 9, authorName: 'Zerah',
        content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: [], items: { 5: 1 } }] },
        lastUpdateInfo: null, ...overrides
    };
}

/** Quatre propositions effectives passées où veille le citoyen 1 : 4 veilles réelles. */
function history(): NightwatchPlanDTO[] {
    return [1, 2, 3, 4].map((ago: number): NightwatchPlanDTO => plan({ id: 80 + ago, day: TODAY - ago }));
}

function plans_dto(plans: NightwatchPlanDTO[], can_edit: boolean = true): NightwatchPlansDTO {
    return { access: { isCitizen: true, canEdit: can_edit }, plans, simulations: [simulation({ lastDay: 50 })] };
}

function citizen(user_id: number, name: string, overrides: Partial<NightwatchCitizenStateDTO> = {}): NightwatchCitizenStateDTO {
    return {
        userId: user_id, name, isShunned: false, isGhoul: false, isDrugged: false, isDrunk: false, isThirsty: false, isImmune: false, isTerrorised: false, isDehydrated: false, isAddict: false, isInfected: false, isHungOver: false, isWounded: false, isHealed: false,
        bag: {}, bagBroken: {}, chest: {}, chestBroken: {}, ...overrides
    };
}

function state(overrides: Partial<NightwatchStateDTO> = {}): NightwatchStateDTO {
    return {
        citizens: [citizen(1, 'A', { bag: { 5: 1 } }), citizen(2, 'Bob'), citizen(3, 'C')],
        bank: { 5: 2 }, bankBroken: {}, desert: {}, desertBroken: {},
        roundPathLevel: 0, hasGuardRoom: false, hasSprinkler: false, builtBuildingUids: ['small_armor_#00'],
        townIsPanda: false, pastWatches: { 1: 4 }, ...overrides
    };
}

function referential(): NightwatchReferentialDTO {
    return {
        baseRisk: 0.08, fatigue: [0, 0.01, 0.04, 0.09, 0.2], fatiguePro: [0], statuses: {},
        items: { 5: { defense: 5, usage: 'single', repairPa: 0, repairPaSource: '', isEssential: false, batteries: 0, water: 0, watchImpact: 0, cumulative: false, source: 'game' } },
        watcherCapByRoundPathLevel: { 0: 2 }, roundPathLevel3Bonus: 0.01, guardRoomBonus: 0.05, sprinklerMalus: 0.04, bathBonus: 0.01,
        discourseDefense: 15, itemDefenseRequiresBuildingUid: 'small_armor_#00', defenseBonuses: []
    };
}

function http_error(status: number): Observable<never> {
    return throwError((): HttpErrorResponse => new HttpErrorResponse({ status }));
}

/**
 * Propositions de Chantiers portant chacune une surcharge d'attaque.
 * @param {{ day: number; isEffective: boolean; attackOverride: number | null }[]} overrides Jour, effectivité et attaque saisie de chaque proposition.
 * @returns {BuildingPlansDTO} Propositions.
 */
function attackOverridePlans(overrides: { day: number; isEffective: boolean; attackOverride: number | null }[]): BuildingPlansDTO {
    return {
        access: { isCitizen: true, canEdit: true }, itemValues: {}, settingsVersion: 1,
        plans: overrides.map((override: { day: number; isEffective: boolean; attackOverride: number | null }, index: number): BuildingPlanDTO => ({
            id: 90 + index, day: override.day, name: 'C', isEffective: override.isEffective, version: 1, lastUpdateInfo: null,
            content: { ...emptyPlanContent(), attackOverride: override.attackOverride }
        } as BuildingPlanDTO))
    } as BuildingPlansDTO;
}

/** Attaque connue (non théorique). */
function known(attack: number | null): DayAttack {
    return { attack, kind: attack === null ? null : 'estimated' };
}

describe('NightwatchStore', (): void => {
    /** Paramètres de l'URL de la page. */
    let query_params: Params = {};
    const navigate_by_url: Mock = vi.fn();
    const get_plans: Mock<(map_id?: number) => Observable<NightwatchPlansDTO>> = vi.fn();
    const get_referential: Mock<() => Observable<NightwatchReferentialDTO>> = vi.fn();
    const get_state: Mock<(day: number, map_id?: number) => Observable<NightwatchStateDTO>> = vi.fn();
    const save_plan: Mock<(request: NightwatchPlanRequestDTO, connection_id: string | null, map_id?: number) => Observable<NightwatchPlanDTO>> = vi.fn();
    const retain_simulation: Mock<(id: number, connection_id: string | null, map_id?: number) => Observable<NightwatchSimulationDTO>> = vi.fn();
    const set_plan_watcher: Mock<(plan_id: number, user_id: number, enrolled: boolean, connection_id: string | null, map_id?: number) => Observable<NightwatchPlanDTO>> = vi.fn();
    let realtime: FakeRealtime;
    const attack_of_day: Mock<(day: number) => Observable<DayAttack>> = vi.fn();
    const get_building_plans: Mock<() => Observable<BuildingPlansDTO>> = vi.fn();
    const get_building_state: Mock<(silent?: boolean, map_id?: number) => Observable<BuildingPlanStateDTO>> = vi.fn();
    const save_simulation: Mock<(request: NightwatchSimulationRequestDTO, connection_id: string | null, map_id?: number) => Observable<NightwatchSimulationDTO>> = vi.fn();
    const duplicate_simulation: Mock<(id: number, name: string, connection_id: string | null, map_id?: number) => Observable<NightwatchSimulationDTO>> = vi.fn();
    const delete_simulation: Mock<(id: number, connection_id: string | null, map_id?: number) => Observable<void>> = vi.fn();
    const get_buildings: Mock<() => Observable<Building[]>> = vi.fn();
    const get_items: Mock<() => Observable<Item[]>> = vi.fn();
    const get_citizens: Mock<() => Observable<CitizenInfo>> = vi.fn();
    const get_gazette: Mock<(quiet?: boolean) => Observable<TownGazetteDayDTO[]>> = vi.fn();
    const needs_of_day: Mock<(day: number, current_day: number) => Observable<BuildingNeeds>> = vi.fn();
    let snackbar: { warningSnackbar: Mock<(message: string) => void>; errorSnackbar: Mock<(message: string) => void> };
    let store: NightwatchStore;

    /** Doublures communes des services du store. */
    function fakes(): Provider[] {
        return [
            { provide: RealtimeNightwatchPlansService, useValue: realtime },
            { provide: SnackbarService, useValue: snackbar },
            { provide: NightwatchAttackService, useValue: { attackOfDay: attack_of_day } },
            { provide: NightwatchBuildingNeedsService, useValue: { needsOfDay: needs_of_day } },
            { provide: BuildingPlanService, useValue: { getPlans: get_building_plans, getState: get_building_state } },
            { provide: ApiService, useValue: { getBuildings: get_buildings, getItems: get_items } },
            { provide: TownService, useValue: { getCitizens: get_citizens } },
            { provide: TownStatisticsService, useValue: { getGazette: get_gazette } },
            { provide: Router, useValue: { routerState: { snapshot: { root: { queryParamMap: convertToParamMap(query_params) } } }, url: '/', parseUrl: (url: string): UrlTree => new DefaultUrlSerializer().parse(url), navigateByUrl: navigate_by_url } },
            { provide: NightwatchPlanService, useValue: { getPlans: get_plans, getReferential: get_referential, getState: get_state, savePlan: save_plan, retainSimulation: retain_simulation,
                                                          setPlanWatcher: set_plan_watcher, saveSimulation: save_simulation, duplicateSimulation: duplicate_simulation, deleteSimulation: delete_simulation } }
        ];
    }

    function create(dto: NightwatchPlansDTO = plans_dto([plan()])): NightwatchStore {
        get_plans.mockReturnValue(of(dto));
        TestBed.configureTestingModule({
            providers: [
                NightwatchStore,
                ...fakes()
            ]
        });
        const created: NightwatchStore = TestBed.inject(NightwatchStore);
        created.load();
        return created;
    }

    beforeEach((): void => {
        vi.useFakeTimers();
        vi.resetAllMocks();
        TestBed.resetTestingModule();
        query_params = {};
        setTown(Object.assign(new TownDetails(), { town_id: 42, day: TODAY, town_type: 'RNE' }));
        setUser(Object.assign(new Me(), { id: ME }));
        get_referential.mockReturnValue(of(referential()));
        get_state.mockImplementation((): Observable<NightwatchStateDTO> => of(state()));
        // Écritures sans réponse par défaut : la sortie du store (destruction du module) peut encore enregistrer.
        save_plan.mockReturnValue(NEVER);
        realtime = fakeRealtime();
        snackbar = { warningSnackbar: vi.fn(), errorSnackbar: vi.fn() };
        attack_of_day.mockReturnValue(of(known(null)));
        get_building_plans.mockReturnValue(NEVER);
        get_building_state.mockReturnValue(of({ buildings: [], defense: null }));
        save_simulation.mockReturnValue(NEVER);
        duplicate_simulation.mockReturnValue(NEVER);
        delete_simulation.mockReturnValue(NEVER);
        get_buildings.mockReturnValue(of([Object.assign(new Building(), { id: 1, uid: 'wall' })]));
        get_citizens.mockReturnValue(NEVER);
        get_gazette.mockReturnValue(of([]));
        get_items.mockReturnValue(of([]));
        needs_of_day.mockReturnValue(of({ status: 'ready', needs: [] }));
    });

    afterEach((): void => {
        vi.useRealTimers();
        setObservedTown(null);
        setTown(null);
        setUser(null);
    });

    it('load : un échec de ensureTown est journalisé sans rejet non géré ni relecture des mains', async (): Promise<void> => {
        const warn: MockInstance = vi.spyOn(console, 'warn').mockImplementation((): void => undefined);
        realtime.ensureTown.mockRejectedValue(new Error('hub'));

        store = create();
        await settle();

        expect(warn).toHaveBeenCalledWith('EnsureTown', expect.any(Error));
        expect(realtime.getPlanLocks).not.toHaveBeenCalled();
        expect(store.loading()).toBe(false);
        warn.mockRestore();
    });

    it('load : sélectionne la proposition effective du jour et en fait une copie de travail', (): void => {
        store = create();

        expect(store.selected_day()).toBe(TODAY);
        expect(store.selected_plan()?.id).toBe(7);
        expect(store.draft()).toEqual(plan().content);
        expect(store.draft()).not.toBe(store.selected_plan()?.content);
        expect(store.dirty()).toBe(false);
        expect(store.days()).toContain(TODAY + 7);
    });

    it('propose les jours de J1 à J50', (): void => {
        store = create();

        expect(store.days()[0]).toBe(1);
        expect(store.days()[store.days().length - 1]).toBe(50);
    });

    it('load : ouvre le jour et la proposition du lien (?day=&plan=)', (): void => {
        query_params = { day: String(TODAY + 2), plan: '9' };
        store = create(plans_dto([plan(), plan({ id: 8, day: TODAY + 2 }), plan({ id: 9, day: TODAY + 2, isEffective: false, isRetained: false })]));

        expect(store.selected_day()).toBe(TODAY + 2);
        expect(store.selected_plan()?.id).toBe(9);
    });

    it('l\'URL suit le jour et la proposition affichés', async (): Promise<void> => {
        store = create(plans_dto([plan(), plan({ id: 8, day: TODAY + 2 })]));
        TestBed.tick();
        expect(navigate_by_url.mock.calls.at(-1)?.[0].toString()).toBe('/?day=10&plan=7');

        store.selectDay(TODAY + 2);
        TestBed.tick();

        expect(navigate_by_url.mock.calls.at(-1)?.[0].toString()).toBe('/?day=12&plan=8');
        expect(navigate_by_url.mock.calls.at(-1)?.[1]).toEqual({ replaceUrl: true });
        await settle();
    });

    describe('niveau Endurant (sac)', (): void => {
        it('lu dans les citoyens de la ville ; inconnu pour un citoyen absent', (): void => {
            const citizens: CitizenInfo = new CitizenInfo();
            citizens.citizens = [Object.assign(new Citizen(), { id: 2, hero_skills: { s: null, u: null, p: null, e: 3, r: null } })];
            get_citizens.mockReturnValue(of(citizens));
            store = create();

            expect(store.enduranceLevel(2)).toBe(3);
            expect(store.enduranceLevel(9)).toBeNull();
        });

        it('citoyens indisponibles : inconnu, sans exception', (): void => {
            get_citizens.mockReturnValue(throwError((): Error => new Error('ko')));
            const warn: MockInstance = vi.spyOn(console, 'warn').mockImplementation((): void => undefined);
            store = create();

            expect(store.enduranceLevel(2)).toBeNull();
            warn.mockRestore();
        });
    });

    describe('chantiers prévus par la page Chantiers', (): void => {
        /** Propositions de Chantiers : mur au programme de la proposition effective du jour donné. */
        function buildingPlans(plan_day: number): BuildingPlansDTO {
            const content: BuildingPlanContentDTO = { ...emptyPlanContent(), programs: { banned: [], regular: [{ buildingId: 1, kind: 'build', mode: 'leave', targetRemaining: 5 }] } };
            return { access: { isCitizen: true, canEdit: true }, plans: [{ id: 70, day: plan_day, name: 'C', isEffective: true, version: 1, content, lastUpdateInfo: null } as BuildingPlanDTO], itemValues: {}, settingsVersion: 1 } as BuildingPlansDTO;
        }

        it('compte les chantiers au programme jusqu\'au jour affiché, rien pour un jour passé ; relit les Chantiers au changement de jour', (): void => {
            get_building_plans.mockReturnValue(of(buildingPlans(TODAY)));
            store = create(plans_dto([plan(), plan({ id: 8, day: TODAY - 1 })]));

            expect(store.planned_buildings()?.built_uids.has('wall')).toBe(true);
            expect(store.planned_buildings()?.plan_id).toBe(70);
            expect(store.building_plans_of_day().map((candidate: BuildingPlanDTO): number => candidate.id)).toEqual([70]);
            store.selectDay(TODAY - 1);
            expect(store.planned_buildings()).toBeNull();
            expect(get_building_plans).toHaveBeenCalledTimes(2);
        });

        it('sans le référentiel des chantiers : rien de prévu (état réel de la ville)', (): void => {
            get_buildings.mockReturnValue(throwError((): Error => new Error('ko')));
            const warn: MockInstance = vi.spyOn(console, 'warn').mockImplementation((): void => undefined);
            store = create();

            expect(store.planned_buildings()).toBeNull();
            warn.mockRestore();
        });

        it('retient la proposition de Chantiers choisie dans la copie de travail', async (): Promise<void> => {
            store = create();

            store.setBuildingPlan(70);

            expect(store.draft()?.buildingPlanId).toBe(70);
            await settle();
        });
    });

    describe('droit d\'écriture', (): void => {
        it('un jour passé reste modifiable (rattrapage) mais signalé comme passé', async (): Promise<void> => {
            store = create(plans_dto([plan(), plan({ id: 8, day: TODAY - 1 })]));
            expect(store.is_past_day()).toBe(false);

            store.selectDay(TODAY - 1);
            expect(store.selected_plan()?.id).toBe(8);
            expect(store.is_past_day()).toBe(true);
            expect(store.can_write()).toBe(true);
            store.addWatcher(3);
            expect(store.dirty()).toBe(true);
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            expect(save_plan.mock.calls[0][0]).toMatchObject({ id: 8, day: TODAY - 1 });
        });

        it('jour passé sans proposition : la première modification crée la proposition', async (): Promise<void> => {
            store = create();
            store.selectDay(TODAY - 3);

            store.addWatcher(3);
            await settle();

            expect(save_plan.mock.calls[0][0]).toMatchObject({ day: TODAY - 3, simulationId: SIM_ID });
        });

        it('jour passé : la base enregistrée de chaque veilleur est renvoyée telle quelle, même après une copie depuis un autre jour', async (): Promise<void> => {
            store = create(plans_dto([
                plan({ content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: [], items: {}, baseStatuses: ['drunk'] },
                                                                          { userId: 2, statuses: [], items: {} }] } }),
                plan({ id: 8, day: TODAY - 1, content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: [], items: {}, baseStatuses: ['wounded'] }] } })
            ]));
            store.selectDay(TODAY - 1);

            store.copyPlanFromDay(TODAY);
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

            const sent: NightwatchWatcherDTO[] = save_plan.mock.calls[0][0].content.watchers;
            expect(sent.map((watcher: NightwatchWatcherDTO): string[] | null | undefined => watcher.baseStatuses)).toEqual([['wounded'], null]);
        });

        it('jour passé : retirer un veilleur de la proposition effective change aussitôt la fatigue des jours suivants', (): void => {
            store = create(plans_dto([
                plan({ id: 8, day: TODAY - 2 }), plan({ id: 9, day: TODAY - 1 }), plan()
            ]));
            store.selectSimulation(SIM_ID);
            expect(store.simulation_days()[2].watchers[0].risk).toBe(0.08 + 0.04);

            store.selectDay(TODAY - 1);
            store.removeWatcher(1);

            expect(store.simulation_days()[2].watchers[0].risk).toBe(0.08 + 0.01);
        });

        it('un non-citoyen ne peut pas écrire', (): void => {
            store = create(plans_dto([plan()], false));
            expect(store.can_write()).toBe(false);
        });
    });

    describe('jour sans proposition', (): void => {
        it('affiche un brouillon vide sans rien enregistrer', async (): Promise<void> => {
            store = create();
            store.selectDay(TODAY + 1);
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

            expect(store.selected_plan()).toBeNull();
            expect(store.draft()).toEqual(emptyNightwatchContent());
            expect(store.can_edit()).toBe(true);
            expect(save_plan).not.toHaveBeenCalled();
        });

        it('la première modification crée la proposition avec le contenu modifié et la sélectionne', async (): Promise<void> => {
            store = create();
            store.selectDay(TODAY + 1);
            const created: NightwatchPlanDTO = plan({ id: 20, day: TODAY + 1, name: 'Plan', version: 1, isEffective: false,
                                                      content: { ...emptyNightwatchContent(), watchers: [{ userId: 3, statuses: [], items: {} }] } });
            save_plan.mockReturnValue(of(created));

            store.addWatcher(3);
            await settle();

            expect(save_plan).toHaveBeenCalledTimes(1);
            const request: NightwatchPlanRequestDTO = save_plan.mock.calls[0][0];
            expect(request).toMatchObject({ day: TODAY + 1, name: 'Plan', simulationId: SIM_ID });
            expect(request.id).toBeUndefined();
            expect(request.content.watchers.map((watcher: NightwatchWatcherDTO): number => watcher.userId)).toEqual([3]);
            expect(store.selected_day()).toBe(TODAY + 1);
            expect(store.selected_plan()?.id).toBe(20);
            expect(store.dirty()).toBe(false);
        });

        it('modifications pendant la création : enregistrées ensuite sur la proposition créée', async (): Promise<void> => {
            store = create();
            store.selectDay(TODAY + 1);
            const response: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
            save_plan.mockReturnValueOnce(response).mockReturnValue(NEVER);

            store.addWatcher(3);
            store.addWatcher(4);
            expect(save_plan).toHaveBeenCalledTimes(1);
            response.next(plan({ id: 20, day: TODAY + 1, version: 1, isEffective: false,
                                 content: { ...emptyNightwatchContent(), watchers: [{ userId: 3, statuses: [], items: {} }] } }));
            response.complete();
            await settle();

            expect(store.selected_plan()?.id).toBe(20);
            expect(store.draft()?.watchers.map((watcher: NightwatchWatcherDTO): number => watcher.userId)).toEqual([3, 4]);
            expect(store.dirty()).toBe(true);
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            expect(save_plan.mock.calls[1][0]).toMatchObject({ id: 20, version: 1 });
        });

        it('création qui échoue sur une proposition déjà créée ailleurs : bascule sur celle-ci', async (): Promise<void> => {
            store = create();
            store.selectDay(TODAY + 1);
            save_plan.mockReturnValue(http_error(500));
            get_plans.mockReturnValue(of(plans_dto([plan(), plan({ id: 21, day: TODAY + 1, isEffective: false })])));

            store.addWatcher(3);
            await settle();

            expect(store.selected_plan()?.id).toBe(21);
            expect(store.dirty()).toBe(false);
        });

        it('proposition créée par une autre connexion sur le jour affiché : le brouillon vierge la suit', (): void => {
            store = create();
            store.selectDay(TODAY + 1);

            realtime.plan_saved$.next(plan({ id: 21, day: TODAY + 1, isEffective: false }));

            expect(store.selected_plan()?.id).toBe(21);
        });

        it('aucune création sans droit d\'écriture', async (): Promise<void> => {
            store = create(plans_dto([plan()], false));
            store.selectDay(TODAY + 1);

            store.addWatcher(3);
            await settle();

            expect(save_plan).not.toHaveBeenCalled();
        });
    });

    describe('enregistrement automatique', (): void => {
        it('part après 400 ms avec la version lue, puis chaîne la version de la réponse', async (): Promise<void> => {
            store = create();
            save_plan.mockImplementation((request: NightwatchPlanRequestDTO): Observable<NightwatchPlanDTO> =>
                of(plan({ version: (request.version ?? 0) + 1, content: request.content })));

            store.setInstructions('a');
            expect(store.save_state()).toBe('pending');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS - 1);
            expect(save_plan).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);

            expect(save_plan).toHaveBeenCalledTimes(1);
            expect(save_plan.mock.calls[0][0]).toMatchObject({ id: 7, version: 3, day: TODAY });
            expect(store.save_state()).toBe('saved');
            expect(store.dirty()).toBe(false);

            store.setInstructions('b');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

            expect(save_plan.mock.calls[1][0]).toMatchObject({ id: 7, version: 4 });
        });

        it('une rafale de modifications ne produit qu\'un enregistrement', async (): Promise<void> => {
            store = create();
            store.setInstructions('a');
            await vi.advanceTimersByTimeAsync(200);
            store.setInstructions('ab');
            await vi.advanceTimersByTimeAsync(200);
            expect(save_plan).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(200);

            expect(save_plan).toHaveBeenCalledTimes(1);
            expect(save_plan.mock.calls[0][0].content.instructions).toBe('ab');
        });

        it('une seule écriture à la fois : une modification pendant l\'envoi attend la réponse et repart avec sa version', async (): Promise<void> => {
            store = create();
            const first: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
            save_plan.mockReturnValueOnce(first);
            store.setInstructions('a');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            store.setInstructions('b');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            expect(save_plan).toHaveBeenCalledTimes(1);

            save_plan.mockImplementation((request: NightwatchPlanRequestDTO): Observable<NightwatchPlanDTO> => of(plan({ version: (request.version ?? 0) + 1, content: request.content })));
            first.next(plan({ version: 4, content: { ...emptyNightwatchContent(), instructions: 'a' } }));
            first.complete();
            await settle();

            expect(save_plan).toHaveBeenCalledTimes(2);
            expect(save_plan.mock.calls[1][0]).toMatchObject({ version: 4 });
            expect(save_plan.mock.calls[1][0].content.instructions).toBe('b');
        });
    });

    describe('sortie vers une autre ville', (): void => {
        it('sortie : l\'enregistrement part sur la ville de la page, pas sur celle que le contexte désigne alors', async (): Promise<void> => {
            const PSEUDO_MAP_ID: number = 1_000_000_007;
            setObservedTown(Object.assign(new TownDetails(), { town_id: PSEUDO_MAP_ID, day: TODAY, town_type: 'RNE' }));
            store = create();
            const first: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
            save_plan.mockReturnValueOnce(first);
            store.setInstructions('a');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            store.setInstructions('b');

            // La page est détruite (écriture en cours), puis le contexte de pré-ville est effacé, avant la fin de l'écriture.
            TestBed.resetTestingModule();
            setObservedTown(null);
            save_plan.mockReturnValue(NEVER);
            first.next(plan({ version: 4, content: { ...emptyNightwatchContent(), instructions: 'a' } }));
            first.complete();
            await settle();

            expect(save_plan).toHaveBeenCalledTimes(2);
            expect(save_plan.mock.calls[1][2]).toBe(PSEUDO_MAP_ID);
        });

        it('sortie avec un 409 : la relecture des propositions vise la ville de la page', async (): Promise<void> => {
            const PSEUDO_MAP_ID: number = 1_000_000_007;
            setObservedTown(Object.assign(new TownDetails(), { town_id: PSEUDO_MAP_ID, day: TODAY, town_type: 'RNE' }));
            store = create();
            const first: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
            save_plan.mockReturnValueOnce(first);
            store.setInstructions('a');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            get_plans.mockClear();
            get_plans.mockReturnValue(NEVER);

            TestBed.resetTestingModule();
            setObservedTown(null);
            first.error(new HttpErrorResponse({ status: 409 }));
            await settle();

            expect(get_plans).toHaveBeenCalledTimes(1);
            expect(get_plans).toHaveBeenCalledWith(PSEUDO_MAP_ID);
        });

        it('sans ville connue à l\'ouverture, les appels restent sur la ville du contexte à l\'appel', (): void => {
            setTown(null);
            store = create();

            expect(get_plans).toHaveBeenCalledWith(undefined);
        });
    });

    describe('verrou', (): void => {
        it('prend la main à la première modification', async (): Promise<void> => {
            store = create();
            expect(store.lock()).toEqual({ kind: 'free' });

            store.setInstructions('a');
            store.setInstructions('b');
            await settle();

            expect(realtime.acquirePlanLock).toHaveBeenCalledTimes(1);
            expect(realtime.acquirePlanLock).toHaveBeenCalledWith(7);
            expect(store.lock()).toEqual({ kind: 'mine' });
        });

        it('main tenue par un autre (423 à la prise) : modification annulée, proposition rechargée, auteur prévenu', async (): Promise<void> => {
            realtime.acquirePlanLock.mockResolvedValue(bobLock(7));
            store = create();
            get_plans.mockReturnValue(of(plans_dto([plan({ version: 4, content: { ...emptyNightwatchContent(), instructions: 'Bob' } })])));

            store.setInstructions('moi');
            await settle();

            expect(store.draft()?.instructions).toBe('Bob');
            expect(store.dirty()).toBe(false);
            expect(store.can_edit()).toBe(false);
            expect(store.lock()).toEqual({ kind: 'other', userId: 2, sameUser: false });
            expect(snackbar.warningSnackbar).toHaveBeenCalledWith('Bob modifie déjà cette proposition');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            expect(save_plan).not.toHaveBeenCalled();
        });
    });

    describe('conflits', (): void => {
        it('409 (version périmée) : conflit signalé, copie de travail conservée, version rechargée', async (): Promise<void> => {
            store = create();
            store.setInstructions('moi');
            save_plan.mockReturnValue(http_error(409));
            get_plans.mockReturnValue(of(plans_dto([plan({ version: 5, authorName: 'Bob', content: { ...emptyNightwatchContent(), instructions: 'Bob' } })])));

            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

            expect(store.conflict()).toEqual({ plan_id: 7, author: 'Bob', kept: true });
            expect(store.selected_plan()?.version).toBe(5);
            expect(store.draft()?.instructions).toBe('moi');
            expect(store.dirty()).toBe(true);
            expect(store.save_state()).toBe('error');
        });

        it('409 : rien ne repart tant que la bannière n\'est pas fermée, puis la copie s\'enregistre sur la version rechargée', async (): Promise<void> => {
            store = create();
            store.setInstructions('moi');
            save_plan.mockReturnValue(http_error(409));
            get_plans.mockReturnValue(of(plans_dto([plan({ version: 5, authorName: 'Bob' })])));
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            save_plan.mockClear();
            save_plan.mockImplementation((request: NightwatchPlanRequestDTO): Observable<NightwatchPlanDTO> => of(plan({ version: 6, content: request.content })));

            store.save();
            await settle();
            expect(save_plan).not.toHaveBeenCalled();

            store.dismissConflict();
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

            expect(save_plan.mock.calls[0][0]).toMatchObject({ version: 5 });
            expect(store.conflict()).toBeNull();
            expect(store.dirty()).toBe(false);
        });

        it('423 (main perdue) : conflit signalé avec le détenteur, rien n\'est perdu en silence, la proposition est rechargée', async (): Promise<void> => {
            store = create();
            store.setInstructions('moi');
            await settle();
            expect(store.lock()).toEqual({ kind: 'mine' });
            save_plan.mockReturnValue(http_error(423));
            realtime.getPlanLocks.mockResolvedValue([bobLock(7)]);
            get_plans.mockReturnValue(of(plans_dto([plan({ version: 5, content: { ...emptyNightwatchContent(), instructions: 'Bob' } })])));

            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

            expect(store.conflict()).toEqual({ plan_id: 7, author: 'Bob', kept: false });
            expect(store.draft()?.instructions).toBe('Bob');
            expect(store.selected_plan()?.version).toBe(5);
            expect(store.dirty()).toBe(false);
        });

        it('plan_saved$ d\'un autre auteur sur un plan non modifié : remplace la copie de travail', (): void => {
            store = create();

            realtime.plan_saved$.next(plan({ version: 4, content: { ...emptyNightwatchContent(), instructions: 'Bob' } }));

            expect(store.draft()?.instructions).toBe('Bob');
            expect(store.selected_plan()?.version).toBe(4);
            expect(store.conflict()).toBeNull();
        });

        it('plan_saved$ sur un plan modifié localement : conflit, copie conservée, jamais écrasée', async (): Promise<void> => {
            store = create();
            store.setInstructions('moi');

            realtime.plan_saved$.next(plan({ version: 4, authorName: 'Bob', content: { ...emptyNightwatchContent(), instructions: 'Bob' } }));

            expect(store.conflict()).toEqual({ plan_id: 7, author: 'Bob', kept: true });
            expect(store.draft()?.instructions).toBe('moi');
            expect(store.dirty()).toBe(true);
            expect(store.selected_plan()?.version).toBe(4);
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            expect(save_plan).not.toHaveBeenCalled();
        });

        it('plan_saved$ d\'une autre proposition : mise à jour de la liste, copie de travail intacte', (): void => {
            store = create(plans_dto([plan(), plan({ id: 8, name: 'B' })]));
            store.setInstructions('moi');

            realtime.plan_saved$.next(plan({ id: 8, name: 'B2', version: 4 }));

            expect(store.plans().find((p: NightwatchPlanDTO): boolean => p.id === 8)?.name).toBe('B2');
            expect(store.conflict()).toBeNull();
            expect(store.draft()?.instructions).toBe('moi');
        });
    });

    describe('citoyens simulés de pré-ville', (): void => {
        function createInPreTown(count: number): NightwatchStore {
            get_plans.mockReturnValue(of(plans_dto([plan()])));
            get_state.mockImplementation((): Observable<NightwatchStateDTO> => of(state({ citizens: [] })));
            TestBed.configureTestingModule({
                providers: [
                    NightwatchStore,
                    ...fakes()
                ]
            });
            const context: TownContextService = TestBed.inject(TownContextService);
            context.setPreTownEditable(true);
            context.setSimulatedCitizens(count);
            const created: NightwatchStore = TestBed.inject(NightwatchStore);
            created.load();
            return created;
        }

        afterEach((): void => TestBed.inject(TownContextService).clear());

        it('en pré-ville, N citoyens simulés au chargement et au changement de jour', async (): Promise<void> => {
            store = createInPreTown(5);

            expect(store.state()?.citizens.length).toBe(5);
            expect(store.citizenState(-2)).toBeDefined();

            store.selectDay(TODAY + 1);
            expect(store.state()?.citizens.length).toBe(5);
            await settle();
        });

        it('hors pré-ville, l\'état reçu est inchangé', (): void => {
            get_state.mockImplementation((): Observable<NightwatchStateDTO> => of(state({ citizens: [] })));
            store = create();

            expect(store.state()?.citizens).toEqual([]);
        });
    });

    describe('veilleurs', (): void => {
        it('veilles passées : toujours déduites des plans effectifs antérieurs (0 sans historique)', (): void => {
            store = create(plans_dto([...history(), plan({ content: { ...emptyNightwatchContent(), watchers: [
                { userId: 1, statuses: [], items: {} },
                { userId: 2, statuses: [], items: {} },
                { userId: 3, statuses: [], items: {} }
            ] } })]));

            expect(store.watcher_rows().map((row: { past_watches: number }): number => row.past_watches)).toEqual([4, 0, 0]);
        });

        it('Discours rassurant : un veilleur qui porte cet objet ajoute la défense du Discours à chaque veilleur', async (): Promise<void> => {
            get_items.mockReturnValue(of([Object.assign(new Item(), { id: 8, uid: 'chkspk_#00' })]));
            store = create();
            store.addWatcher(2);
            const before: number[] = store.watcher_rows().map((row: { defense: number }): number => row.defense);

            store.setItem(2, 8, 1);

            expect(store.watcher_rows().map((row: { defense: number }): number => row.defense)).toEqual(before.map((defense: number): number => defense + 15));
            await settle();
        });

        it('Gardien : bouclier en main toujours compté (une seule fois), rien une fois sanglé', async (): Promise<void> => {
            const shield: NightwatchItemDefDTO = { defense: 15, usage: 'permanent', repairPa: 0, repairPaSource: '', isEssential: true, batteries: 0, water: 0, watchImpact: 0.05, cumulative: false, source: 'game' };
            get_referential.mockReturnValue(of({ ...referential(), items: { ...referential().items, 50: shield } }));
            get_items.mockReturnValue(of([Object.assign(new Item(), { id: 50, uid: 'shield_#00' })]));
            get_state.mockImplementation((): Observable<NightwatchStateDTO> => of(state({ citizens: [citizen(1, 'A', { jobUid: 'shield' }), citizen(2, 'Bob')] })));
            store = create();
            store.addWatcher(2);
            const row: (user_id: number) => { defense: number; risk: number } = (user_id: number): { defense: number; risk: number } =>
                store.watcher_rows().find((candidate: { user_id: number }): boolean => candidate.user_id === user_id) as { defense: number; risk: number };
            const held: { defense: number; risk: number } = row(1);
            expect(held.defense - row(2).defense).toBe(15 + 5);

            store.setItem(1, 50, 1);
            expect(row(1).defense).toBe(held.defense);

            store.setItem(1, 50, 0);
            store.toggleStatus(1, 'strappedShield');
            expect(row(1).defense).toBe(held.defense - 15);
            expect(row(1).risk).toBeCloseTo(held.risk + 0.05);
            await settle();
        });

        it('addWatcher sans doublon, removeWatcher, setItem (0 retire), toggleStatus, setManualStock', async (): Promise<void> => {
            store = create();

            store.addWatcher(2);
            store.addWatcher(2);
            store.setItem(2, 5, 3);
            store.setItem(1, 5, 0);
            store.toggleStatus(2, 'drugged');
            store.toggleStatus(2, 'dog');
            store.toggleStatus(2, 'dog');
            store.setManualStock(5, 4);
            store.setAttackOverride(900);

            expect(store.draft()?.watchers).toEqual([
                { userId: 1, statuses: [], items: {} },
                { userId: 2, statuses: ['drugged'], items: { 5: 3 }, note: null }
            ]);
            expect(store.draft()?.manualStock).toEqual({ 5: 4 });
            expect(store.draft()?.attackOverride).toBe(900);

            store.removeWatcher(1);
            expect(store.draft()?.watchers.map((w: { userId: number }): number => w.userId)).toEqual([2]);
            await settle();
        });

        it('copie depuis un jour : veilleurs et consignes de sa proposition retenue, veilles passées recalculées', async (): Promise<void> => {
            const yesterday: NightwatchPlanDTO = plan({ id: 8, day: TODAY - 1, isEffective: true, content: { ...emptyNightwatchContent(), instructions: 'Tenir', attackOverride: 500, manualStock: { 5: 9 }, watchers: [
                { userId: 2, statuses: ['drugged'], items: { 5: 1 }, note: 'x' }
            ] } });
            store = create(plans_dto([plan(), yesterday, plan({ id: 9, day: TODAY - 1, isEffective: false, isRetained: false })]));

            store.copyPlanFromDay(TODAY - 1);

            expect(store.draft()?.watchers).toEqual([{ userId: 2, statuses: [], items: { 5: 1 }, note: 'x' }]);
            expect(store.draft()?.instructions).toBe('Tenir');
            expect(store.draft()?.attackOverride).toBe(plan().content.attackOverride);
            expect(store.draft()?.manualStock).toEqual(plan().content.manualStock);
            await settle();
        });

        it('copie le stuff d\'un veilleur et le colle à la place de celui d\'un autre', async (): Promise<void> => {
            store = create();
            store.addWatcher(2);
            store.setItem(1, 5, 2);
            store.setItem(2, 6, 1);
            expect(store.copied_items()).toBeNull();

            store.copyItems(1);
            store.setItem(1, 5, 4);
            store.pasteItems(2);

            expect(store.copied_items()).toEqual({ 5: 2 });
            expect(store.draft()?.watchers.map((w: { items: Record<number, number> }): Record<number, number> => w.items)).toEqual([{ 5: 4 }, { 5: 2 }]);
            await settle();
        });
    });

    describe('calculs', (): void => {
        it('over_cap : plus de veilleurs que le plafond du Chemin de ronde', async (): Promise<void> => {
            store = create();
            expect(store.over_cap()).toBe(false);
            store.addWatcher(2);
            expect(store.over_cap()).toBe(false);
            store.addWatcher(3);
            expect(store.over_cap()).toBe(true);
            expect(store.totals()?.cap).toBe(2);
            await settle();
        });

        it('watcher_rows : défense (10 + objets intacts), risque et palier du veilleur', (): void => {
            store = create(plans_dto([...history(), plan()]));

            const row: { defense: number; risk: number; name: string } = store.watcher_rows()[0];
            expect(row.name).toBe('A');
            expect(row.defense).toBe(15);
            expect(row.risk).toBe(0.28);
        });

        it('stock_lines, gaps et totals : réel comparé au plan, marge contre l\'attaque imposée', async (): Promise<void> => {
            store = create();
            store.setItem(1, 5, 3);
            store.setAttackOverride(10);

            expect(store.stock_lines()).toEqual([expect.objectContaining({ item_id: 5, need: 3, in_bag: 1, in_bank: 2, remaining: 0 })]);
            expect(store.gaps()[0].missing_items).toEqual({ 5: 2 });
            expect(store.totals()).toMatchObject({ defense: 25, real_defense: 15, planned_margin: 15, real_margin: 5, watcher_count: 1 });
            await settle();
        });
    });

    describe('attaque estimée', (): void => {
        it('la surcharge du plan de veille est prioritaire sur l\'estimation', async (): Promise<void> => {
            attack_of_day.mockReturnValue(of(known(500)));
            store = create();
            store.setItem(1, 5, 3);
            store.setAttackOverride(10);

            expect(store.totals()).toMatchObject({ planned_margin: 15, real_margin: 5 });
            await settle();
        });

        it('sans surcharge de veille : repli sur l\'attaque lue pour le jour (chantiers ou estimation)', (): void => {
            attack_of_day.mockReturnValue(of(known(20)));
            store = create();
            store.setItem(1, 5, 3);

            expect(attack_of_day).toHaveBeenCalledWith(TODAY);
            expect(store.totals()).toMatchObject({ planned_margin: 5, real_margin: -5 });
        });

        it('ouverture : l\'attaque du jour courant n\'est demandée qu\'une fois', (): void => {
            attack_of_day.mockReturnValue(of(known(20)));
            store = create();

            expect(attack_of_day.mock.calls.filter((call: [number]): boolean => call[0] === TODAY)).toHaveLength(1);
        });

        it('attaque : la surcharge de la proposition de Chantiers effective du jour l’emporte sur l’attaque lue, même reçue après elle', (): void => {
            const building_plans: Subject<BuildingPlansDTO> = new Subject<BuildingPlansDTO>();
            get_building_plans.mockReturnValue(building_plans);
            attack_of_day.mockReturnValue(of({ attack: 1464, kind: 'theoretical' }));
            store = create();
            expect(store.estimated_attack()).toBe(1464);

            building_plans.next(attackOverridePlans([{ day: TODAY, isEffective: true, attackOverride: 700 }]));

            expect(store.estimated_attack()).toBe(700);
            expect(store.attack_theoretical()).toBe(false);
        });

        it('attaque : une surcharge de Chantiers non effective ou d’un autre jour est ignorée', (): void => {
            get_building_plans.mockReturnValue(of(attackOverridePlans([{ day: TODAY, isEffective: false, attackOverride: 700 }, { day: TODAY + 1, isEffective: true, attackOverride: 800 }])));
            attack_of_day.mockReturnValue(of(known(650)));

            store = create();

            expect(store.estimated_attack()).toBe(650);
        });

        it('attaque du jour théorique : signalée', (): void => {
            attack_of_day.mockReturnValue(of({ attack: 1464, kind: 'theoretical' }));
            store = create();

            expect(store.estimated_attack()).toBe(1464);
            expect(store.attack_theoretical()).toBe(true);
        });

        it('attaque retenue théorique tant qu\'aucune attaque n\'est saisie', (): void => {
            attack_of_day.mockReturnValue(of({ attack: 1464, kind: 'theoretical' }));
            store = create();

            expect(store.attack_theoretical()).toBe(true);
            store.setAttackOverride(10);
            expect(store.attack_theoretical()).toBe(false);
        });

        it('attaque du jour connue : non théorique', (): void => {
            attack_of_day.mockReturnValue(of(known(20)));
            store = create();

            expect(store.attack_theoretical()).toBe(false);
        });

        it('aucune attaque connue : marges nulles', (): void => {
            store = create();

            expect(store.totals()?.planned_margin).toBeNull();
            expect(store.totals()?.real_margin).toBeNull();
        });

        it('changement de jour : l\'attaque du jour précédent n\'est pas reprise, celle du nouveau jour est lue', (): void => {
            attack_of_day.mockReturnValue(of(known(20)));
            store = create();
            const next: Subject<DayAttack> = new Subject<DayAttack>();
            attack_of_day.mockReturnValue(next);

            expect(store.attack()).toBe(20);
            store.selectDay(TODAY + 1);
            expect(store.attack()).toBeNull();
            next.next(known(30));

            expect(attack_of_day).toHaveBeenLastCalledWith(TODAY + 1);
            expect(store.attack()).toBe(30);
        });

        it('retour sur un jour déjà lu : son attaque reste affichée pendant la relecture, puis est remplacée', (): void => {
            attack_of_day.mockReturnValue(of(known(20)));
            store = create();
            attack_of_day.mockReturnValue(of(known(30)));
            store.selectDay(TODAY + 1);
            const reread: Subject<DayAttack> = new Subject<DayAttack>();
            attack_of_day.mockReturnValue(reread);

            store.selectDay(TODAY);

            expect(store.attack()).toBe(20);
            reread.next(known(25));
            expect(store.attack()).toBe(25);
        });

        it('surcharge : seule la première proposition de Chantiers effective du jour compte ; sans surcharge, attaque lue', (): void => {
            get_building_plans.mockReturnValue(of(attackOverridePlans([{ day: TODAY, isEffective: true, attackOverride: null }, { day: TODAY, isEffective: true, attackOverride: 700 }])));
            attack_of_day.mockReturnValue(of(known(650)));

            store = create();

            expect(store.estimated_attack()).toBe(650);
        });
    });

    it('besoins des chantiers : lus une fois par jour, relus au changement de jour, pas à chaque ouverture du Bilan', (): void => {
        store = create();
        const read: BuildingNeeds[] = [];

        store.buildingNeedsOfDay(TODAY).subscribe((needs: BuildingNeeds): void => void read.push(needs));
        store.buildingNeedsOfDay(TODAY).subscribe((needs: BuildingNeeds): void => void read.push(needs));

        expect(needs_of_day).toHaveBeenCalledTimes(1);
        expect(needs_of_day).toHaveBeenCalledWith(TODAY, TODAY);
        expect(read).toEqual([{ status: 'ready', needs: [] }, { status: 'ready', needs: [] }]);
        store.buildingNeedsOfDay(TODAY + 1).subscribe();
        store.buildingNeedsOfDay(TODAY).subscribe();
        expect(needs_of_day).toHaveBeenCalledTimes(3);
    });

    it('selectDay : échec de lecture de l\'état du jour -> erreur signalée, état du jour précédent non présenté', (): void => {
        store = create();
        get_state.mockReturnValue(http_error(500));

        store.selectDay(TODAY + 1);

        expect(snackbar.errorSnackbar).toHaveBeenCalledTimes(1);
        expect(store.state()).toBeNull();
    });

    it('état du jour illisible : un enregistrement garde la base déjà enregistrée', async (): Promise<void> => {
        store = create(plans_dto([plan(), plan({ id: 8, day: TODAY + 1, isEffective: false, content: { ...emptyNightwatchContent(), watchers: [
            { userId: 1, statuses: [], items: {}, baseStatuses: ['hungover'] }
        ] } })]));
        get_state.mockReturnValue(http_error(500));
        store.selectDay(TODAY + 1);

        store.setInstructions('a');
        await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

        expect(save_plan.mock.calls[0][0].content.watchers[0].baseStatuses).toEqual(['hungover']);
    });

    it('toggleStatus : chien et chien avec steak ne se cumulent pas', async (): Promise<void> => {
        store = create();
        store.toggleStatus(1, 'dog');
        store.toggleStatus(1, 'dogSteak');
        expect(store.draft()?.watchers[0].statuses).toEqual(['dogSteak']);
        store.toggleStatus(1, 'dog');
        expect(store.draft()?.watchers[0].statuses).toEqual(['dog']);
        await settle();
    });

    it('goule : initialisée d\'après la page citoyens, modifiable ; revenir à l\'état réel retire la saisie du plan', async (): Promise<void> => {
        get_state.mockImplementation((): Observable<NightwatchStateDTO> => of(state({
            citizens: [citizen(1, 'A'), citizen(2, 'Bob', { isGhoul: true }), citizen(3, 'C')]
        })));
        store = create();
        store.addWatcher(2);
        await settle();
        const statuses = (user_id: number): string[] | undefined => store.draft()?.watchers.find((w: { userId: number }): boolean => w.userId === user_id)?.statuses;

        expect(store.isGhoul(1)).toBe(false);
        expect(store.isGhoul(2)).toBe(true);

        store.toggleStatus(1, 'ghoul');
        expect(statuses(1)).toEqual(['ghoul']);
        expect(store.isGhoul(1)).toBe(true);
        store.toggleStatus(1, 'ghoul');
        expect(statuses(1)).toEqual([]);

        store.toggleStatus(2, 'ghoul');
        expect(statuses(2)).toEqual(['notGhoul']);
        expect(store.isGhoul(2)).toBe(false);
        store.toggleStatus(2, 'ghoul');
        expect(statuses(2)).toEqual([]);
        expect(store.isGhoul(2)).toBe(true);
    });

    it('conflit : nomme le dernier éditeur, repli sur l\'auteur', async (): Promise<void> => {
        store = create();
        store.setInstructions('moi');
        save_plan.mockReturnValue(http_error(409));
        get_plans.mockReturnValue(of(plans_dto([plan({ version: 5, authorName: 'Bob', lastUpdateInfo: { userId: 4, userName: 'Carole', updateTime: '2026-11-13T10:00:00Z' } })])));

        await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

        expect(store.conflict()?.author).toBe('Carole');
    });

    it('selectDay relit l\'état du jour', (): void => {
        store = create();
        get_state.mockClear();

        store.selectDay(TODAY + 1);

        expect(get_state).toHaveBeenCalledWith(TODAY + 1, 42);
    });

    describe('scénarios', (): void => {
        const OTHER_ID: number = 51;

        /** Proposition d'un scénario ; retenue par défaut. */
        function scenario_plan(id: number, simulation_id: number, day: number, overrides: Partial<NightwatchPlanDTO> = {}): NightwatchPlanDTO {
            return plan({ id, day, name: `P${id}`, simulationId: simulation_id, isEffective: false, ...overrides });
        }

        /** Deux scénarios : SIM_ID (TODAY..TODAY+3, une proposition par jour) et OTHER_ID retenu (TODAY..TODAY+1, plan B retenu à TODAY). */
        function two_scenarios(): NightwatchPlansDTO {
            return {
                access: { isCitizen: true, canEdit: true },
                plans: [
                    scenario_plan(101, SIM_ID, TODAY), scenario_plan(102, SIM_ID, TODAY + 1), scenario_plan(103, SIM_ID, TODAY + 2), scenario_plan(104, SIM_ID, TODAY + 3),
                    scenario_plan(201, OTHER_ID, TODAY, { isRetained: false }), scenario_plan(202, OTHER_ID, TODAY, { isEffective: true }),
                    scenario_plan(203, OTHER_ID, TODAY + 1, { isRetained: false }), scenario_plan(204, OTHER_ID, TODAY + 1)
                ],
                simulations: [simulation({ lastDay: TODAY + 3, isRetained: false }), simulation({ id: OTHER_ID, name: 'B', lastDay: TODAY + 1 })]
            };
        }

        it('ouverture : scénario retenu, jour courant, proposition retenue', (): void => {
            store = create(two_scenarios());

            expect(store.selected_simulation_id()).toBe(OTHER_ID);
            expect(store.retained_simulation()?.id).toBe(OTHER_ID);
            expect(store.selected_day()).toBe(TODAY);
            expect(store.selected_plan()?.id).toBe(202);
            expect(store.days()).toEqual(Array.from({ length: TODAY + 1 }, (_: unknown, index: number): number => index + 1));
        });

        it('ouverture sans scénario : selected_simulation_id nul, days vide', (): void => {
            store = create({ access: { isCitizen: true, canEdit: true }, plans: [], simulations: [] });

            expect(store.selected_simulation_id()).toBeNull();
            expect(store.days()).toEqual([]);
            expect(store.selected_plan()).toBeNull();
            expect(store.retained_simulation()).toBeNull();
            expect(store.draft()).toBeNull();
        });

        it('selectSimulation : garde le jour couvert, sinon jour courant ; sélectionne la retenue', (): void => {
            store = create(two_scenarios());
            store.selectDay(TODAY + 1);
            expect(store.selected_plan()?.id).toBe(204);

            store.selectSimulation(SIM_ID);
            expect(store.selected_day()).toBe(TODAY + 1);
            expect(store.selected_plan()?.id).toBe(102);

            store.selectDay(TODAY + 3);
            store.selectSimulation(OTHER_ID);
            expect(store.selected_day()).toBe(TODAY);
            expect(store.selected_plan()?.id).toBe(202);
        });

        it('selectSimulation après showSimulationAttacks : lit les attaques des jours du nouveau scénario', (): void => {
            store = create(two_scenarios());
            store.selectSimulation(OTHER_ID);
            store.showSimulationAttacks();
            const days_called: () => number[] = (): number[] => attack_of_day.mock.calls.map((call: [number]): number => call[0]);
            expect(days_called()).toEqual([TODAY, TODAY + 1]);

            store.selectSimulation(SIM_ID);

            expect(days_called()).toEqual([TODAY, TODAY + 1, TODAY + 2, TODAY + 3]);
        });

        it('plans_of_day : seulement celles du scénario choisi', (): void => {
            store = create(two_scenarios());

            expect(store.plans_of_day().map((candidate: NightwatchPlanDTO): number => candidate.id)).toEqual([201, 202]);
            store.selectSimulation(SIM_ID);
            expect(store.plans_of_day().map((candidate: NightwatchPlanDTO): number => candidate.id)).toEqual([101]);
        });

        it('ouverture par lien : le scénario de la proposition liée est ouvert', (): void => {
            query_params = { day: String(TODAY + 2), plan: '103' };
            store = create(two_scenarios());

            expect(store.selected_simulation_id()).toBe(SIM_ID);
            expect(store.selected_day()).toBe(TODAY + 2);
            expect(store.selected_plan()?.id).toBe(103);
        });

        it('ouverture par lien sans jour : scénario, jour et proposition du lien', (): void => {
            query_params = { plan: '103' };
            store = create(two_scenarios());

            expect(store.selected_simulation_id()).toBe(SIM_ID);
            expect(store.selected_day()).toBe(TODAY + 2);
            expect(store.selected_plan()?.id).toBe(103);
            expect(store.draft()).toEqual(scenario_plan(103, SIM_ID, TODAY + 2).content);
        });

        it('selectSimulation : jour au-delà du scénario → jour courant, sa retenue', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [...dto.plans, scenario_plan(301, 52, TODAY, { isRetained: false }), scenario_plan(302, 52, TODAY)];
            dto.simulations = [...(dto.simulations ?? []), simulation({ id: 52, lastDay: TODAY, isRetained: false })];
            store = create(dto);
            store.selectDay(TODAY + 1);

            store.selectSimulation(52);

            expect(store.selected_day()).toBe(TODAY);
            expect(store.selected_plan()?.id).toBe(302);
            expect(store.draft()).toEqual(scenario_plan(302, 52, TODAY).content);
        });

        it('selectSimulation vers un scénario sans proposition ce jour : brouillon vierge', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [...dto.plans, scenario_plan(301, 52, TODAY), scenario_plan(302, 52, TODAY + 2)];
            dto.simulations = [...(dto.simulations ?? []), simulation({ id: 52, lastDay: TODAY + 2, isRetained: false })];
            store = create(dto);
            store.selectDay(TODAY + 1);
            expect(store.selected_plan()?.id).toBe(204);

            store.selectSimulation(52);

            expect(store.selected_day()).toBe(TODAY + 1);
            expect(store.selected_plan()).toBeNull();
            expect(store.draft()).toEqual(emptyNightwatchContent());
        });

        it('lien vers une proposition du scénario courant à un autre jour : jour et proposition du lien', (): void => {
            query_params = { plan: '203' };
            store = create(two_scenarios());

            expect(store.selected_simulation_id()).toBe(OTHER_ID);
            expect(store.selected_day()).toBe(TODAY + 1);
            expect(store.selected_plan()?.id).toBe(203);
        });

        it('reloadPlans sans scénario : sélection et brouillon vidés', (): void => {
            store = create(two_scenarios());
            get_plans.mockReturnValue(of({ access: { isCitizen: true, canEdit: true }, plans: [], simulations: [] }));

            realtime.simulations_changed$.next();

            expect(store.selected_simulation_id()).toBeNull();
            expect(store.selected_plan()).toBeNull();
            expect(store.draft()).toBeNull();
        });

        it('days : du jour 1 à lastDay, propositions ou non ; les jours du tableau restent ceux qui ont une proposition', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [scenario_plan(402, 52, TODAY + 3), ...dto.plans];
            dto.simulations = [...(dto.simulations ?? []), simulation({ id: 52, lastDay: TODAY + 5, isRetained: false })];
            store = create(dto);

            store.selectSimulation(52);

            expect(store.days()).toEqual(Array.from({ length: TODAY + 5 }, (_: unknown, index: number): number => index + 1));
            expect(store.simulation_days().map((view: SimulationDayView): number => view.day)).toEqual([TODAY + 3]);
        });

        it('retainSimulation : appelle le service puis relit les propositions', (): void => {
            store = create(two_scenarios());
            store.selectSimulation(SIM_ID);
            retain_simulation.mockReturnValue(of(simulation({ lastDay: TODAY + 3 })));
            get_plans.mockClear();

            store.retainSimulation();

            expect(retain_simulation).toHaveBeenCalledWith(SIM_ID, 'conn-me', 42);
            expect(get_plans).toHaveBeenCalledTimes(1);
        });

        it('retainSimulation refusé par le serveur : relecture', (): void => {
            store = create(two_scenarios());
            store.selectSimulation(SIM_ID);
            retain_simulation.mockReturnValue(throwError((): Error => new Error('refusé')));
            get_plans.mockClear();

            store.retainSimulation();

            expect(get_plans).toHaveBeenCalledTimes(1);
        });

        it('simulation_days : un jour à deux propositions est calculé sur la retenue', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = dto.plans.map((candidate: NightwatchPlanDTO): NightwatchPlanDTO =>
                candidate.id === 201 ? { ...candidate, content: { ...candidate.content, attackOverride: 100 } } : candidate.id === 202 ? { ...candidate, content: { ...candidate.content, attackOverride: 200 } } : candidate);
            store = create(dto);
            store.selectPlan(201);

            const days: SimulationDayView[] = store.simulation_days();

            expect(days.map((day: SimulationDayView): number => day.plan_id)).toEqual([202, 204]);
            expect(days[0].attack).toBe(200);
        });

        it('simulation_days : un jour passé est calculé sur la proposition effective, même dans un scénario non retenu', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [
                scenario_plan(301, SIM_ID, TODAY - 1, { content: { ...emptyNightwatchContent(), attackOverride: 100 } }),
                scenario_plan(302, OTHER_ID, TODAY - 1, { isRetained: false, isEffective: true, content: { ...emptyNightwatchContent(), attackOverride: 200 } }),
                ...dto.plans
            ];
            store = create(dto);
            store.selectSimulation(SIM_ID);

            const days: SimulationDayView[] = store.simulation_days();

            expect(days[0].plan_id).toBe(302);
            expect(days[0].attack).toBe(200);
            expect(days[1].plan_id).toBe(101);
        });

        it('la création d\'un jour vierge envoie simulationId du scénario choisi', async (): Promise<void> => {
            store = create(two_scenarios());
            store.selectDay(TODAY - 1);
            save_plan.mockReturnValue(of(scenario_plan(300, OTHER_ID, TODAY - 1)));

            store.addWatcher(3);
            await settle();

            expect(save_plan.mock.calls.map((call: unknown[]): number | null | undefined => (call[0] as NightwatchPlanRequestDTO).simulationId)).toEqual([OTHER_ID]);
        });
    });

    describe('simulations', (): void => {
        /** Veilleur sans statut. */
        function watcher(user_id: number, items: Record<number, number> = {}): NightwatchWatcherDTO {
            return { userId: user_id, statuses: [], items };
        }

        /** Proposition de la simulation pour un jour. */
        function sim_plan(day: number, content: Partial<NightwatchPlanDTO['content']> = {}): NightwatchPlanDTO {
            return plan({ id: 100 + day, day, name: 'Sim', isEffective: false, isRetained: true, simulationId: SIM_ID, content: { ...emptyNightwatchContent(), ...content } });
        }

        /** Propositions de la ville avec la simulation. */
        function sim_dto(plans: NightwatchPlanDTO[], sim: NightwatchSimulationDTO = simulation()): NightwatchPlansDTO {
            return { ...plans_dto(plans), simulations: [sim] };
        }

        const DEFENSE: TownDefenseStateDTO = {
            total: 999, base: 10, buildings: 100, upgrades: 20, items: 2, itemsMul: 1.5, citizenHomes: 30, citizenGuardians: 5,
            watchmen: 999, souls: 1, temp: 0, cadavers: 2, bonus: 0
        };

        it('createSimulation : stock de départ = banque, propositions relues, simulation sélectionnée', (): void => {
            store = create();
            save_simulation.mockReturnValue(of(simulation()));
            get_plans.mockClear();
            get_plans.mockReturnValue(of(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)])));

            store.createSimulation('Sim', TODAY + 1);

            expect(save_simulation).toHaveBeenCalledWith({ name: 'Sim', lastDay: TODAY + 1, stock: { 5: 2 } }, 'conn-me', 42);
            expect(get_plans).toHaveBeenCalledTimes(1);
            expect(store.simulations().map((sim: NightwatchSimulationDTO): number => sim.id)).toEqual([SIM_ID]);
            expect(store.selected_simulation_id()).toBe(SIM_ID);
        });

        it('createSimulation depuis un jour hors simulation : revient au jour courant et à la proposition de la simulation', (): void => {
            store = create();
            store.selectDay(TODAY + 5);
            save_simulation.mockReturnValue(of(simulation()));
            get_plans.mockReturnValue(of(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)])));

            store.createSimulation('Sim', TODAY + 1);

            expect(store.selected_day()).toBe(TODAY);
            expect(store.selected_plan()?.id).toBe(100 + TODAY);
        });

        it('simulation_days : défense pré-remplie puis reportée, reste, veille, stock et verdict', (): void => {
            get_building_state.mockReturnValue(of({ buildings: [], defense: DEFENSE }));
            attack_of_day.mockImplementation((day: number): Observable<DayAttack> => of(known(day === TODAY ? 500 : 600)));
            store = create(sim_dto([
                sim_plan(TODAY + 1),
                sim_plan(TODAY, { cityDefense: { wall: 40 }, globalItems: { 5: 3 }, watchers: [watcher(1, { 5: 1 })] })
            ]));

            store.selectSimulation(SIM_ID);
            store.showSimulationAttacks();
            const days: SimulationDayView[] = store.simulation_days();

            expect(days.map((day: SimulationDayView): number => day.day)).toEqual([TODAY, TODAY + 1]);
            expect(days[0].defense).toEqual({
                wall: 40, bankDefenseItems: 2, fddCoefficient: 1.5, homes: 30, guardians: 5, souls: 1, cemetery: 2, buildings: 100, upgrades: 20,
                guardTowerPa: 0, eveningVote: 0, dumpContribution: 0, adLevel: -1
            });
            expect(days[1].defense.wall).toBe(40);
            expect(days[0].attack).toBe(500);
            expect(days[0].remaining).toBe(299);
            // Veilleur : 10 + 1 objet (5) ; 2 objets globaux non attribués (2 × 5).
            expect(days[0].watchers).toEqual([{ user_id: 1, risk: expect.any(Number), defense: 15, outcome: expect.any(Object) }]);
            expect(days[0].watch_defense).toBe(25);
            expect(days[0].verdict).toEqual({ covered: false, missing_watchers: 19 });
            expect(days[0].stock).toEqual({ 5: 2 });
            expect(days[1].stock).toEqual({ 5: 0 });
            expect(days[1].remaining).toBe(399);
            expect(days[1].verdict).toEqual({ covered: false, missing_watchers: null });
            expect(days[0].offered.heavy).toBe(1);
        });

        it('simulation_days : attaque théorique signalée, jamais quand la proposition la surcharge', (): void => {
            attack_of_day.mockReturnValue(of({ attack: 1464, kind: 'theoretical' }));
            store = create(sim_dto([sim_plan(TODAY, { attackOverride: 100 }), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);
            store.showSimulationAttacks();

            expect(store.simulation_days()[0].attack).toBe(100);
            expect(store.simulation_days()[0].attack_theoretical).toBe(false);
            expect(store.simulation_days()[1].attack).toBe(1464);
            expect(store.simulation_days()[1].attack_theoretical).toBe(true);
        });

        it('simulation_days : attaque inconnue -> reste et verdict nuls ; surcharge de la proposition retenue', (): void => {
            store = create(sim_dto([sim_plan(TODAY, { attackOverride: 100 }), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

            expect(store.simulation_days()[0].attack).toBe(100);
            expect(store.simulation_days()[1].attack).toBeNull();
            expect(store.simulation_days()[1].remaining).toBeNull();
            expect(store.simulation_days()[1].verdict).toBeNull();
        });

        it('simulation_days : suit la copie de travail de la proposition du jour', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            expect(store.selected_plan()?.id).toBe(100 + TODAY);

            store.setCityDefense('wall', 77);
            await settle();

            expect(store.simulation_days()[0].defense.wall).toBe(77);
            expect(store.simulation_days()[1].defense.wall).toBe(77);
        });

        it('blessure et terreur : débordement d’après la défense de la ville, mêmes chiffres dans l’onglet Plan et la carte du jour', (): void => {
            get_building_state.mockReturnValue(of({ buildings: [], defense: DEFENSE }));
            attack_of_day.mockImplementation((day: number): Observable<DayAttack> => of(known(day === TODAY ? 500 : 600)));
            store = create(sim_dto([
                sim_plan(TODAY, { watchers: [watcher(2)], allowedOverflow: 1000 }),
                sim_plan(TODAY + 1, { cityDefense: { wall: 1000 }, watchers: [watcher(2)] })
            ]));

            store.selectSimulation(SIM_ID);
            store.showSimulationAttacks();
            const days: SimulationDayView[] = store.simulation_days();

            expect(days[0].watchers[0].outcome.death).toBeCloseTo(0.08, 10);
            expect(days[0].watchers[0].outcome.wound).toBeCloseTo(0.92 * 0.44 * 26 / 43, 10);
            expect(days[0].watchers[0].outcome.terror).toBeCloseTo(0.92 * 0.44 * 17 / 43, 10);
            expect(days[0].outcome.wound).toBeCloseTo(days[0].watchers[0].outcome.wound, 10);
            expect(store.watcher_rows()[0].outcome).toEqual(days[0].watchers[0].outcome);
            expect(store.night_outcome()).toEqual(days[0].outcome);
            expect(days[1].watchers[0].outcome).toEqual({ death: expect.any(Number), wound: 0, terror: 0 });

            store.selectDay(TODAY + 1);

            expect(store.watcher_rows()[0].outcome).toEqual(days[1].watchers[0].outcome);
        });

        it('blessure et terreur : Livre zen miniature ou Figurine de Chuck dans le sac prévu ou le coffre, pas de terreur', (): void => {
            get_items.mockReturnValue(of([Object.assign(new Item(), { id: 40, uid: 'lilboo_#00' }), Object.assign(new Item(), { id: 41, uid: 'chudol_#00' })]));
            get_state.mockImplementation((): Observable<NightwatchStateDTO> =>
                of(state({ citizens: [citizen(1, 'A'), citizen(2, 'Bob', { chest: { 41: 1 } }), citizen(3, 'C')] })));
            store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(1, { 40: 1 }), watcher(2), watcher(3)] }), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

            expect(store.simulation_days()[0].watchers.map((view: { outcome: { terror: number } }): boolean => view.outcome.terror === 0)).toEqual([true, true, false]);
            expect(store.watcher_rows().map((row: { outcome: { terror: number } }): boolean => row.outcome.terror === 0)).toEqual([true, true, false]);
        });

        it('blessure et terreur : attaque inconnue = débordement supposé', (): void => {
            store = create(sim_dto([sim_plan(TODAY, { cityDefense: { wall: 100000 }, watchers: [watcher(2)] }), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

            expect(store.simulation_days()[0].watchers[0].outcome.wound).toBeGreaterThan(0);
            expect(store.watcher_rows()[0].outcome.wound).toBeGreaterThan(0);
        });

        it('blessure et terreur : une proposition non retenue suit sa propre défense de la ville', (): void => {
            attack_of_day.mockReturnValue(of(known(500)));
            const other: NightwatchPlanDTO = { ...sim_plan(TODAY, { cityDefense: { wall: 1000 }, watchers: [watcher(2)] }), id: 300, isRetained: false };
            store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(2)] }), other, sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            store.selectPlan(300);

            expect(store.simulation_days()[0].watchers[0].outcome.wound).toBeGreaterThan(0);
            expect(store.watcher_rows()[0].outcome.wound).toBe(0);
        });

        /** Proposition effective d'un jour passé, avec ses veilleurs. */
        function past_effective(day: number, watchers: NightwatchWatcherDTO[]): NightwatchPlanDTO {
            return plan({ id: 100 + day, day, name: 'Sim', isEffective: true, isRetained: true, simulationId: SIM_ID, content: { ...emptyNightwatchContent(), watchers } });
        }

        it('candidate_risks : risque de mort de chaque citoyen non inscrit s’il veillait le jour affiché', (): void => {
            store = create(sim_dto([past_effective(TODAY - 1, [watcher(1)]), sim_plan(TODAY, { watchers: [watcher(2)] }), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            expect([...store.candidate_risks().entries()]).toEqual([[1, 0.09], [3, 0.08]]);

            store.selectDay(TODAY + 1);

            expect([...store.candidate_risks().entries()]).toEqual([[1, 0.09], [2, 0.09], [3, 0.08]]);
        });

        it('base_watch_defenses : défense d\'un veilleur sans objet pour chaque citoyen de l\'état', (): void => {
            store = create(sim_dto([sim_plan(TODAY)]));
            store.selectSimulation(SIM_ID);

            expect([...store.base_watch_defenses().entries()]).toEqual([[1, 10], [2, 10], [3, 10]]);
        });

        describe('tableau du scénario', (): void => {
            /** Scénario de trois jours, sans veilleur, sélectionné au jour courant. */
            function three_days(plans: NightwatchPlanDTO[] = [sim_plan(TODAY), sim_plan(TODAY + 1), sim_plan(TODAY + 2)]): NightwatchStore {
                const created: NightwatchStore = create(sim_dto(plans, simulation({ lastDay: TODAY + 2 })));
                created.selectSimulation(SIM_ID);
                return created;
            }

            /** Veilleurs d'un jour du tableau. */
            function watchers_of(day: number): number[] {
                return (store.simulation_days().find((view: SimulationDayView): boolean => view.day === day)?.watchers ?? [])
                    .map((view: { user_id: number }): number => view.user_id);
            }

            /** Plan d'un jour tel que renvoyé par l'API après une coche (version suivante par défaut). */
            function saved(day: number, watchers: NightwatchWatcherDTO[], version: number = 4): NightwatchPlanDTO {
                return { ...sim_plan(day, { watchers }), version };
            }

            it('réponses dans le désordre : la version la plus récente reste', (): void => {
                store = three_days();
                const first: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
                const second: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
                set_plan_watcher.mockReturnValueOnce(first).mockReturnValueOnce(second);

                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);
                store.toggleSimulationWatcher(100 + TODAY + 1, 2, true);
                second.next(saved(TODAY + 1, [watcher(3), watcher(2)], 5));
                first.next(saved(TODAY + 1, [watcher(3)], 4));

                expect(watchers_of(TODAY + 1)).toEqual([3, 2]);
            });

            it('diffusion périmée après une version plus récente : ignorée, brouillon et conflit intacts', async (): Promise<void> => {
                store = three_days();
                set_plan_watcher.mockReturnValue(of(saved(TODAY + 1, [watcher(3)], 5)));
                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);
                realtime.plan_saved$.next(saved(TODAY, [watcher(3)], 5));
                store.toggleSimulationWatcher(100 + TODAY, 2, true);

                realtime.plan_saved$.next(saved(TODAY + 1, [], 4));
                realtime.plan_saved$.next(saved(TODAY, [watcher(1)], 4));

                expect(watchers_of(TODAY + 1)).toEqual([3]);
                expect(store.selected_plan()?.version).toBe(5);
                expect(store.draft()?.watchers.map((candidate: NightwatchWatcherDTO): number => candidate.userId)).toEqual([3, 2]);
                expect(store.conflict()).toBeNull();
                await settle();
            });

            it('coche d\'un jour non sélectionné : brouillon de la proposition sélectionnée intact', async (): Promise<void> => {
                store = three_days([sim_plan(TODAY, { watchers: [watcher(1)] }), sim_plan(TODAY + 1), sim_plan(TODAY + 2)]);
                store.toggleSimulationWatcher(100 + TODAY, 2, true);
                set_plan_watcher.mockReturnValue(of(saved(TODAY + 1, [watcher(3)])));

                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);

                expect(store.draft()?.watchers.map((candidate: NightwatchWatcherDTO): number => candidate.userId)).toEqual([1, 2]);
                expect(store.dirty()).toBe(true);
                await settle();
            });

            it('toggleSimulationWatcher sur un jour non sélectionné : appelle setPlanWatcher, remplace le plan, ne change ni le jour ni la proposition sélectionnés', (): void => {
                store = three_days();
                set_plan_watcher.mockReturnValue(of(saved(TODAY + 1, [watcher(3)])));

                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);

                expect(set_plan_watcher).toHaveBeenCalledWith(100 + TODAY + 1, 3, true, 'conn-me', 42);
                expect(watchers_of(TODAY + 1)).toEqual([3]);
                expect(store.selected_day()).toBe(TODAY);
                expect(store.selected_plan()?.id).toBe(100 + TODAY);
            });

            it('coche d\'un jour devenu sélectionné avant la réponse : le brouillon reçoit le veilleur', async (): Promise<void> => {
                store = three_days();
                const response: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
                set_plan_watcher.mockReturnValue(response);
                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);
                store.selectDay(TODAY + 1);

                response.next(saved(TODAY + 1, [watcher(3)]));

                expect(store.selected_plan()?.id).toBe(100 + TODAY + 1);
                expect(store.draft()?.watchers.map((candidate: NightwatchWatcherDTO): number => candidate.userId)).toEqual([3]);
                await settle();
            });

            it('coche d\'un jour devenu sélectionné puis modifié avant la réponse : conflit signalé, brouillon gardé', async (): Promise<void> => {
                store = three_days();
                const response: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
                set_plan_watcher.mockReturnValue(response);
                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);
                store.selectDay(TODAY + 1);
                store.addWatcher(2);

                response.next(saved(TODAY + 1, [watcher(3)]));

                expect(store.conflict()).toMatchObject({ plan_id: 100 + TODAY + 1, kept: true });
                expect(store.draft()?.watchers.map((candidate: NightwatchWatcherDTO): number => candidate.userId)).toEqual([2]);
                await settle();
            });

            it('coche d\'un jour quitté avec une modification en attente : l\'appel direct attend l\'enregistrement de sortie', async (): Promise<void> => {
                store = three_days();
                const leave_save: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
                save_plan.mockReturnValueOnce(leave_save);
                set_plan_watcher.mockReturnValue(of(saved(TODAY, [watcher(3)], 6)));
                store.addWatcher(2);
                await settle();
                store.selectDay(TODAY + 1);

                store.toggleSimulationWatcher(100 + TODAY, 3, true);

                expect(save_plan).toHaveBeenCalledTimes(1);
                expect(set_plan_watcher).not.toHaveBeenCalled();

                leave_save.next(saved(TODAY, [watcher(2)], 5));
                leave_save.complete();
                await settle();

                expect(set_plan_watcher).toHaveBeenCalledTimes(1);
            });

            it('enchaîner deux coches sur deux jours non sélectionnés : deux appels, les deux plans remplacés', (): void => {
                store = three_days();
                set_plan_watcher.mockImplementation((plan_id: number, user_id: number): Observable<NightwatchPlanDTO> =>
                    of(saved(plan_id - 100, [watcher(user_id)])));

                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);
                store.toggleSimulationWatcher(100 + TODAY + 2, 2, true);

                expect(set_plan_watcher).toHaveBeenCalledTimes(2);
                expect(watchers_of(TODAY + 1)).toEqual([3]);
                expect(watchers_of(TODAY + 2)).toEqual([2]);
            });

            it('toggleSimulationWatcher sur le jour sélectionné : passe par le brouillon (draft contient le veilleur), aucun appel HTTP', async (): Promise<void> => {
                store = three_days();

                store.toggleSimulationWatcher(100 + TODAY, 3, true);

                expect(store.draft()?.watchers.map((candidate: NightwatchWatcherDTO): number => candidate.userId)).toEqual([3]);

                store.toggleSimulationWatcher(100 + TODAY, 3, false);

                expect(store.draft()?.watchers).toEqual([]);
                expect(set_plan_watcher).not.toHaveBeenCalled();
                await settle();
            });

            it('refus 423 : snackbar, plans inchangés', (): void => {
                store = three_days();
                set_plan_watcher.mockReturnValue(http_error(423));

                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);

                expect(snackbar.warningSnackbar).toHaveBeenCalledWith('Quelqu\'un modifie ce jour : réessayez dans un instant');
                expect(watchers_of(TODAY + 1)).toEqual([]);
            });

            it('candidate_risks : un non-inscrit a un risque chaque jour ; l\'afficher n\'augmente pas ses veilles passées le lendemain', (): void => {
                store = three_days([sim_plan(TODAY, { watchers: [watcher(1)] }), sim_plan(TODAY + 1), sim_plan(TODAY + 2)]);
                const risks: ReadonlyMap<number, number>[] = store.simulation_days().map((view: SimulationDayView): ReadonlyMap<number, number> => view.candidate_risks);

                expect(risks.map((risk: ReadonlyMap<number, number>): number | undefined => risk.get(3))).toEqual([0.08, 0.08, 0.08]);
                expect(risks[0].has(1)).toBe(false);
                expect(risks[1].get(1)).toBe(0.09);

                set_plan_watcher.mockReturnValue(of(saved(TODAY + 1, [watcher(3)])));
                store.toggleSimulationWatcher(100 + TODAY + 1, 3, true);

                expect(store.simulation_days()[2].candidate_risks.get(3)).toBe(0.09);
            });

            it('simulation_citizen_ids : inclut un inscrit absent de l\'état', (): void => {
                store = three_days([sim_plan(TODAY), sim_plan(TODAY + 1, { watchers: [watcher(99)] }), sim_plan(TODAY + 2)]);

                expect(store.simulation_citizen_ids()).toEqual([1, 2, 3, 99]);
                expect(store.simulation_days()[0].candidate_risks.has(99)).toBe(true);
            });

            it('planLock : main connue d\'une proposition', (): void => {
                store = three_days();

                realtime.plan_lock_changed$.next(bobLock(100 + TODAY + 1));

                expect(store.planLock(100 + TODAY + 1).kind).toBe('other');
                expect(store.planLock(100 + TODAY).kind).toBe('free');
            });
        });

        it('fatigue : veilles réelles (propositions effectives antérieures) plus celles des jours précédents de la simulation', (): void => {
            store = create(sim_dto([
                past_effective(TODAY - 2, [watcher(1)]), past_effective(TODAY - 1, [watcher(1)]),
                sim_plan(TODAY, { watchers: [watcher(1)] }), sim_plan(TODAY + 1, { watchers: [watcher(1)] }), sim_plan(TODAY + 2, { watchers: [watcher(1)] })
            ], simulation({ lastDay: TODAY + 2 })));
            store.selectSimulation(SIM_ID);

            store.selectDay(TODAY + 2);

            expect(store.selected_plan()?.simulationId).toBe(SIM_ID);
            expect(store.watcher_rows()[0].past_watches).toBe(2 + 2);
        });

        it('fatigue : un jour passé ne compte que les propositions effectives antérieures à ce jour', (): void => {
            store = create(sim_dto([
                past_effective(TODAY - 3, [watcher(1)]), past_effective(TODAY - 2, [watcher(1)]), past_effective(TODAY - 1, [watcher(1)]),
                sim_plan(TODAY, { watchers: [watcher(1)] })
            ], simulation({ lastDay: TODAY })));
            store.selectSimulation(SIM_ID);

            store.selectDay(TODAY - 1);
            expect(store.watcher_rows()[0].past_watches).toBe(2);

            store.selectDay(TODAY);
            expect(store.watcher_rows()[0].past_watches).toBe(3);
        });

        describe('statuts reportés', (): void => {
            beforeEach((): void => {
                get_referential.mockReturnValue(of({ ...referential(), statuses: {
                    drunk: { defense: 15, deathRisk: -0.02, source: 'game' },
                    hungover: { defense: -15, deathRisk: 0.06, source: 'game' },
                    terrorised: { defense: -30, deathRisk: 0.05, source: 'game' },
                    wounded: { defense: -15, deathRisk: 0.1, source: 'game' }
                } }));
            });

            /** État réel où le citoyen 1 a les statuts donnés. */
            function state_with(overrides: Partial<NightwatchCitizenStateDTO>): void {
                get_state.mockImplementation((): Observable<NightwatchStateDTO> => of(state({ citizens: [citizen(1, 'A', overrides), citizen(2, 'Bob'), citizen(3, 'C')] })));
            }

            it('candidate_risks (jour courant) : statuts réels et veilles réelles comptés, risque identique une fois inscrit', (): void => {
                state_with({ isWounded: true });
                store = create(plans_dto([...history(), plan({ content: emptyNightwatchContent() })]));
                const risk: number | undefined = store.candidate_risks().get(1);

                store.addWatcher(1);

                expect(risk).toBe(0.38);
                expect(store.watcher_rows()[0].risk).toBe(risk);
            });

            it('candidate_risks (scénario) : risque identique une fois inscrit, sur la fiche comme sur la carte du jour', (): void => {
                state_with({ isWounded: true });
                store = create(sim_dto([past_effective(TODAY - 1, [watcher(1)]), sim_plan(TODAY), sim_plan(TODAY + 1)]));
                store.selectSimulation(SIM_ID);
                store.selectDay(TODAY + 1);
                const risk: number | undefined = store.candidate_risks().get(1);

                store.addWatcher(1);

                expect(risk).toBe(0.19);
                expect(store.watcher_rows()[0].risk).toBe(risk);
                expect(store.simulation_days().find((view: SimulationDayView): boolean => view.day === TODAY + 1)?.watchers[0].risk).toBe(risk);
            });

            it('jour courant : statuts de l\'état réel comptés sans être cochés ; décocher écrit la marque de retrait', async (): Promise<void> => {
                state_with({ isDrunk: true });
                store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(1)] })], simulation({ lastDay: TODAY })));
                store.selectSimulation(SIM_ID);

                expect(store.watcher_rows()[0].statuses).toEqual(['drunk']);
                expect(store.watcherStatuses(1)).toEqual(['drunk']);
                expect(store.watcher_rows()[0].defense).toBe(25);

                store.toggleStatus(1, 'drunk');

                expect(store.draft()?.watchers[0].statuses).toEqual(['notDrunk']);
                expect(store.watcher_rows()[0].defense).toBe(10);
                await settle();
            });

            it('simulation_days : ivre le jour courant, gueule de bois le lendemain', (): void => {
                state_with({ isDrunk: true });
                store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(1)] }), sim_plan(TODAY + 1, { watchers: [watcher(1)] })]));
                store.selectSimulation(SIM_ID);

                const days: SimulationDayView[] = store.simulation_days();

                expect(days[0].watchers[0].defense).toBe(25);
                expect(days[1].watchers[0].defense).toBe(-5);
            });

            it('jour passé : base enregistrée dans la proposition, pas l\'état réel', (): void => {
                state_with({ isDrunk: true });
                store = create(sim_dto([
                    past_effective(TODAY - 1, [{ ...watcher(1), baseStatuses: ['wounded'] }]), sim_plan(TODAY, { watchers: [watcher(1)] })
                ], simulation({ lastDay: TODAY })));
                store.selectSimulation(SIM_ID);

                store.selectDay(TODAY - 1);

                expect(store.watcher_rows()[0].statuses).toEqual(['wounded']);
                expect(store.simulation_days()[0].watchers[0].defense).toBe(-5);
            });

            it('écarts : le réel compte tous les statuts de l\'état, plus le chien du plan', (): void => {
                state_with({ isTerrorised: true, isWounded: true, bag: { 5: 1 } });
                store = create(plans_dto([plan({ content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: ['notTerrorised', 'notWounded'], items: {} }] } })]));

                expect(store.gaps()[0].real_defense).toBe(10 + 5 - 30 - 15);
                expect(store.gaps()[0].planned_defense).toBe(10);
            });

            it('enregistrement : base de chaque veilleur envoyée avec la proposition du jour courant', async (): Promise<void> => {
                state_with({ isDrunk: true, isWounded: true });
                store = create();
                store.setInstructions('a');
                await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);

                expect(save_plan.mock.calls[0][0].content.watchers[0].baseStatuses).toEqual(['drunk', 'wounded']);
            });

            it('copie depuis un autre jour : marques et ajouts du jour source écartés, la chaîne fait foi', async (): Promise<void> => {
                state_with({ isWounded: true });
                store = create(plans_dto([
                    plan({ content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: ['notWounded', 'healed', 'dogSteak'], items: {} }] } }),
                    plan({ id: 8, day: TODAY + 1, isEffective: false })
                ]));
                store.selectDay(TODAY + 1);

                store.copyPlanFromDay(TODAY);

                expect(store.draft()?.watchers[0].statuses).toEqual(['dogSteak']);
                expect(store.watcher_rows()[0].statuses).toEqual(['dogSteak']);
                await settle();
            });

            it('copie depuis le jour affiché : statuts gardés tels quels', async (): Promise<void> => {
                store = create(plans_dto([plan({ content: { ...emptyNightwatchContent(), watchers: [
                    { userId: 1, statuses: ['drunk', 'notGhoul'], items: {} }
                ] } })]));

                store.copyPlanFromDay(TODAY);

                expect(store.draft()?.watchers[0].statuses).toEqual(['drunk', 'notGhoul']);
                await settle();
            });
        });

        it('saisies numériques : plancher 0, entier arrondi, % plafonné à 100, coefficient FDD décimal plafonné à 10', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            store.setCityDefense('wall', -20);
            store.setCityDefense('homes', 12.5);
            store.setCityDefense('buildings', 200000);
            store.setCityDefense('fddCoefficient', 2.5);
            store.setCityDefense('souls', null);
            store.setAllowedOverflow(-3);
            store.setAttackReduction(150);
            store.setReactorDamage(12.5);
            store.setAttackOverride(-1);
            await settle();

            expect(store.draft()?.cityDefense).toEqual({ wall: 0, homes: 13, buildings: 100000, fddCoefficient: 2.5, souls: null });
            expect(store.draft()).toMatchObject({ allowedOverflow: 0, attackReductionPercent: 100, reactorDamage: 13, attackOverride: 0 });
            store.setCityDefense('fddCoefficient', 25);
            store.setAttackReduction(null);
            expect(store.draft()?.cityDefense?.fddCoefficient).toBe(10);
            expect(store.draft()?.attackReductionPercent).toBeNull();
        });

        it('setItem d\'un objet hors stuff global : ajouté au global', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(1)] }), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            store.setItem(1, 8, 2);
            await settle();

            expect(store.draft()?.watchers[0].items).toEqual({ 8: 2 });
            expect(store.draft()?.globalItems).toEqual({ 8: 2 });
        });

        it('setItem (sacs du Plan) rend au global', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY, { globalItems: { 8: 1 }, watchers: [watcher(1)] }), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            store.setItem(1, 8, 1);
            store.setItem(1, 8, 0);
            expect(store.draft()?.globalItems).toEqual({ 8: 1 });
        });

        it('setGlobalItem : jamais sous le total attribué aux veilleurs', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(1), watcher(2)] }), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            store.setItem(1, 8, 2);
            store.setItem(2, 8, 1);
            store.setGlobalItem(8, 5);

            store.setGlobalItem(8, 1);
            await settle();
            expect(store.draft()?.globalItems).toEqual({ 8: 3 });
            store.setGlobalItem(8, 0);
            expect(store.draft()?.globalItems).toEqual({ 8: 3 });
        });

        it('édition du jour : stuff global, débordement, réduction, réacteur, défense', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            store.setGlobalItem(5, 3);
            store.setAllowedOverflow(20);
            store.setAttackReduction(10);
            store.setReactorDamage(50);
            store.setCityDefense('adLevel', 2);
            await settle();

            expect(store.draft()).toMatchObject({ globalItems: { 5: 3 }, allowedOverflow: 20, attackReductionPercent: 10, reactorDamage: 50, cityDefense: { adLevel: 2 } });
            store.setGlobalItem(5, 0);
            expect(store.draft()?.globalItems).toEqual({});
        });

        it('modifier une simulation : version et champs repris', (): void => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            save_simulation.mockReturnValue(of(simulation()));

            store.renameSimulation('Autre');
            store.setSimulationLastDay(TODAY + 3);
            store.setSimulationStock(9, 4);

            expect(save_simulation).toHaveBeenNthCalledWith(1, { id: SIM_ID, version: 1, name: 'Autre', lastDay: TODAY + 1, stock: { 5: 2 } }, 'conn-me', 42);
            expect(save_simulation).toHaveBeenNthCalledWith(2, { id: SIM_ID, version: 1, name: 'Sim', lastDay: TODAY + 3, stock: { 5: 2 } }, 'conn-me', 42);
            expect(save_simulation).toHaveBeenNthCalledWith(3, { id: SIM_ID, version: 1, name: 'Sim', lastDay: TODAY + 1, stock: { 5: 2, 9: 4 } }, 'conn-me', 42);
        });

        it('modifications rapprochées : une écriture à la fois, la suivante part sur la version rendue avec tous les changements', (): void => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            const first: Subject<NightwatchSimulationDTO> = new Subject<NightwatchSimulationDTO>();
            save_simulation.mockReturnValueOnce(first.asObservable()).mockReturnValue(NEVER);

            store.setSimulationStock(9, 1);
            store.setSimulationStock(9, 2);
            store.setSimulationStock(7, 1);

            expect(save_simulation).toHaveBeenCalledTimes(1);
            expect(store.simulations()[0].stock).toEqual({ 5: 2, 9: 2, 7: 1 });
            first.next(simulation({ version: 2, stock: { 5: 2, 9: 1 } }));
            first.complete();

            expect(save_simulation).toHaveBeenCalledTimes(2);
            expect(save_simulation).toHaveBeenLastCalledWith({ id: SIM_ID, version: 2, name: 'Sim', lastDay: TODAY + 1, stock: { 5: 2, 9: 2, 7: 1 } }, 'conn-me', 42);
        });

        it('clearSimulationStock : un seul enregistrement, stock vide', (): void => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)], simulation({ stock: { 5: 2, 9: 4 } })));
            store.selectSimulation(SIM_ID);

            store.clearSimulationStock();

            expect(save_simulation).toHaveBeenCalledTimes(1);
            expect(save_simulation).toHaveBeenCalledWith({ id: SIM_ID, version: 1, name: 'Sim', lastDay: TODAY + 1, stock: {} }, 'conn-me', 42);
        });

        it('dupliquer puis supprimer : la copie est sélectionnée, la suppression revient au scénario retenu', (): void => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            duplicate_simulation.mockReturnValue(of(simulation({ id: 51 })));
            get_plans.mockReturnValue(of({ ...sim_dto([]), simulations: [simulation(), simulation({ id: 51 })] }));

            store.duplicateSimulation('Copie');
            expect(duplicate_simulation).toHaveBeenCalledWith(SIM_ID, 'Copie', 'conn-me', 42);
            expect(store.selected_simulation_id()).toBe(51);

            delete_simulation.mockReturnValue(of(undefined));
            get_plans.mockReturnValue(of({ ...sim_dto([]), simulations: [simulation()] }));
            store.deleteSimulation();
            expect(delete_simulation).toHaveBeenCalledWith(51, 'conn-me', 42);
            expect(store.selected_simulation_id()).toBe(SIM_ID);
        });

        it('places offertes : extensions de sac des objets attribués comprises', (): void => {
            const citizens: CitizenInfo = new CitizenInfo();
            citizens.citizens = [Object.assign(new Citizen(), { id: 1, hero_skills: { s: null, u: null, p: null, e: 4, r: null } })];
            get_citizens.mockReturnValue(of(citizens));
            get_items.mockReturnValue(of([Object.assign(new Item(), { id: 30, uid: 'bag_#00' })]));
            store = create(sim_dto([sim_plan(TODAY, { watchers: [watcher(1, { 30: 1 })] }), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

            expect(store.simulation_days()[0].offered.slots).toBe(displayedBagCapacity(4, ['bag_#00']));
            expect(store.simulation_days()[0].offered.slots).toBeGreaterThan(displayedBagCapacity(4, []));
        });

        it('chantiers : pré-remplissage par jour = réel + défense des chantiers prévus jusqu\'au jour', (): void => {
            get_building_state.mockReturnValue(of({ buildings: [], defense: DEFENSE }));
            get_buildings.mockReturnValue(of([Object.assign(new Building(), { id: 1, uid: 'wall', defence: 30 })]));
            const content: BuildingPlanContentDTO = { ...emptyPlanContent(), programs: { banned: [], regular: [{ buildingId: 1, kind: 'build', mode: 'leave', targetRemaining: 5 }] } };
            get_building_plans.mockReturnValue(of({
                access: { isCitizen: true, canEdit: true }, plans: [{ id: 70, day: TODAY + 1, name: 'C', isEffective: true, version: 1, content, lastUpdateInfo: null } as BuildingPlanDTO],
                itemValues: {}, settingsVersion: 1
            } as BuildingPlansDTO));
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

            expect(store.simulation_days().map((day: SimulationDayView): number => day.defense.buildings)).toEqual([100, 130]);
            expect(store.simulation_days()[1].defense.upgrades).toBe(20);
        });

        it('simulation : la surcharge de la proposition de Chantiers effective d’un jour remplace son attaque lue', (): void => {
            get_building_plans.mockReturnValue(of(attackOverridePlans([{ day: TODAY + 1, isEffective: true, attackOverride: 900 }])));
            attack_of_day.mockReturnValue(of(known(500)));
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

            expect(store.simulation_days().map((day: SimulationDayView): number | null => day.attack)).toEqual([500, 900]);
        });

        it('conflit de version d\'une simulation : avertissement et relecture', (): void => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            save_simulation.mockReturnValue(http_error(409));
            get_plans.mockClear();

            store.renameSimulation('Autre');

            expect(snackbar.warningSnackbar).toHaveBeenCalledWith('Le scénario a été modifié entre-temps : il a été rechargé.');
            expect(get_plans).toHaveBeenCalledTimes(1);
        });

        it('reloadPlans ne régresse pas une version plus récente déjà reçue', (): void => {
            store = create(plans_dto([plan({ id: 7, version: 3 })]));
            get_plans.mockReturnValue(of(plans_dto([plan({ id: 7, version: 2 })])));

            realtime.simulations_changed$.next();

            expect(store.plans().find((p: NightwatchPlanDTO): boolean => p.id === 7)?.version).toBe(3);
        });

        it('simulations_changed$ : propositions relues ; scénario disparu remplacé par le retenu', (): void => {
            store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);
            get_plans.mockClear();
            get_plans.mockReturnValue(of({ ...plans_dto([plan({ id: 8, simulationId: 60 })]), simulations: [simulation({ id: 60 })] }));

            realtime.simulations_changed$.next();

            expect(get_plans).toHaveBeenCalledTimes(1);
            expect(store.selected_simulation_id()).toBe(60);
            expect(store.selected_plan()?.id).toBe(8);
        });

        describe('attaque réelle des jours passés et chargement différé', (): void => {
            /** Nuit du jour 9 consignée dans la gazette du jour 10. */
            const GAZETTE: TownGazetteDayDTO[] = [{ day: TODAY, attack: 412 } as TownGazetteDayDTO];
            const days_called: () => number[] = (): number[] => attack_of_day.mock.calls.map((call: [number]): number => call[0]);

            it('jour passé avec gazette : la réalité l\'emporte sur la surcharge, la prévision lue reste exposée', (): void => {
                get_gazette.mockReturnValue(of(GAZETTE));
                attack_of_day.mockReturnValue(of(known(380)));
                store = create(sim_dto([sim_plan(TODAY - 1, { attackOverride: 500 }), sim_plan(TODAY)]));
                store.showSimulationAttacks();

                store.selectDay(TODAY - 1);

                expect(store.attack()).toBe(412);
                expect(store.past_real_attack()).toBe(412);
                expect(store.read_attack()).toEqual(known(380));
                expect(store.attack_theoretical()).toBe(false);
            });

            it('simulation_days : real_attack, prédiction lue, reste calculé avec la réalité', (): void => {
                get_building_state.mockReturnValue(of({ buildings: [], defense: DEFENSE }));
                get_gazette.mockReturnValue(of(GAZETTE));
                attack_of_day.mockReturnValue(of(known(380)));
                store = create(sim_dto([sim_plan(TODAY - 1, { attackOverride: 500, cityDefense: { wall: 40 } }), sim_plan(TODAY)]));
                store.showSimulationAttacks();
                const past: SimulationDayView = store.simulation_days()[0];

                expect(past.day).toBe(TODAY - 1);
                expect(past.real_attack).toBe(412);
                expect(past.prediction).toEqual(known(380));
                expect(past.attack).toBe(412);
                expect(past.attack_theoretical).toBe(false);
                expect(past.remaining).toBe(211);
                expect(store.simulation_days()[1].real_attack).toBeNull();
            });

            it('jour passé sans gazette : surcharge puis attaque lue', (): void => {
                attack_of_day.mockReturnValue(of(known(380)));
                store = create(sim_dto([sim_plan(TODAY - 1, { attackOverride: 500 }), sim_plan(TODAY)]));
                store.showSimulationAttacks();

                store.selectDay(TODAY - 1);

                expect(store.past_real_attack()).toBeNull();
                expect(store.simulation_days()[0].real_attack).toBeNull();
                expect(store.simulation_days()[0].attack).toBe(500);
                expect(store.read_attack()).toEqual(known(380));
            });

            it('jour courant : la gazette est ignorée', (): void => {
                get_gazette.mockReturnValue(of([{ day: TODAY + 1, attack: 999 } as TownGazetteDayDTO]));
                attack_of_day.mockReturnValue(of(known(380)));
                store = create(sim_dto([sim_plan(TODAY)]));

                expect(store.past_real_attack()).toBeNull();
                expect(store.attack()).toBe(380);
            });

            it('échec de getGazette : aucune attaque réelle, la page se charge', (): void => {
                get_gazette.mockReturnValue(http_error(500));
                attack_of_day.mockReturnValue(of(known(380)));
                store = create(sim_dto([sim_plan(TODAY - 1), sim_plan(TODAY)]));

                store.selectDay(TODAY - 1);

                expect(store.load_failed()).toBe(false);
                expect(store.past_real_attack()).toBeNull();
            });

            it('la gazette est lue en mode silencieux', (): void => {
                store = create(sim_dto([sim_plan(TODAY)]));

                expect(get_gazette).toHaveBeenCalledWith(true);
            });

            it('load : seule l\'attaque du jour courant est lue ; showSimulationAttacks lit les autres jours du scénario, une fois', (): void => {
                store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1), sim_plan(TODAY + 2)]));
                expect(days_called()).toEqual([TODAY]);

                store.showSimulationAttacks();
                store.showSimulationAttacks();

                expect(days_called()).toEqual([TODAY, TODAY + 1, TODAY + 2]);
            });

            it('reloadPlans avant showSimulationAttacks : aucune attaque lue', (): void => {
                store = create(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
                realtime.simulations_changed$.next();

                expect(days_called()).toEqual([TODAY]);
            });

            it('showSimulationAttacks avant la fin de load : lues une fois le scénario arrivé, une seule fois chacune', (): void => {
                const plans: Subject<NightwatchPlansDTO> = new Subject<NightwatchPlansDTO>();
                get_plans.mockReturnValue(plans);
                TestBed.configureTestingModule({
                    providers: [
                        NightwatchStore,
                        ...fakes()
                    ]
                });
                store = TestBed.inject(NightwatchStore);
                store.load();
                store.showSimulationAttacks();
                expect(attack_of_day).not.toHaveBeenCalled();

                plans.next(sim_dto([sim_plan(TODAY), sim_plan(TODAY + 1)]));
                plans.complete();

                expect(days_called()).toEqual([TODAY, TODAY + 1]);
            });
        });
    });
});
