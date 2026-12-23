import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, Observable, tap, throwError } from 'rxjs';

import { ApiAvailabilityService } from './api-availability.service';
import { BYPASS_ERROR, FRESH_TOKEN, SILENT_ERROR_STATUS } from './http-context-tokens';
import { SnackbarService } from './snackbar.service';

/** Affiche les erreurs HTTP que l'appelant ne gère pas (`BYPASS_ERROR`, `SILENT_ERROR_STATUS`) et suit la disponibilité de l'API */
export function errorInterceptor(request: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
    const snackbar: SnackbarService = inject(SnackbarService);
    const availability: ApiAvailabilityService = inject(ApiAvailabilityService);
    return next(request)
        .pipe(
            tap((event: HttpEvent<unknown>): void => {
                if (event instanceof HttpResponse) {
                    availability.reportSuccess();
                }
            }),
            catchError((error: HttpErrorResponse) => request.context.get(BYPASS_ERROR) || isSilentStatus(request.context.get(SILENT_ERROR_STATUS), error.status)
                ? throwError(() => error)
                : handleError(error, snackbar, availability, request.context.get(FRESH_TOKEN)))
        );
}

/** Indique si le statut figure parmi les statuts silencieux (un code, une liste ou aucun). */
function isSilentStatus(silent: number | readonly number[] | null, status: number): boolean {
    return Array.isArray(silent) ? silent.includes(status) : silent === status;
}

/**
 * Gère les erreurs suite aux appels
 *
 * @param {HttpErrorResponse} error
 * @param {SnackbarService} snackbar
 * @param {ApiAvailabilityService} availability
 * @param {boolean} fresh_token L'appel portait un jeton neuf : un 401 ne sera pas rejoué par headersInterceptor, il est affiché
 *
 * @return {Observable<never>}
 */
function handleError(error: HttpErrorResponse, snackbar: SnackbarService, availability: ApiAvailabilityService, fresh_token: boolean): Observable<never> {
    if (error.status === 0) {
        /** A client-side or network error occurred. Handle it accordingly. */
        console.error(`Erreur ${error.status} du client ou de réseau : \n`, error.error);
    } else if (error.status !== 401) {
        /**
         * The backend returned an unsuccessful response code.
         * The response body may contain clues as to what went wrong.
         */
        console.error(`Erreur ${error.status} retournée par le backend : \n`, error.error);
    }
    /** Return an observable with a user-facing error message. */
    return throwError(() => {
        if (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504) {
            availability.reportFailure((): void => showErrorSnackbar(error, snackbar));
        } else if (error.status !== 401 || fresh_token) {
            showErrorSnackbar(error, snackbar);
        }
        return error;
    });
}

/** Affiche la snackbar d'erreur d'un appel : le message du serveur s'il est textuel, sinon un message générique. */
function showErrorSnackbar(error: HttpErrorResponse, snackbar: SnackbarService): void {
    if (error.error && error.error !== '' && error.status !== 500 && error.status !== 502 && error.status !== 504 && typeof error.error === 'string') {
        snackbar.errorSnackbar($localize`Erreur ${error.status}:status: : ${error.error}:message:`);
    } else {
        snackbar.errorSnackbar($localize`Une erreur s'est produite lors de l'appel (Erreur ${error.status}:status:)`);
    }
}
