import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { RealtimeCampingPlansService } from '../../_abstract_model/realtime-services/realtime-camping-plans.service';
import { CampingPlanService } from '../../_abstract_model/services/camping-plan.service';
import { Me } from '../../_abstract_model/types/me.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { TownContextService } from '../../_core/services/town-context.service';
import { setTown, setUser } from '../../_core/utilities/localstorage.util';
import { fakeContent, fakeDay, fakeSimulation, fakeSpot } from '../campings/campings.fake';
import { CampingDayDTO, CampingDeletedDayDTO, CampingNightDTO, CampingPlansDTO } from '../campings/campings.types';
import { MyCampingStore } from './my-camping.store';

const TODAY: number = 5;
/** Joueur connecté. */
const ME: number = 10;

describe('MyCampingStore', (): void => {
    let service: { getPlans: Mock<() => Observable<CampingPlansDTO>>; getNight: Mock<(map_id: number, simulation_id: number, day: number) => Observable<CampingNightDTO>> };
    let realtime: { day_saved$: Subject<CampingDayDTO>; day_deleted$: Subject<CampingDeletedDayDTO>; simulations_changed$: Subject<void>; reconnected$: Subject<void>; ensureTown: Mock<() => Promise<void>> };
    const is_readonly: WritableSignal<boolean> = signal(false);

    function day(value: number, campers: readonly number[], simulation_id: number = 2, version: number = 1): CampingDayDTO {
        return fakeDay(value, fakeContent([fakeSpot(1, [99]), fakeSpot(2, campers)]), version, undefined, simulation_id);
    }

    /** Scénario 2 retenu ; je n'ai une place, hier, que dans une nuit héritée d'un scénario supprimé. */
    function plans(): CampingPlansDTO {
        const past: CampingDayDTO = day(TODAY - 1, [ME]);
        return {
            access: { isCitizen: true, canEdit: true }, townDay: TODAY, simulations: [fakeSimulation(1, 'Autre'), fakeSimulation(2, 'Retenu', true)],
            plans: [{ ...past.plan, simulationId: null }, day(TODAY, [ME], 1).plan, day(TODAY, [11, ME]).plan, day(TODAY + 1, [11]).plan]
        };
    }

    function create(value: number = TODAY): MyCampingStore {
        TestBed.configureTestingModule({
            providers: [
                MyCampingStore,
                { provide: CampingPlanService, useValue: service },
                { provide: RealtimeCampingPlansService, useValue: realtime },
                { provide: TownContextService, useValue: { isReadonly: is_readonly } }
            ]
        });
        const store: MyCampingStore = TestBed.inject(MyCampingStore);
        store.showDay(value);
        store.load();
        TestBed.tick();
        return store;
    }

    beforeEach((): void => {
        setTown(Object.assign(new TownDetails(), { town_id: 42, day: TODAY }));
        setUser(Object.assign(new Me(), { id: ME }));
        is_readonly.set(false);
        service = {
            getPlans: vi.fn((): Observable<CampingPlansDTO> => of(plans())),
            getNight: vi.fn((_map_id: number, _simulation_id: number, value: number): Observable<CampingNightDTO> => of(day(value, [ME]).night))
        };
        realtime = {
            day_saved$: new Subject<CampingDayDTO>(), day_deleted$: new Subject<CampingDeletedDayDTO>(), simulations_changed$: new Subject<void>(), reconnected$: new Subject<void>(),
            ensureTown: vi.fn((): Promise<void> => Promise.resolve())
        };
    });

    afterEach((): void => {
        TestBed.resetTestingModule();
        setTown(null);
        setUser(null);
    });

    it('lit ma place dans le scénario retenu, et le calcul de la nuit une seule fois', (): void => {
        const store: MyCampingStore = create();
        expect(store.place()).toMatchObject({ rank: 1, spot: { id: 2 } });
        expect(service.getNight).toHaveBeenCalledTimes(1);
        expect(service.getNight).toHaveBeenCalledWith(42, 2, TODAY);
        expect(store.night()?.day).toBe(TODAY);
    });

    it('nuit passée : commune à tous les scénarios', (): void => {
        expect(create(TODAY - 1).place()?.rank).toBe(0);
    });

    it('nuit prévue sans ma place, puis jour sans nuit : aucun calcul demandé', (): void => {
        const store: MyCampingStore = create(TODAY + 1);
        expect(store.plan()).not.toBeNull();
        expect(store.place()).toBeNull();
        store.showDay(TODAY + 2);
        TestBed.tick();
        expect(store.plan()).toBeNull();
        expect(service.getNight).not.toHaveBeenCalled();
    });

    it('suit les modifications des autres joueurs, sans relire le calcul reçu', (): void => {
        const store: MyCampingStore = create();
        realtime.day_saved$.next(day(TODAY, [ME, 11], 1, 2));
        expect(store.place()?.rank).toBe(1);

        const saved: CampingDayDTO = day(TODAY, [ME, 11], 2, 2);
        realtime.day_saved$.next(saved);
        TestBed.tick();
        expect(store.place()?.rank).toBe(0);
        expect(store.night()).toBe(saved.night);
        expect(service.getNight).toHaveBeenCalledTimes(1);

        realtime.day_deleted$.next({ simulationId: 2, day: TODAY });
        expect(store.plan()).toBeNull();
    });

    it('relit le calcul quand une nuit antérieure change, et les plans quand un scénario change', (): void => {
        const store: MyCampingStore = create(TODAY);
        realtime.day_saved$.next(day(TODAY + 1, [ME]));
        store.showDay(TODAY + 1);
        TestBed.tick();
        expect(service.getNight).toHaveBeenCalledTimes(2);
        realtime.day_saved$.next(day(TODAY, [ME]));
        expect(service.getNight).toHaveBeenCalledTimes(3);

        realtime.simulations_changed$.next();
        expect(service.getPlans).toHaveBeenCalledTimes(2);
    });

    it('échec de lecture : rien à afficher', (): void => {
        service.getPlans.mockReturnValue(throwError((): Error => new Error()));
        expect(create().plan()).toBeNull();
    });

    it('ville observée : hors du hub', (): void => {
        is_readonly.set(true);
        create();
        expect(realtime.day_saved$.observed).toBe(false);
        expect(realtime.ensureTown).not.toHaveBeenCalled();
    });
});
