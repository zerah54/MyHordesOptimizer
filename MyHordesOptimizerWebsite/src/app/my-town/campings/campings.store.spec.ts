import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, of, startWith, Subject, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { RealtimeCampingPlansService } from '../../_abstract_model/realtime-services/realtime-camping-plans.service';
import { ApiService } from '../../_abstract_model/services/api.service';
import { CampingService } from '../../_abstract_model/services/camping.service';
import { CampingPlanService } from '../../_abstract_model/services/camping-plan.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { TownContextService } from '../../_core/services/town-context.service';
import { setTown } from '../../_core/utilities/localstorage.util';
import {
    fakeBonus,
    fakeCamper,
    fakeCamperNight,
    fakeCell,
    fakeCitizen,
    fakeContent,
    fakeDay,
    fakeRuin,
    fakeSimulation,
    fakeSpot,
    fakeSpotNight
} from './campings.fake';
import { CamperRow, CampingsStore, CITIZEN_EDIT_DELAY_MS, SpotRow } from './campings.store';
import {
    CampingDayDTO,
    CampingDeletedDayDTO,
    CampingNightDTO,
    CampingPlanContentDTO,
    CampingPlansDTO,
    CampingSimulationDTO,
    CampingSpotCamperDTO,
    CampingSpotDTO,
    CampingSpotEquipmentRequestDTO,
    CampingSuggestionRequestDTO
} from './campings.types';

const TODAY: number = 5;

