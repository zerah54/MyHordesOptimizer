import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap, DefaultUrlSerializer, Params, Router, UrlTree } from '@angular/router';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import type { Mock, MockInstance } from 'vitest';

import { PlanLockDTO } from '../../_abstract_model/realtime-services/realtime-building-plans.service';
import { RealtimeNightwatchPlansService } from '../../_abstract_model/realtime-services/realtime-nightwatch-plans.service';
import { ApiService } from '../../_abstract_model/services/api.service';
import { BuildingPlanService } from '../../_abstract_model/services/building-plan.service';
import { NightwatchPlanService } from '../../_abstract_model/services/nightwatch-plan.service';
import { DayAttack } from '../../_abstract_model/services/planning-data.service';
import { TownService } from '../../_abstract_model/services/town.service';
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
        content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: [], items: { 5: 1 }, pastWatches: null, hasDiscourse: false }] },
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

/** Attaque connue (non théorique). */
function known(attack: number | null): DayAttack {
    return { attack, theoretical: false };
}

describe('NightwatchStore', (): void => {
    /** Paramètres de l'URL de la page. */
    let query_params: Params = {};
    const navigate_by_url: Mock = vi.fn();
    const get_plans: Mock<(map_id?: number) => Observable<NightwatchPlansDTO>> = vi.fn();
    const get_referential: Mock<() => Observable<NightwatchReferentialDTO>> = vi.fn();
    const get_state: Mock<(day: number, map_id?: number) => Observable<NightwatchStateDTO>> = vi.fn();
    const save_plan: Mock<(request: NightwatchPlanRequestDTO, connection_id: string | null, map_id?: number) => Observable<NightwatchPlanDTO>> = vi.fn();
    const delete_plan: Mock<(id: number, connection_id: string | null, map_id?: number) => Observable<void>> = vi.fn();
    const retain_plan: Mock<(id: number, connection_id: string | null, map_id?: number) => Observable<NightwatchPlanDTO>> = vi.fn();
    const retain_simulation: Mock<(id: number, connection_id: string | null, map_id?: number) => Observable<NightwatchSimulationDTO>> = vi.fn();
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
    let snackbar: { warningSnackbar: Mock<(message: string) => void>; errorSnackbar: Mock<(message: string) => void> };
    let store: NightwatchStore;

    function create(dto: NightwatchPlansDTO = plans_dto([plan()])): NightwatchStore {
        get_plans.mockReturnValue(of(dto));
        TestBed.configureTestingModule({
            providers: [
                NightwatchStore,
                { provide: RealtimeNightwatchPlansService, useValue: realtime },
                { provide: SnackbarService, useValue: snackbar },
                { provide: NightwatchAttackService, useValue: { attackOfDay: attack_of_day } },
                { provide: BuildingPlanService, useValue: { getPlans: get_building_plans, getState: get_building_state } },
                { provide: ApiService, useValue: { getBuildings: get_buildings, getItems: get_items } },
                { provide: TownService, useValue: { getCitizens: get_citizens } },
                { provide: Router, useValue: { routerState: { snapshot: { root: { queryParamMap: convertToParamMap(query_params) } } }, url: '/', parseUrl: (url: string): UrlTree => new DefaultUrlSerializer().parse(url), navigateByUrl: navigate_by_url } },
                { provide: NightwatchPlanService, useValue: { getPlans: get_plans, getReferential: get_referential, getState: get_state, savePlan: save_plan, deletePlan: delete_plan, retainPlan: retain_plan, retainSimulation: retain_simulation,
                                                              saveSimulation: save_simulation, duplicateSimulation: duplicate_simulation, deleteSimulation: delete_simulation } }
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
        get_items.mockReturnValue(of([]));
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

    it('propose les jours d\'aujourd\'hui à J50', (): void => {
        store = create();

        expect(store.days()[0]).toBe(TODAY);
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

        it('jour passé : ni création, ni duplication, ni retenue, ni suppression de la proposition effective', async (): Promise<void> => {
            store = create(plans_dto([plan(), plan({ id: 8, day: TODAY - 1 }), plan({ id: 9, day: TODAY - 1, isEffective: false, isRetained: false })]));
            store.selectDay(TODAY - 1);

            expect(store.can_create()).toBe(false);
            store.createPlan('x');
            store.duplicatePlan('y');
            store.copyPlanBetweenDays(TODAY - 1, TODAY - 1, 'z');
            store.retainPlan();
            store.deletePlan();
            await settle();

            expect(save_plan).not.toHaveBeenCalled();
            expect(retain_plan).not.toHaveBeenCalled();
            expect(delete_plan).not.toHaveBeenCalled();
            expect(store.can_delete_plan()).toBe(false);
        });

        it('jour passé : une proposition non effective se supprime', async (): Promise<void> => {
            store = create(plans_dto([plan(), plan({ id: 8, day: TODAY - 1 }), plan({ id: 9, day: TODAY - 1, isEffective: false, isRetained: false })]));
            store.selectDay(TODAY - 1);
            store.selectPlan(9);

            expect(store.can_delete_plan()).toBe(true);
            store.deletePlan();
            await settle();

            expect(delete_plan).toHaveBeenCalledTimes(1);
            expect(delete_plan.mock.calls[0][0]).toBe(9);
        });

        it('jour passé : la base enregistrée de chaque veilleur est renvoyée telle quelle, même après une copie depuis un autre jour', async (): Promise<void> => {
            store = create(plans_dto([
                plan({ content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: [], items: {}, hasDiscourse: false, baseStatuses: ['drunk'] },
                                                                          { userId: 2, statuses: [], items: {}, hasDiscourse: false }] } }),
                plan({ id: 8, day: TODAY - 1, content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: [], items: {}, hasDiscourse: false, baseStatuses: ['wounded'] }] } })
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
        it('propose la création, puis enregistre et sélectionne la nouvelle proposition', async (): Promise<void> => {
            store = create();
            store.selectDay(TODAY + 1);
            expect(store.selected_plan()).toBeNull();
            expect(store.can_create()).toBe(true);
            save_plan.mockReturnValue(of(plan({ id: 20, day: TODAY + 1, name: 'Nuit 11', version: 1, content: emptyNightwatchContent() })));

            store.createPlan('Nuit 11');
            await settle();

            expect(save_plan).toHaveBeenCalledWith({ day: TODAY + 1, name: 'Nuit 11', simulationId: SIM_ID, content: emptyNightwatchContent() }, 'conn-me', 42);
            expect(store.selected_plan()?.id).toBe(20);
            expect(store.can_create()).toBe(false);
        });

        it('can_create faux quand le jour choisi est hors du scénario', (): void => {
            store = create({ ...plans_dto([plan()]), simulations: [simulation({ lastDay: TODAY + 1 })] });
            store.selectDay(TODAY + 3);
            expect(store.can_create()).toBe(false);
        });

        it('la création est refusée sur un jour passé', (): void => {
            store = create();
            store.selectDay(TODAY - 1);
            expect(store.can_create()).toBe(false);
            store.createPlan('x');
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

        it('suppression attendant une écriture : la requête part sur la ville de la page', async (): Promise<void> => {
            const PSEUDO_MAP_ID: number = 1_000_000_007;
            setObservedTown(Object.assign(new TownDetails(), { town_id: PSEUDO_MAP_ID, day: TODAY, town_type: 'RNE' }));
            store = create();
            const first: Subject<NightwatchPlanDTO> = new Subject<NightwatchPlanDTO>();
            save_plan.mockReturnValueOnce(first);
            delete_plan.mockReturnValue(NEVER);
            store.setInstructions('a');
            await vi.advanceTimersByTimeAsync(NIGHTWATCH_AUTOSAVE_DELAY_MS);
            store.deletePlan();
            await settle();

            TestBed.resetTestingModule();
            setObservedTown(null);
            first.next(plan({ version: 4, content: { ...emptyNightwatchContent(), instructions: 'a' } }));
            first.complete();
            await settle();

            expect(delete_plan).toHaveBeenCalledTimes(1);
            expect(delete_plan).toHaveBeenCalledWith(7, 'conn-me', PSEUDO_MAP_ID);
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

            realtime.plan_saved$.next(plan({ id: 8, name: 'B2', version: 2 }));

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
                    { provide: RealtimeNightwatchPlansService, useValue: realtime },
                    { provide: SnackbarService, useValue: snackbar },
                    { provide: NightwatchAttackService, useValue: { attackOfDay: attack_of_day } },
                    { provide: BuildingPlanService, useValue: { getPlans: get_building_plans, getState: get_building_state } },
                    { provide: ApiService, useValue: { getBuildings: get_buildings, getItems: get_items } },
                    { provide: TownService, useValue: { getCitizens: get_citizens } },
                    { provide: Router, useValue: { routerState: { snapshot: { root: { queryParamMap: convertToParamMap(query_params) } } }, url: '/', parseUrl: (url: string): UrlTree => new DefaultUrlSerializer().parse(url), navigateByUrl: navigate_by_url } },
                    { provide: NightwatchPlanService, useValue: { getPlans: get_plans, getReferential: get_referential, getState: get_state, savePlan: save_plan, deletePlan: delete_plan, retainPlan: retain_plan, retainSimulation: retain_simulation } }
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
        it('past_watches null : valeur déduite des plans effectifs antérieurs ; explicite : prioritaire ; absente : 0', (): void => {
            store = create(plans_dto([...history(), plan({ content: { ...emptyNightwatchContent(), watchers: [
                { userId: 1, statuses: [], items: {}, pastWatches: null, hasDiscourse: false },
                { userId: 2, statuses: [], items: {}, pastWatches: 7, hasDiscourse: false },
                { userId: 3, statuses: [], items: {}, pastWatches: null, hasDiscourse: false }
            ] } })]));

            expect(store.watcher_rows().map((row: { past_watches: number }): number => row.past_watches)).toEqual([4, 7, 0]);
        });

        it('le Discours rassurant est unique : l\'activer pour un veilleur le retire à l\'autre', async (): Promise<void> => {
            store = create();
            store.addWatcher(2);
            store.setDiscourse(1, true);
            expect(store.draft()?.watchers.map((w: { hasDiscourse: boolean }): boolean => w.hasDiscourse)).toEqual([true, false]);

            store.setDiscourse(2, true);
            expect(store.draft()?.watchers.map((w: { hasDiscourse: boolean }): boolean => w.hasDiscourse)).toEqual([false, true]);

            store.setDiscourse(2, false);
            expect(store.draft()?.watchers.map((w: { hasDiscourse: boolean }): boolean => w.hasDiscourse)).toEqual([false, false]);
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
            store.setPastWatches(2, 2);
            store.setAttackOverride(900);

            expect(store.draft()?.watchers).toEqual([
                { userId: 1, statuses: [], items: {}, pastWatches: null, hasDiscourse: false },
                { userId: 2, statuses: ['drugged'], items: { 5: 3 }, pastWatches: 2, hasDiscourse: false, note: null }
            ]);
            expect(store.draft()?.manualStock).toEqual({ 5: 4 });
            expect(store.draft()?.attackOverride).toBe(900);

            store.removeWatcher(1);
            expect(store.draft()?.watchers.map((w: { userId: number }): number => w.userId)).toEqual([2]);
            await settle();
        });

        it('copie depuis un jour : veilleurs et consignes de sa proposition retenue, veilles passées recalculées', async (): Promise<void> => {
            const yesterday: NightwatchPlanDTO = plan({ id: 8, day: TODAY - 1, isEffective: true, content: { ...emptyNightwatchContent(), instructions: 'Tenir', attackOverride: 500, manualStock: { 5: 9 }, watchers: [
                { userId: 2, statuses: ['drugged'], items: { 5: 1 }, pastWatches: 4, hasDiscourse: true, note: 'x' }
            ] } });
            store = create(plans_dto([plan(), yesterday, plan({ id: 9, day: TODAY - 1, isEffective: false, isRetained: false })]));

            store.copyPlanFromDay(TODAY - 1);

            expect(store.draft()?.watchers).toEqual([{ userId: 2, statuses: [], items: { 5: 1 }, pastWatches: null, hasDiscourse: true, note: 'x' }]);
            expect(store.draft()?.instructions).toBe('Tenir');
            expect(store.draft()?.attackOverride).toBe(plan().content.attackOverride);
            expect(store.draft()?.manualStock).toEqual(plan().content.manualStock);
            await settle();
        });

        it('copie vers un jour : nouvelle proposition de ce jour avec veilleurs et consignes, jamais vers le passé', async (): Promise<void> => {
            store = create();
            store.setInstructions('Tenir');
            store.copyPlanBetweenDays(TODAY, TODAY - 1, 'Passé');
            expect(save_plan).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'Passé' }), expect.anything(), expect.anything());

            store.copyPlanBetweenDays(TODAY, TODAY + 2, 'Copie');

            expect(save_plan).toHaveBeenCalledWith(expect.objectContaining({
                day: TODAY + 2, name: 'Copie',
                content: expect.objectContaining({ instructions: 'Tenir', attackOverride: null, manualStock: {},
                                                   watchers: [expect.objectContaining({ userId: 1, pastWatches: null })] })
            }), expect.anything(), expect.anything());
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

        it('attaque du jour théorique : signalée', (): void => {
            attack_of_day.mockReturnValue(of({ attack: 1464, theoretical: true }));
            store = create();

            expect(store.estimated_attack()).toBe(1464);
            expect(store.attack_theoretical()).toBe(true);
        });

        it('attaque retenue théorique tant qu\'aucune attaque n\'est saisie', (): void => {
            attack_of_day.mockReturnValue(of({ attack: 1464, theoretical: true }));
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
            { userId: 1, statuses: [], items: {}, hasDiscourse: false, baseStatuses: ['hungover'] }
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
            expect(store.days()).toEqual([TODAY, TODAY + 1]);
        });

        it('ouverture sans scénario : selected_simulation_id nul, days vide', (): void => {
            store = create({ access: { isCitizen: true, canEdit: true }, plans: [], simulations: [] });

            expect(store.selected_simulation_id()).toBeNull();
            expect(store.days()).toEqual([]);
            expect(store.selected_plan()).toBeNull();
            expect(store.retained_simulation()).toBeNull();
            expect(store.can_create()).toBe(false);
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

        it('selectSimulation : jour hors scénario → premier jour du scénario, sa retenue', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [...dto.plans, scenario_plan(301, 52, TODAY + 5, { isRetained: false }), scenario_plan(302, 52, TODAY + 5), scenario_plan(303, 52, TODAY + 6)];
            dto.simulations = [...(dto.simulations ?? []), simulation({ id: 52, lastDay: TODAY + 6, isRetained: false })];
            store = create(dto);

            store.selectSimulation(52);

            expect(store.selected_day()).toBe(TODAY + 5);
            expect(store.selected_plan()?.id).toBe(302);
            expect(store.draft()).toEqual(scenario_plan(302, 52, TODAY + 5).content);
        });

        it('selectSimulation vers un scénario sans proposition ce jour : sélection et brouillon vidés', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [...dto.plans, scenario_plan(301, 52, TODAY), scenario_plan(302, 52, TODAY + 2)];
            dto.simulations = [...(dto.simulations ?? []), simulation({ id: 52, lastDay: TODAY + 2, isRetained: false })];
            store = create(dto);
            store.selectDay(TODAY + 1);
            expect(store.selected_plan()?.id).toBe(204);

            store.selectSimulation(52);

            expect(store.selected_day()).toBe(TODAY + 1);
            expect(store.selected_plan()).toBeNull();
            expect(store.draft()).toBeNull();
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

        it('days : du premier jour du scénario à lastDay', (): void => {
            const dto: NightwatchPlansDTO = two_scenarios();
            dto.plans = [scenario_plan(401, OTHER_ID, TODAY - 2), scenario_plan(402, 52, TODAY + 3), ...dto.plans];
            dto.simulations = [...(dto.simulations ?? []), simulation({ id: 52, lastDay: TODAY + 5, isRetained: false })];
            store = create(dto);
            expect(store.days()).toEqual([TODAY - 2, TODAY - 1, TODAY, TODAY + 1]);

            store.selectSimulation(52);

            expect(store.days()).toEqual([TODAY + 3, TODAY + 4, TODAY + 5]);
        });

        it('retainPlan : appelle le service puis relit les propositions', (): void => {
            store = create(two_scenarios());
            store.selectPlan(201);
            retain_plan.mockReturnValue(of(scenario_plan(201, OTHER_ID, TODAY)));
            get_plans.mockClear();

            store.retainPlan();

            expect(retain_plan).toHaveBeenCalledWith(201, 'conn-me', 42);
            expect(get_plans).toHaveBeenCalledTimes(1);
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

        it('retainPlan refusé par le serveur : relecture', (): void => {
            store = create(two_scenarios());
            store.selectPlan(201);
            retain_plan.mockReturnValue(throwError((): Error => new Error('refusé')));
            get_plans.mockClear();

            store.retainPlan();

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

        it('can_delete_plan faux avec une seule proposition ce jour', (): void => {
            store = create(two_scenarios());
            expect(store.can_delete_plan()).toBe(true);

            store.selectSimulation(SIM_ID);

            expect(store.can_delete_plan()).toBe(false);
        });

        it('createPlan, duplicatePlan et copie vers un jour envoient simulationId du scénario choisi', async (): Promise<void> => {
            store = create(two_scenarios());
            save_plan.mockReturnValue(of(scenario_plan(300, OTHER_ID, TODAY)));

            store.createPlan('Plan C');
            await settle();
            store.duplicatePlan('Copie');
            await settle();
            store.copyPlanBetweenDays(TODAY, TODAY + 1, 'Vers J+1');
            await settle();

            expect(save_plan.mock.calls.map((call: unknown[]): number | null | undefined => (call[0] as NightwatchPlanRequestDTO).simulationId)).toEqual([OTHER_ID, OTHER_ID, OTHER_ID]);
        });
    });

    describe('simulations', (): void => {
        /** Veilleur sans statut. */
        function watcher(user_id: number, items: Record<number, number> = {}): NightwatchWatcherDTO {
            return { userId: user_id, statuses: [], items, pastWatches: null, hasDiscourse: false };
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
            attack_of_day.mockReturnValue(of({ attack: 1464, theoretical: true }));
            store = create(sim_dto([sim_plan(TODAY, { attackOverride: 100 }), sim_plan(TODAY + 1)]));

            store.selectSimulation(SIM_ID);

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
                store = create(plans_dto([plan({ content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: ['notTerrorised', 'notWounded'], items: {}, hasDiscourse: false }] } })]));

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

            it('copie vers un jour à venir : base de la chaîne à ce jour', async (): Promise<void> => {
                state_with({ isDrunk: true });
                store = create();

                store.copyPlanBetweenDays(TODAY, TODAY + 1, 'Demain');

                expect(save_plan.mock.calls[0][0].content.watchers[0].baseStatuses).toEqual(['hungover']);
                await settle();
            });

            it('copie vers un autre jour : statuts du jour source non recopiés, chien et goule gardés', async (): Promise<void> => {
                store = create(plans_dto([plan({ content: { ...emptyNightwatchContent(), watchers: [
                    { userId: 1, statuses: ['drunk', 'dog', 'ghoul'], items: {}, hasDiscourse: false }
                ] } })]));

                store.copyPlanBetweenDays(TODAY, TODAY + 1, 'Demain');

                const sent: NightwatchWatcherDTO = save_plan.mock.calls[0][0].content.watchers[0];
                expect(sent.statuses).toEqual(['dog', 'ghoul']);
                expect(sent.baseStatuses).toEqual(['hungover']);
                await settle();
            });

            it('copie depuis un autre jour : marques et ajouts du jour source écartés, la chaîne fait foi', async (): Promise<void> => {
                state_with({ isWounded: true });
                store = create(plans_dto([
                    plan({ content: { ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses: ['notWounded', 'healed', 'dogSteak'], items: {}, hasDiscourse: false }] } }),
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
                    { userId: 1, statuses: ['drunk', 'notGhoul'], items: {}, hasDiscourse: false }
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

        it('setSurvivalItem : le stuff global suit l\'ajout et le retrait ; setItem (sacs du Plan) rend au global', async (): Promise<void> => {
            store = create(sim_dto([sim_plan(TODAY, { globalItems: { 8: 1 }, watchers: [watcher(1)] }), sim_plan(TODAY + 1)]));
            store.selectSimulation(SIM_ID);

            store.setSurvivalItem(1, 9, 2);
            store.setSurvivalItem(1, 9, 1);
            await settle();
            expect(store.draft()?.globalItems).toEqual({ 8: 1, 9: 1 });
            store.setSurvivalItem(1, 9, 0);
            expect(store.draft()?.globalItems).toEqual({ 8: 1 });
            expect(store.draft()?.watchers[0].items).toEqual({});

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
    });
});
