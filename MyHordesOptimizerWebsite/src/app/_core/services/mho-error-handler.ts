import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler } from '@angular/core';

/**
 * Gestionnaire d'erreurs transmis à Sentry, sauf les erreurs HTTP : déjà affichées par l'intercepteur, et leur message contient
 * l'URL (clé du joueur comprise).
 */
export class MhoErrorHandler implements ErrorHandler {

    public constructor(private readonly delegate: ErrorHandler) {
    }

    public handleError(error: unknown): void {
        if (error instanceof HttpErrorResponse) {
            console.error(error);
            return;
        }
        this.delegate.handleError(error);
    }
}