describe('CampingsStore', (): void => {
    let store: CampingsStore;
    let service: Record<'getPlans' | 'getNight' | 'createPlan' | 'deletePlan' | 'saveSettings' | 'saveSpot' | 'deleteSpot' | 'saveOrder' | 'saveCamper' | 'deleteCamper'
        | 'suggest' | 'saveEquipment' | 'createSimulation' | 'renameSimulation' | 'duplicateSimulation' | 'retainSimulation' | 'deleteSimulation', Mock>;
    let updateCampingCount: Mock;
    let updateHeroSkills: Mock;
    let day_saved: Subject<CampingDayDTO>;
    let day_deleted: Subject<CampingDeletedDayDTO>;
    let simulations_changed: Subject<void>;
    let reconnected: Subject<void>;
    /** Réponses des enregistrements, dans l'ordre d'envoi. */
    let answers: Subject<CampingDayDTO>[];
    let citizens: Citizen[];

    function answer(): Observable<CampingDayDTO> {
        const response: Subject<CampingDayDTO> = new Subject<CampingDayDTO>();
        answers.push(response);
        return response;
    }

    function plansOf(days: readonly CampingDayDTO[], simulations: readonly CampingSimulationDTO[], can_edit: boolean = true): CampingPlansDTO {
        return { access: { isCitizen: can_edit, canEdit: can_edit }, townDay: TODAY, simulations, plans: days.map((day: CampingDayDTO): CampingDayDTO['plan'] => day.plan) };
    }

    function create(days: readonly CampingDayDTO[], options: { can_edit?: boolean; readonly_town?: boolean; simulations?: readonly CampingSimulationDTO[] } = {}): void {
        const simulations: readonly CampingSimulationDTO[] = options.simulations ?? [fakeSimulation(1, 'Scénario 1', true)];
        service = {
            getPlans: vi.fn((): Observable<CampingPlansDTO> => of(plansOf(days, simulations, options.can_edit ?? true))),
            getNight: vi.fn((_map_id: number, simulation_id: number, day: number): Observable<CampingNightDTO | undefined> =>
                of(days.find(({ plan }: CampingDayDTO): boolean => plan.day === day && (day < TODAY || plan.simulationId === simulation_id))?.night)),
            createPlan: vi.fn(answer), deletePlan: vi.fn((): Observable<void> => of(undefined)), saveSettings: vi.fn(answer), saveSpot: vi.fn(answer), deleteSpot: vi.fn(answer),
            saveOrder: vi.fn(answer), saveCamper: vi.fn(answer), deleteCamper: vi.fn(answer), suggest: vi.fn(answer), saveEquipment: vi.fn(answer),
            createSimulation: vi.fn((_map_id: number, name: string): Observable<CampingSimulationDTO> => of(fakeSimulation(9, name, simulations.length === 0))),
            duplicateSimulation: vi.fn((_map_id: number, _simulation_id: number, name: string): Observable<CampingSimulationDTO> => of(fakeSimulation(9, name))),
            renameSimulation: vi.fn((_map_id: number, simulation_id: number, name: string): Observable<CampingSimulationDTO> => of(fakeSimulation(simulation_id, name))),
            retainSimulation: vi.fn((_map_id: number, simulation_id: number): Observable<CampingSimulationDTO> => of(fakeSimulation(simulation_id, '', true))),
            deleteSimulation: vi.fn((): Observable<void> => of(undefined))
        };
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                CampingsStore,
                { provide: CampingPlanService, useValue: service },
                {
                    provide: RealtimeCampingPlansService, useValue: {
                        day_saved$: day_saved, day_deleted$: day_deleted, simulations_changed$: simulations_changed, reconnected$: reconnected,
                        connectionId: (): string => 'conn-1', ensureTown: (): Promise<void> => Promise.resolve()
                    }
                },
                {
                    // Comme les vrais services, la carte, les citoyens et les bonus ne se terminent jamais.
                    provide: TownService, useValue: {
                        getMap: (): Observable<object> => NEVER.pipe(startWith({ cells: [fakeCell(1, 7), fakeCell(2, undefined), fakeCell(3, undefined)] })),
                        getCitizens: (): Observable<object> => NEVER.pipe(startWith({ citizens })),
                        updateCampingCount, updateHeroSkills
                    }
                },
                { provide: ApiService, useValue: { getRuins: (): Observable<object> => of([fakeRuin(7, 'Hôtel')]) } },
                { provide: CampingService, useValue: { getBonus: (): Observable<object> => NEVER.pipe(startWith(fakeBonus())) } },
                { provide: TownContextService, useValue: { isReadonly: (): boolean => options.readonly_town ?? false } }
            ]
        });
        store = TestBed.inject(CampingsStore);
        store.load();
    }

    function placement(): number[][] {
        return (store.content()?.spots ?? []).map((spot: CampingSpotDTO): number[] => spot.campers.map((camper: CampingSpotCamperDTO): number => camper.userId));
    }

    beforeEach((): void => {
        vi.useFakeTimers();
        setTown(Object.assign(new TownDetails(), { town_id: 42, day: TODAY }));
        day_saved = new Subject<CampingDayDTO>();
        day_deleted = new Subject<CampingDeletedDayDTO>();
        simulations_changed = new Subject<void>();
        reconnected = new Subject<void>();
        answers = [];
        citizens = [fakeCitizen(10, 'Ana'), fakeCitizen(11, 'Bob'), fakeCitizen(12, 'Cid'), fakeCitizen(13, 'Dan', undefined, true)];
        updateCampingCount = vi.fn((): Observable<void> => of(undefined));
        updateHeroSkills = vi.fn((): Observable<void> => of(undefined));
    });

    afterEach((): void => {
        vi.useRealTimers();
        setTown(null);
    });

    it('à l’ouverture, affiche le jour courant, ses lieux nommés par leur case et les citoyens vivants non placés', (): void => {
        create([fakeDay(3, fakeContent()), fakeDay(TODAY, fakeContent([fakeSpot(1, [10])]))]);

        expect(store.loading()).toBe(false);
        expect(store.selected_day()).toBe(TODAY);
        expect(store.night_number()).toBe(2);
        expect(store.previous_planned_day()).toBe(3);
        expect(store.days()).toEqual([3, 5, 6, 7, 8, 9, 10, 11, 12]);
        expect(store.spots().map((row: SpotRow): string => row.title)).toEqual(['Hôtel']);
        expect(store.unplaced_citizens().map((citizen: Citizen): string => citizen.name)).toEqual(['Bob', 'Cid']);
        expect(store.spots()[0].campers[0].night?.odds?.boundedProbability).toBe(72);
    });

    it('signale un chargement raté, puis réessaie', (): void => {
        create([]);
        service.getPlans.mockReturnValueOnce(throwError((): Error => new Error()));
        store.load();
        expect(store.load_failed()).toBe(true);
        store.load();
        expect(store.load_failed()).toBe(false);
    });

    it('un placement s’affiche tout de suite et part avec son rang', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10, 11])]))]);

        store.placeCamper(12, 1, 1);
        expect(placement()).toEqual([[10, 12, 11]]);
        expect(store.saving()).toBe(true);
        expect(service.saveCamper).toHaveBeenCalledWith(42, 1, TODAY, 12, { tomb: false, objects: null, vest: null, instructions: null, spotId: 1, rank: 1 }, 'conn-1');

        answers[0].next(fakeDay(TODAY, fakeContent([fakeSpot(1, [10, 12, 11])]), 2));
        expect(placement()).toEqual([[10, 12, 11]]);
        expect(store.saving()).toBe(false);
    });

    it('un réglage de campeur part sans rang : l’ordre d’un autre joueur n’est pas écrasé', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10, 11])]))]);
        store.updateCamper(11, { tomb: true });
        expect(service.saveCamper.mock.calls[0][4]).toEqual({ tomb: true, objects: null, vest: null, instructions: null, spotId: 1, rank: null });
    });

    it('une rafale sur un lieu : le premier envoi part, les suivants sont regroupés à partir du plan rendu', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1)]))]);

        store.updateSpot(1, { improvements: 1 });
        store.updateSpot(1, { improvements: 2 });
        store.updateSpot(1, { defenseObjects: 1 });
        store.updateSpot(1, { improvements: 3 });
        expect(service.saveSpot).toHaveBeenCalledTimes(1);

        // Entre-temps, un autre joueur a nommé le groupe.
        answers[0].next(fakeDay(TODAY, fakeContent([fakeSpot(1, [], { improvements: 1, label: 'Nord' })]), 3));
        expect(service.saveSpot).toHaveBeenCalledTimes(2);
        expect(service.saveSpot.mock.calls[1][3]).toMatchObject({ id: 1, label: 'Nord', improvements: 3, defenseObjects: 1 });
        expect(service.saveSpot.mock.calls[1][3]).not.toHaveProperty('campers');
    });

    it('un refus annule la modification et relit les plans', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10])]))]);
        store.removeCamper(10);
        expect(placement()).toEqual([[]]);

        answers[0].error(new Error());
        expect(placement()).toEqual([[10]]);
        expect(service.getPlans).toHaveBeenCalledTimes(2);
        expect(store.saving()).toBe(false);
    });

    it('une modification dont la cible a disparu est abandonnée sans bloquer la suite', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10]), fakeSpot(2)]))]);
        store.updateSpot(2, { improvements: 1 });
        store.updateCamper(10, { tomb: true });
        store.updateSpot(2, { improvements: 2 });

        answers[0].next(fakeDay(TODAY, fakeContent([fakeSpot(2)]), 2));
        expect(service.saveCamper).not.toHaveBeenCalled();
        expect(service.saveSpot).toHaveBeenCalledTimes(2);
    });

    it('changer un lieu de case oublie les zombies et l’aménagement saisis pour l’ancienne', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10], { zombies: 4, previousImprovement: 39 })]))]);
        store.moveSpot(1, store.available_cells()[0]);
        expect(service.saveSpot.mock.calls[0][3]).toMatchObject({ id: 1, x: 3, y: 0, zombies: null, previousImprovement: null });
    });

    it('temps réel : applique un plan plus récent, ignore un plus ancien', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1)]), 4)]);
        day_saved.next(fakeDay(TODAY, fakeContent([fakeSpot(1, [11])]), 5));
        day_saved.next(fakeDay(TODAY, fakeContent([fakeSpot(1, [12])]), 3));
        expect(placement()).toEqual([[11]]);
    });

    it('temps réel : une nuit antérieure modifiée fait relire celle affichée', (): void => {
        create([fakeDay(4, fakeContent()), fakeDay(TODAY, fakeContent())]);
        service.getNight.mockClear();
        day_saved.next(fakeDay(4, fakeContent(), 2));
        expect(service.getNight).toHaveBeenCalledWith(42, 1, TODAY);
        service.getNight.mockClear();
        day_saved.next(fakeDay(6, fakeContent()));
        expect(service.getNight).not.toHaveBeenCalled();
    });

    it('temps réel : suppression du jour affiché, puis relecture à la reconnexion', (): void => {
        create([fakeDay(TODAY, fakeContent())]);
        day_deleted.next({ simulationId: 1, day: TODAY });
        expect(store.content()).toBeNull();
        reconnected.next();
        expect(store.content()).not.toBeNull();
    });

    it('jour passé, non-citoyen ou ville observée : aucune modification', (): void => {
        create([fakeDay(4, fakeContent([fakeSpot(1)]))]);
        store.selectDay(4);
        store.placeCamper(10, 1);
        expect(store.can_edit()).toBe(false);
        expect(service.saveCamper).not.toHaveBeenCalled();

        TestBed.resetTestingModule();
        create([fakeDay(TODAY, fakeContent())], { can_edit: false });
        expect(store.can_edit()).toBe(false);

        TestBed.resetTestingModule();
        create([fakeDay(TODAY, fakeContent())], { readonly_town: true });
        expect(store.can_edit()).toBe(false);
    });

    it('crée une nuit à partir d’une autre et la supprime', (): void => {
        create([fakeDay(4, fakeContent([fakeSpot(1, [10])]))]);
        store.createNight(4);
        expect(service.createPlan).toHaveBeenCalledWith(42, 1, TODAY, 4, 'conn-1');
        expect(store.busy()).toBe(true);
        answers[0].next(fakeDay(TODAY, fakeContent([fakeSpot(1, [10])])));
        expect(placement()).toEqual([[10]]);
        expect(store.busy()).toBe(false);

        store.deleteNight();
        expect(service.deletePlan).toHaveBeenCalledWith(42, 1, TODAY, 'conn-1');
        expect(store.content()).toBeNull();
    });

    it('campings : enregistrés sur le citoyen une fois la saisie finie, puis la nuit est relue', (): void => {
        const content: CampingPlanContentDTO = fakeContent([fakeSpot(1, [10])]);
        create([fakeDay(TODAY, content, 1, [fakeSpotNight(content.spots[0], { campers: [fakeCamperNight(10, { campings: 3, plannedNights: 2 })] })])]);
        const row: () => CamperRow = (): CamperRow => store.spots()[0].campers[0];
        expect(row().campings).toBe(3);

        store.editCitizen(10, { campings: 2 });
        store.editCitizen(10, { campings: 3 });
        store.editCitizen(10, { recluse_level: 2 });
        expect(row().campings).toBe(5);
        expect(row().recluse_level).toBe(2);
        expect(store.saving()).toBe(true);
        expect(updateCampingCount).not.toHaveBeenCalled();

        const night: Subject<CampingNightDTO> = new Subject<CampingNightDTO>();
        service.getNight.mockReturnValue(night);
        vi.advanceTimersByTime(CITIZEN_EDIT_DELAY_MS);
        expect(updateCampingCount).toHaveBeenCalledTimes(1);
        expect(updateCampingCount).toHaveBeenCalledWith(10, 3);
        expect(updateHeroSkills).toHaveBeenCalledWith(10, { s: null, u: null, p: null, e: null, r: 2 });
        expect(store.saving()).toBe(false);
        // Encore l'ancien calcul : la saisie reste affichée.
        expect(row().campings).toBe(5);

        night.next(fakeDay(TODAY, content, 1, [fakeSpotNight(content.spots[0], { campers: [fakeCamperNight(10, { campings: 5, plannedNights: 2 })] })]).night);
        expect(row().campings).toBe(5);
        expect(citizens[0].camping_count).toBe(3);
        expect(row().recluse_level).toBe(2);
    });

    it('campings : un échec rend l’ancienne valeur', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10])]))]);
        updateCampingCount.mockReturnValue(throwError((): Error => new Error()));
        store.editCitizen(10, { campings: 4 });
        vi.advanceTimersByTime(CITIZEN_EDIT_DELAY_MS);
        expect(store.spots()[0].campers[0].campings).toBe(0);
        expect(store.saving()).toBe(false);
    });

    it('places : compte les libres, signale qui n’a plus de place, sans compter les morts', (): void => {
        const spot: CampingSpotDTO = fakeSpot(1, [13, 10, 11, 12]);
        create([fakeDay(TODAY, fakeContent([spot, fakeSpot(2)]), 1, [
            fakeSpotNight(spot, { capacity: 2, campers: [fakeCamperNight(13, { isDead: true, odds: null }), fakeCamperNight(10), fakeCamperNight(11), fakeCamperNight(12)] }),
            fakeSpotNight(fakeSpot(2), { capacity: 3 })
        ])]);
        expect(store.spots()[0].living_count).toBe(3);
        expect(store.spots()[0].campers.map((row: CamperRow): boolean => row.outside)).toEqual([false, false, false, true]);
        expect(store.free_places()).toBe(3);
    });

    it('ordre conseillé : appliqué tel quel, masqué dès que les campeurs ont changé', (): void => {
        const spot: CampingSpotDTO = fakeSpot(1, [10, 11]);
        create([fakeDay(TODAY, fakeContent([spot]), 1, [fakeSpotNight(spot, { bestOrder: [11, 10] })])]);
        expect(store.spots()[0].best_order).toEqual(['Bob', 'Ana']);

        store.applyBestOrder(store.spots()[0]);
        expect(service.saveOrder).toHaveBeenCalledWith(42, 1, TODAY, 1, [11, 10], 'conn-1');
        expect(placement()).toEqual([[11, 10]]);

        store.placeCamper(12, 1);
        expect(store.spots()[0].best_order).toEqual([]);
    });

    it('équipement proposé : affiché tout de suite, enregistré à la version calculée, annulé si le plan a changé', (): void => {
        create([fakeDay(TODAY, fakeContent([fakeSpot(1, [10]), fakeSpot(2, [11])]), 4)]);
        const request: CampingSuggestionRequestDTO = { goal: 'Night', spotId: 2, defenseObjects: 1, campItems: 0, campItemsPerCamper: 3, actionPoints: null };
        store.suggest(request).subscribe();
        expect(service.suggest).toHaveBeenCalledWith(42, 1, TODAY, request);

        const spots: CampingSpotEquipmentRequestDTO[] = [{ spotId: 2, improvements: 3, defenseObjects: 1, instructions: null, campers: [{ userId: 11, tomb: true, objects: null }] }];
        store.applyEquipment(4, spots);
        expect(service.saveEquipment).toHaveBeenCalledWith(42, 1, TODAY, 4, spots, 'conn-1');
        expect(store.content()?.spots[1]).toEqual(fakeSpot(2, [], { improvements: 3, defenseObjects: 1, campers: [fakeCamper(11, { tomb: true })] }));

        answers[1].error(new Error());
        expect(store.content()?.spots[1]).toEqual(fakeSpot(2, [11]));
        expect(service.getPlans).toHaveBeenCalledTimes(2);
    });

    describe('scénarios', (): void => {
        const both: readonly CampingSimulationDTO[] = [fakeSimulation(1, 'Nord'), fakeSimulation(2, 'Sud', true)];

        /** Nuit passée du scénario 1, puis une nuit aujourd'hui dans chacun. */
        function twoSimulations(): CampingDayDTO[] {
            return [fakeDay(4, fakeContent([fakeSpot(1, [12])])), fakeDay(TODAY, fakeContent([fakeSpot(1, [10])])),
                    fakeDay(TODAY, fakeContent([fakeSpot(1, [11])]), 1, undefined, 2)];
        }

        it('ouvre celui retenu ; les nuits passées sont communes, celles à venir propres à chacun', (): void => {
            create(twoSimulations(), { simulations: both });
            expect(store.selected_simulation_id()).toBe(2);
            expect(placement()).toEqual([[11]]);
            expect(store.night_number()).toBe(2);

            service.getNight.mockClear();
            store.selectSimulation(1);
            expect(placement()).toEqual([[10]]);
            expect(service.getNight).toHaveBeenCalledExactlyOnceWith(42, 1, TODAY);

            store.selectSimulation(2);
            store.selectDay(4);
            expect(placement()).toEqual([[12]]);
        });

        it('une modification en attente reste dans son scénario', (): void => {
            create(twoSimulations(), { simulations: both });
            store.placeCamper(12, 1);
            store.selectSimulation(1);
            expect(placement()).toEqual([[10]]);
            store.placeCamper(12, 1);
            expect(service.saveCamper).toHaveBeenCalledTimes(1);

            answers[0].next(fakeDay(TODAY, fakeContent([fakeSpot(1, [11, 12])]), 2, undefined, 2));
            expect(service.saveCamper.mock.calls.map((call: unknown[]): unknown => call[1])).toEqual([2, 1]);
            expect(placement()).toEqual([[10, 12]]);
            store.selectSimulation(2);
            expect(placement()).toEqual([[11, 12]]);
        });

        it('temps réel : un autre scénario modifié ou vidé ne touche pas celui affiché', (): void => {
            create(twoSimulations(), { simulations: both });
            const night: CampingNightDTO | null = store.night();
            day_saved.next(fakeDay(TODAY, fakeContent([fakeSpot(1, [10, 12])]), 2));
            day_deleted.next({ simulationId: 3, day: TODAY });
            expect(placement()).toEqual([[11]]);
            expect(store.night()).toBe(night);
            store.selectSimulation(1);
            expect(placement()).toEqual([[10, 12]]);
        });

        it('sans scénario, la première nuit crée le sien', (): void => {
            create([], { simulations: [] });
            expect(store.selected_simulation_id()).toBeNull();
            store.createNight(null);
            expect(service.createSimulation).toHaveBeenCalledWith(42, 'Scénario 1', 'conn-1');
            expect(service.createPlan).toHaveBeenCalledWith(42, 9, TODAY, null, 'conn-1');
            answers[0].next(fakeDay(TODAY, fakeContent([fakeSpot(1)]), 0, undefined, 9));
            expect(store.simulations()).toEqual([fakeSimulation(9, 'Scénario 1', true)]);
            expect(placement()).toEqual([[]]);
        });

        it('la copie est affichée une fois les plans relus', (): void => {
            create(twoSimulations(), { simulations: both });
            service.getPlans.mockReturnValue(of(plansOf([...twoSimulations(), fakeDay(TODAY, fakeContent([fakeSpot(1, [11])]), 0, undefined, 9)],
                                                        [...both, fakeSimulation(9, 'Copie')])));
            store.duplicateSimulation('Copie');
            expect(service.duplicateSimulation).toHaveBeenCalledWith(42, 2, 'Copie', 'conn-1');
            expect(store.selected_simulation_id()).toBe(9);
            expect(placement()).toEqual([[11]]);
            expect(store.busy()).toBe(false);
        });

        it('renomme et retient celui affiché ; supprimé, laisse la place à celui retenu', (): void => {
            create(twoSimulations(), { simulations: both });
            store.selectSimulation(1);
            store.renameSimulation('Est');
            expect(service.renameSimulation).toHaveBeenCalledWith(42, 1, 'Est', 'conn-1');
            store.retainSimulation();
            expect(service.retainSimulation).toHaveBeenCalledWith(42, 1, 'conn-1');

            service.getPlans.mockReturnValue(of(plansOf(twoSimulations().filter(({ plan }: CampingDayDTO): boolean => plan.simulationId === 2), [both[1]])));
            store.deleteSimulation();
            expect(service.deleteSimulation).toHaveBeenCalledWith(42, 1, 'conn-1');
            expect(store.selected_simulation_id()).toBe(2);
            expect(placement()).toEqual([[11]]);
        });

        it('temps réel : le scénario affiché supprimé par un autre laisse la place à celui retenu', (): void => {
            create(twoSimulations(), { simulations: both });
            store.selectSimulation(1);
            service.getPlans.mockReturnValue(of(plansOf([twoSimulations()[2]], [both[1]])));
            simulations_changed.next();
            expect(store.selected_simulation_id()).toBe(2);
            expect(placement()).toEqual([[11]]);
        });

        it('rien ne change tant qu’un enregistrement est en cours, ni pour un non-citoyen', (): void => {
            create(twoSimulations(), { simulations: both });
            store.placeCamper(12, 1);
            store.duplicateSimulation('Copie');
            expect(service.duplicateSimulation).not.toHaveBeenCalled();

            TestBed.resetTestingModule();
            create(twoSimulations(), { simulations: both, can_edit: false });
            store.createSimulation('Autre');
            expect(service.createSimulation).not.toHaveBeenCalled();
        });
    });
});
