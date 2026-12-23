import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpHeaders, HttpRequest, HttpStatusCode } from '@angular/common/http';
import { inject, LOCALE_ID } from '@angular/core';
import { catchError, map, Observable, of, switchMap, take, throwError } from 'rxjs';

import { AuthenticationService } from '../../_abstract_model/services/authentication.service';
import { TokenWithMe } from '../../_abstract_model/types/token-with-me.class';
import { getExternalAppId, getTokenWithMeWithExpirationDate, setTokenWithMeWithExpirationDate } from '../utilities/localstorage.util';
import { FRESH_TOKEN, SKIP_AUTH } from './http-context-tokens';

/**
 * Intercepte les appels REST pour ajouter des headers. Un appel refusé (401) avec le jeton stocké est rejoué une fois avec un
 * jeton neuf : le jeton a pu être invalidé côté serveur avant son expiration.
 */
export function headersInterceptor(request: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
    /** L'API rend ses messages d'erreur dans cette langue. */
    request = request.clone({ setHeaders: { 'Accept-Language': inject(LOCALE_ID) } });

    if (request.context.get(SKIP_AUTH)) {
        return next(addHeaders(request));
    }

    const authentication_service: AuthenticationService = inject(AuthenticationService);
    const access_token: string | undefined = storedAccessToken();
    if (access_token) {
        return next(addHeaders(request, access_token)).pipe(
            catchError((error: unknown): Observable<HttpEvent<unknown>> => error instanceof HttpErrorResponse && error.status === HttpStatusCode.Unauthorized && getExternalAppId()
                ? replayWithNewToken(request, next, authentication_service, access_token, error)
                : throwError((): unknown => error))
        );
    }

    if (!getExternalAppId()) {
        return next(addHeaders(request));
    }

    return freshAccessToken(authentication_service).pipe(
        switchMap((token: string | undefined): Observable<HttpEvent<unknown>> => next(addHeaders(markFreshToken(request, token), token)))
    );
}

/** Jeton stocké, s'il est encore valide. */
function storedAccessToken(): string | undefined {
    return getTokenWithMeWithExpirationDate()?.token?.access_token?.toString();
}

/**
 * Jeton neuf, obtention partagée entre les appels.
 * Clef invalide : `undefined`, la requête part sans jeton pour que les appels ne nécessitant pas d'authentification aboutissent quand même.
 */
function freshAccessToken(authentication_service: AuthenticationService): Observable<string | undefined> {
    return authentication_service.getToken(true).pipe(
        take(1),
        map((token_with_me: TokenWithMe): string | undefined => token_with_me?.token?.access_token?.toString()),
        catchError((): Observable<undefined> => of(undefined))
    );
}

/**
 * Rejoue un appel refusé avec le jeton déjà renouvelé par un appel parallèle, sinon avec un jeton neuf. Sans jeton neuf, le refus
 * d'origine est rendu.
 */
function replayWithNewToken(request: HttpRequest<unknown>, next: HttpHandlerFn, authentication_service: AuthenticationService, rejected_token: string,
                            error: HttpErrorResponse): Observable<HttpEvent<unknown>> {
    const current: string | undefined = storedAccessToken();
    if (current === rejected_token) {
        setTokenWithMeWithExpirationDate();
    }
    const token: Observable<string | undefined> = current && current !== rejected_token ? of(current) : freshAccessToken(authentication_service);
    return token.pipe(
        switchMap((new_token: string | undefined): Observable<HttpEvent<unknown>> => new_token
            ? next(addHeaders(markFreshToken(request, new_token), new_token))
            : throwError((): HttpErrorResponse => error))
    );
}

/** Signale à l'intercepteur d'erreurs qu'un refus de cet appel ne sera pas rejoué. */
function markFreshToken(request: HttpRequest<unknown>, token: string | undefined): HttpRequest<unknown> {
    if (token) {
        request.context.set(FRESH_TOKEN, true);
    }
    return request;
}

function addHeaders(request: HttpRequest<unknown>, access_token?: string): HttpRequest<unknown> {
    let headers: HttpHeaders = request.headers.set('Mho-Origin', 'website');
    if (access_token) {
        headers = headers.set('Authorization', `Bearer ${access_token}`);
    }
    return request.clone({ headers: headers });
}
