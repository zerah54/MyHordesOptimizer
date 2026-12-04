import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SILENT_ERROR_STATUS } from '../../_core/services/http-context-tokens';
import { setTown } from '../../_core/utilities/localstorage.util';
import { Dig } from '../types/dig.class';
import { TownDetails } from '../types/town-details.class';
import { DigsService } from './digs.service';

describe('DigsService', (): void => {
    let service: DigsService;
    let http_mock: HttpTestingController;

    beforeEach((): void => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        service = TestBed.inject(DigsService);
        http_mock = TestBed.inject(HttpTestingController);
        const town: TownDetails = new TownDetails();
        town.town_id = 7772;
        setTown(town);
    });

    afterEach((): void => {
        http_mock.verify();
        setTown(null);
    });

    it('getDigs sans version ne passe pas versionId', (): void => {
        service.getDigs().subscribe();

        http_mock.expectOne((candidate: { url: string }): boolean => candidate.url.endsWith('/Fetcher/MapDigs?townId=7772')).flush([]);
    });

    it('getDigs avec version passe versionId', (): void => {
        service.getDigs(5).subscribe();

        http_mock.expectOne((candidate: { url: string }): boolean => candidate.url.endsWith('/Fetcher/MapDigs?townId=7772&versionId=5')).flush([]);
    });

    it('getDigs avec version : 404 (version compactée) donne null, silencieusement', (): void => {
        let result: Dig[] | null | undefined;
        service.getDigs(5).subscribe((digs: Dig[] | null): void => { result = digs; });

        const request: TestRequest = http_mock.expectOne((candidate: { url: string }): boolean => candidate.url.endsWith('/Fetcher/MapDigs?townId=7772&versionId=5'));
        expect(request.request.context.get(SILENT_ERROR_STATUS)).toBe(404);
        request.flush(null, { status: 404, statusText: 'Not Found' });

        expect(result).toBeNull();
    });

    it('getDigs sans version : la 404 reste une erreur', (): void => {
        let failed: boolean = false;
        service.getDigs().subscribe({ error: (): void => { failed = true; } });

        http_mock.expectOne((candidate: { url: string }): boolean => candidate.url.endsWith('/Fetcher/MapDigs?townId=7772'))
            .flush(null, { status: 404, statusText: 'Not Found' });

        expect(failed).toBe(true);
    });
});
