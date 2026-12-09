import { HttpErrorResponse, HttpRequest, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Mock } from 'vitest';

import { errorInterceptor } from '../../_core/services/errors-interceptor.service';
import { SnackbarService } from '../../_core/services/snackbar.service';
import { setObservedTown, setTown } from '../../_core/utilities/localstorage.util';
import { AttackSettingsDTO, RefinementInputDTO, RefinementViewDTO } from '../dto/refinement.dto';
import { TownGazetteDayDTO } from '../dto/town-gazette-day.dto';
import { TownDetails } from '../types/town-details.class';
import { AuthenticationService } from './authentication.service';
import { TownStatisticsService } from './town-statistics.service';

describe('TownStatisticsService', (): void => {
    let service: TownStatisticsService;
    let http_mock: HttpTestingController;

    beforeEach((): void => {
        setObservedTown(null);
        setTown(Object.assign(new TownDetails(), { town_id: 123 }));
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        service = TestBed.inject(TownStatisticsService);
        http_mock = TestBed.inject(HttpTestingController);
    });

    afterEach((): void => {
        http_mock.verify();
        setTown(null);
    });

    it('reads the gazette of the town and emits its body', (): void => {
        const day: TownGazetteDayDTO = { day: 6, attack: 412, defense: 455, waterLost: null, captured: false, evolutions: [], evolutionsSinceDay: null, built: null, destroyed: null, regenDirection: null, regenLevel: null, regenRate: null, deaths: [] };
        let received: TownGazetteDayDTO[] | undefined;
        service.getGazette().subscribe((days: TownGazetteDayDTO[]): void => {
            received = days;
        });

        const request: TestRequest = http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Fetcher/Gazette?townId=123'));
        expect(request.request.method).toBe('GET');
        request.flush([day]);
        expect(received).toEqual([day]);
    });

    it('emits an empty gazette when the body is empty', (): void => {
        let received: TownGazetteDayDTO[] | undefined;
        service.getGazette().subscribe((days: TownGazetteDayDTO[]): void => {
            received = days;
        });

        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Fetcher/Gazette')).flush(null);
        expect(received).toEqual([]);
    });

    it('requests the attack calculation without any soul parameter', (): void => {
        service.getAttackCalculation(16, false).subscribe();

        const request: TestRequest = http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/AttackCalculation'));
        expect(request.request.url).toContain('?day=16&townId=123');
        expect(request.request.url).not.toContain('Souls');
    });

    it('puts the attack settings of a day', (): void => {
        service.saveAttackSettings(17, { souls: 2, spaLevel: null, fireworks: true }).subscribe();

        const request: TestRequest = http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/AttaqueEstimation/AttackSettings/17?townId=123'));
        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual({ souls: 2, spaLevel: null, fireworks: true });
    });

    it('posts the candidates as little-endian uint32 base64 with the received input', (): void => {
        const input: RefinementInputDTO = { observed: [], observedPlanif: null, params: {} as RefinementInputDTO['params'] };
        service.postRefinement(16, input, [1, 256]).subscribe();

        const request: TestRequest = http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/AttaqueEstimation/Refinement/16'));
        expect(request.request.method).toBe('POST');
        expect(JSON.parse(request.request.body as string)).toEqual({ input, candidates: 'AQAAAAABAAA=' });
    });

    it('reads the shared refinement of a day', (): void => {
        service.getRefinement(17).subscribe();

        const request: TestRequest = http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/AttaqueEstimation/Refinement/17?townId=123'));
        expect(request.request.method).toBe('GET');
    });

    it('hands the refinement calls the HttpErrorResponse without a snackbar, through the real interceptor', (): void => {
        const snackbar: { errorSnackbar: Mock } = { errorSnackbar: vi.fn() };
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withXhr(), withInterceptors([errorInterceptor])),
                provideHttpClientTesting(),
                { provide: AuthenticationService, useValue: {} },
                { provide: SnackbarService, useValue: snackbar }
            ]
        });
        service = TestBed.inject(TownStatisticsService);
        http_mock = TestBed.inject(HttpTestingController);
        const statuses: number[] = [];
        const onError = (error: HttpErrorResponse): void => {
            statuses.push(error.status);
        };
        const input: RefinementInputDTO = { observed: [], observedPlanif: null, params: {} as RefinementInputDTO['params'] };

        service.getRefinementInput(16).subscribe({ error: onError });
        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Refinement/16/input')).flush('vide', { status: 400, statusText: 'Bad Request' });
        for (const status of [409, 429]) {
            service.postRefinement(16, input, []).subscribe({ error: onError });
            http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.method === 'POST').flush('refus', { status, statusText: 'Refus' });
        }

        expect(statuses).toEqual([400, 409, 429]);
        expect(snackbar.errorSnackbar).not.toHaveBeenCalled();
    });

    it('emits default attack settings when the body is empty', (): void => {
        let received: AttackSettingsDTO | undefined;
        service.getAttackSettings(17).subscribe((settings: AttackSettingsDTO): void => {
            received = settings;
        });

        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/AttackSettings/17')).flush(null);
        expect(received).toEqual({ souls: null, spaLevel: null, fireworks: false });
    });

    it('emits a "none" refinement when the body is empty', (): void => {
        let received: RefinementViewDTO | undefined;
        service.getRefinement(17).subscribe((view: RefinementViewDTO): void => {
            received = view;
        });

        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Refinement/17')).flush(null);
        expect(received?.status).toBe('None');
        expect(received?.attackMin).toBeNull();
        expect(received?.lastUpdateInfo).toBeNull();
    });

    it('errors instead of emitting a null scan input when the body is empty', (): void => {
        let failed: boolean = false;
        service.getRefinementInput(17).subscribe({ error: (): void => { failed = true; } });

        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Refinement/17/input')).flush(null);
        expect(failed).toBe(true);
    });

    it('shows the error message of a gazette read by default and hides it when quiet', (): void => {
        const snackbar: { errorSnackbar: Mock } = { errorSnackbar: vi.fn() };
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withXhr(), withInterceptors([errorInterceptor])),
                provideHttpClientTesting(),
                { provide: AuthenticationService, useValue: {} },
                { provide: SnackbarService, useValue: snackbar }
            ]
        });
        service = TestBed.inject(TownStatisticsService);
        http_mock = TestBed.inject(HttpTestingController);

        service.getGazette(true).subscribe({ error: (): void => undefined });
        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Fetcher/Gazette')).flush('boom', { status: 500, statusText: 'KO' });
        expect(snackbar.errorSnackbar).not.toHaveBeenCalled();

        service.getGazette().subscribe({ error: (): void => undefined });
        http_mock.expectOne((candidate: HttpRequest<unknown>): boolean => candidate.url.includes('/Fetcher/Gazette')).flush('boom', { status: 500, statusText: 'KO' });
        expect(snackbar.errorSnackbar).toHaveBeenCalledTimes(1);
    });
});
