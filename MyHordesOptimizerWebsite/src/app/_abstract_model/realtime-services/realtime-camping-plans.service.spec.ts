import { TestBed } from '@angular/core/testing';
import type { Mock } from 'vitest';

import { SnackbarService } from '../../_core/services/snackbar.service';
import { setTown } from '../../_core/utilities/localstorage.util';
import { CampingDayDTO, CampingDeletedDayDTO } from '../../my-town/campings/campings.types';
import { AuthenticationService } from '../services/authentication.service';
import { TownDetails } from '../types/town-details.class';
import { RealtimeGlobalService } from './_realtime-global.service';
import { RealtimeCampingPlansService } from './realtime-camping-plans.service';

type Handler = (...args: unknown[]) => void;

/** Faux `HubConnection` : mémorise les handlers pour les déclencher à la main. */
class FakeHub {
    public readonly handlers: Map<string, Handler> = new Map<string, Handler>();
    public readonly connectionId: string = 'conn-1';
    public readonly state: string = 'Connected';
    public readonly stop: Mock<() => Promise<void>> = vi.fn((): Promise<void> => Promise.resolve());

    public on(event: string, handler: Handler): void {
        this.handlers.set(event, handler);
    }

    public onreconnected(handler: Handler): void {
        this.handlers.set('reconnected', handler);
    }

    public onclose(handler: Handler): void {
        this.handlers.set('closed', handler);
    }
}

describe('RealtimeCampingPlansService', (): void => {
    let service: RealtimeCampingPlansService;
    let hub: FakeHub;
    let define_spy: Mock;

    beforeEach(async (): Promise<void> => {
        setTown(Object.assign(new TownDetails(), { town_id: 42 }));
        hub = new FakeHub();
        define_spy = vi.spyOn(<{ defineConnexion(part: string): Promise<void> }><unknown>RealtimeGlobalService.prototype, 'defineConnexion')
            .mockImplementation(function (this: { hubConnection: unknown }): Promise<void> {
                this.hubConnection = hub;
                return Promise.resolve();
            });
        TestBed.configureTestingModule({
            providers: [{ provide: AuthenticationService, useValue: {} }, { provide: SnackbarService, useValue: {} }]
        });
        service = TestBed.runInInjectionContext((): RealtimeCampingPlansService => new RealtimeCampingPlansService());
        await Promise.resolve();
    });

    afterEach((): void => {
        vi.restoreAllMocks();
        setTown(null);
    });

    it('se connecte au hub camping-plans et expose sa connexion', (): void => {
        expect(define_spy).toHaveBeenCalledWith('camping-plans');
        expect(service.connectionId()).toBe('conn-1');
    });

    it('alimente chaque flux depuis son événement', async (): Promise<void> => {
        const received: unknown[] = [];
        service.day_saved$.subscribe((day: CampingDayDTO): number => received.push(day));
        service.day_deleted$.subscribe((day: CampingDeletedDayDTO): number => received.push(day));
        service.simulations_changed$.subscribe((): number => received.push('simulations'));
        service.reconnected$.subscribe((): number => received.push('reconnected'));
        const day: CampingDayDTO = <CampingDayDTO>{ plan: { day: 5 } };

        hub.handlers.get('DaySaved')?.(day);
        hub.handlers.get('DayDeleted')?.({ simulationId: 1, day: 6 });
        hub.handlers.get('SimulationsChanged')?.({});
        hub.handlers.get('reconnected')?.();
        hub.handlers.get('closed')?.();
        await Promise.resolve();
        await Promise.resolve();

        expect(received).toEqual([day, { simulationId: 1, day: 6 }, 'simulations', 'reconnected', 'reconnected']);
    });

    it('ensureTown rouvre la connexion seulement si la ville du joueur a changé', async (): Promise<void> => {
        await service.ensureTown();
        expect(hub.stop).not.toHaveBeenCalled();

        setTown(Object.assign(new TownDetails(), { town_id: 43 }));
        await service.ensureTown();
        await service.ensureTown();
        expect(hub.stop).toHaveBeenCalledTimes(1);
    });
});
