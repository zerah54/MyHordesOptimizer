import { HttpClient, HttpErrorResponse, HttpRequest, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TokenWithMeDTO } from '../../_abstract_model/dto/token-with-me.dto';
import { AuthenticationService } from '../../_abstract_model/services/authentication.service';
import { TokenWithMe } from '../../_abstract_model/types/token-with-me.class';
import { setExternalAppId, setTokenWithMeWithExpirationDate, setTown, setUser } from '../utilities/localstorage.util';
import { headersInterceptor } from './headers-interceptor.service';
import { FRESH_TOKEN } from './http-context-tokens';

describe('headersInterceptor', (): void => {
    let http_client: HttpClient;
    let http_mock: HttpTestingController;

    /**
     * Réponse de /Authentication/Token.
     * @param {string} access_token Jeton délivré.
     * @returns {TokenWithMeDTO} Corps de la réponse.
     */
    function tokenBody(access_token: string): TokenWithMeDTO {
        return {
            token: { accessToken: access_token, validFrom: new Date(), validTo: new Date(Date.now() + 60 * 60 * 1000) },
            simpleMe: {
                id: 1,
                userName: 'Alice',
                avatar: null,
                townDetails: {
                    townId: 1, townX: 0, townY: 0, townMaxX: 40, townMaxY: 40,
                    isChaos: false, isDevaste: false, day: 1, townType: 'RNE', hasExternalApi: null
                }
            }
        };
    }

    function isTokenRequest(request: HttpRequest<unknown>): boolean {
        return request.url.includes('/Authentication/Token');
    }

    beforeEach((): void => {
        localStorage.clear();
        setUser(null);
        setTown(null);
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr(), withInterceptors([headersInterceptor])), provideHttpClientTesting(), { provide: LOCALE_ID, useValue: 'de' }]
        });
        http_client = TestBed.inject(HttpClient);
        http_mock = TestBed.inject(HttpTestingController);
        setExternalAppId('KEY');
    });

    afterEach((): void => {
        http_mock.verify();
        localStorage.clear();
        setUser(null);
        setTown(null);
    });

    it('demande les messages de l\'API dans la langue du site', (): void => {
        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('jeton')));

        http_client.get('/a').subscribe();

        expect(http_mock.expectOne('/a').request.headers.get('Accept-Language')).toBe('de');
    });

    it('plusieurs appels sans jeton valide n\'en demandent qu\'un', (): void => {
        http_client.get('/a').subscribe();
        http_client.get('/b').subscribe();

        http_mock.expectOne(isTokenRequest).flush(tokenBody('neuf'));

        expect(http_mock.expectOne('/a').request.headers.get('Authorization')).toBe('Bearer neuf');
        expect(http_mock.expectOne('/b').request.headers.get('Authorization')).toBe('Bearer neuf');
    });

    it('l\'obtention du jeton part sans Authorization, même avec un jeton stocké', (): void => {
        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('ancien')));

        TestBed.inject(AuthenticationService).getToken().subscribe();

        const request: TestRequest = http_mock.expectOne(isTokenRequest);
        expect(request.request.headers.has('Authorization')).toBe(false);
        request.flush(tokenBody('neuf'));
    });

    it('sur 401 avec le jeton stocké, obtient un jeton neuf et rejoue l\'appel une fois', (): void => {
        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('ancien')));
        let received: unknown;
        http_client.get('/a').subscribe((body: unknown): void => {
            received = body;
        });

        const first: TestRequest = http_mock.expectOne('/a');
        expect(first.request.headers.get('Authorization')).toBe('Bearer ancien');
        first.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
        http_mock.expectOne(isTokenRequest).flush(tokenBody('neuf'));
        const replay: TestRequest = http_mock.expectOne('/a');

        expect(replay.request.headers.get('Authorization')).toBe('Bearer neuf');
        expect(replay.request.context.get(FRESH_TOKEN)).toBe(true);
        replay.flush('ok');
        expect(received).toBe('ok');
    });

    it('un second 401 est rendu à l\'abonné, sans nouveau rejeu', (): void => {
        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('ancien')));
        let received: unknown;
        http_client.get('/a').subscribe({
            error: (error: unknown): void => {
                received = error;
            }
        });

        http_mock.expectOne('/a').flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
        http_mock.expectOne(isTokenRequest).flush(tokenBody('neuf'));
        http_mock.expectOne('/a').flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });

        expect((received as HttpErrorResponse).status).toBe(401);
    });

    it('sans clé, l\'appel part sans jeton et un 401 n\'est pas rejoué', (): void => {
        setExternalAppId(null);
        let received: unknown;
        http_client.get('/a').subscribe({
            error: (error: unknown): void => {
                received = error;
            }
        });

        const request: TestRequest = http_mock.expectOne('/a');
        expect(request.request.headers.has('Authorization')).toBe(false);
        request.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });

        expect((received as HttpErrorResponse).status).toBe(401);
    });
});
