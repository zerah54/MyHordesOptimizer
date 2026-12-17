import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { ApiAvailabilityService } from './api-availability.service';

describe('ApiAvailabilityService', (): void => {
    const health_url: string = `${environment.api_url}/health`;
    let service: ApiAvailabilityService;
    let http_mock: HttpTestingController;

    beforeEach((): void => {
        vi.useFakeTimers();
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        service = TestBed.inject(ApiAvailabilityService);
        http_mock = TestBed.inject(HttpTestingController);
    });

    afterEach((): void => {
        vi.useRealTimers();
    });

    function failProbe(): void {
        http_mock.expectOne(health_url).flush('', { status: 503, statusText: 'Service Unavailable' });
    }

    it('lance une seule sonde pour une rafale d\'échecs', (): void => {
        service.reportFailure(vi.fn());
        service.reportFailure(vi.fn());
        service.reportFailure(vi.fn());

        http_mock.expectOne(health_url);
        expect(service.unavailable()).toBe(false);
    });

    it('sonde OK au premier essai : exécute le rappel et reste disponible', (): void => {
        const on_transient: () => void = vi.fn();
        service.reportFailure(on_transient);

        http_mock.expectOne(health_url).flush('');

        expect(on_transient).toHaveBeenCalledTimes(1);
        expect(service.unavailable()).toBe(false);
    });

    it('sonde en erreur HTTP applicative (404) : l\'API répond, exécute le rappel et reste disponible', (): void => {
        const on_transient: () => void = vi.fn();
        service.reportFailure(on_transient);

        http_mock.expectOne(health_url).flush('', { status: 404, statusText: 'Not Found' });

        expect(on_transient).toHaveBeenCalledTimes(1);
        expect(service.unavailable()).toBe(false);
    });

    it('sonde KO : passe indisponible sans exécuter le rappel', (): void => {
        const on_transient: () => void = vi.fn();
        service.reportFailure(on_transient);

        failProbe();

        expect(service.unavailable()).toBe(true);
        expect(on_transient).not.toHaveBeenCalled();
    });

    it('rejoue des sondes avec un backoff de 5, 10, 20, 40 puis 60 s', (): void => {
        service.reportFailure(vi.fn());
        failProbe();

        for (const delay of [5000, 10000, 20000, 40000, 60000, 60000]) {
            vi.advanceTimersByTime(delay - 1);
            http_mock.expectNone(health_url);
            vi.advanceTimersByTime(1);
            failProbe();
        }
    });

    it('ignore les nouveaux échecs tant que l\'API est indisponible', (): void => {
        service.reportFailure(vi.fn());
        failProbe();

        service.reportFailure(vi.fn());

        http_mock.expectNone(health_url);
    });

    it('rétablit la disponibilité et réinitialise le backoff quand la sonde réussit', (): void => {
        const on_transient: () => void = vi.fn();
        service.reportFailure(on_transient);
        failProbe();
        vi.advanceTimersByTime(5000);
        failProbe();
        vi.advanceTimersByTime(10000);
        http_mock.expectOne(health_url).flush('');

        expect(service.unavailable()).toBe(false);
        expect(on_transient).not.toHaveBeenCalled();

        service.reportFailure(vi.fn());
        failProbe();
        vi.advanceTimersByTime(5000);
        const request: TestRequest = http_mock.expectOne(health_url);
        request.flush('');
    });

    it('exécute le rappel de chaque échec signalé pendant la sonde si l\'API répond', (): void => {
        const callbacks: (() => void)[] = [vi.fn(), vi.fn(), vi.fn()];
        callbacks.forEach((callback: () => void): void => service.reportFailure(callback));

        http_mock.expectOne(health_url).flush('');

        callbacks.forEach((callback: () => void): void => expect(callback).toHaveBeenCalledTimes(1));
    });

    it('une réponse réussie d\'un autre appel rétablit la disponibilité et annule la sonde programmée', (): void => {
        service.reportFailure(vi.fn());
        failProbe();

        service.reportSuccess();

        expect(service.unavailable()).toBe(false);
        vi.advanceTimersByTime(60000);
        http_mock.expectNone(health_url);
    });

    it('arrête les sondes à la destruction du service', (): void => {
        service.reportFailure(vi.fn());
        failProbe();

        TestBed.resetTestingModule();
        vi.advanceTimersByTime(60000);

        http_mock.expectNone(health_url);
    });
});

describe('ApiAvailabilityService (prérendu)', (): void => {
    it('ne sonde pas et ne signale rien pendant le prérendu', (): void => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'server' }] });
        const service: ApiAvailabilityService = TestBed.inject(ApiAvailabilityService);

        service.reportFailure(vi.fn());

        TestBed.inject(HttpTestingController).expectNone(`${environment.api_url}/health`);
        expect(service.unavailable()).toBe(false);
    });
});
