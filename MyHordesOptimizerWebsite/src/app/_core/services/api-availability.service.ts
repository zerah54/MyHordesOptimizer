import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, PLATFORM_ID, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { environment } from '../../../environments/environment';
import { BYPASS_ERROR, BYPASS_LOADING } from './http-context-tokens';

const INITIAL_RETRY_DELAY_MS: number = 5000;
const MAX_RETRY_DELAY_MS: number = 60000;
/** Statuts signifiant que l'API elle-même ne répond pas (réseau, proxy sans backend). */
const UNREACHABLE_STATUSES: readonly number[] = [0, 502, 503, 504];

/** Suit la disponibilité de l'API : sonde `/health` après un échec réseau, puis à intervalle croissant tant qu'elle ne répond pas. */
@Injectable({ providedIn: 'root' })
export class ApiAvailabilityService {
    private readonly http: HttpClient = inject(HttpClient);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly is_browser: boolean = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _unavailable: WritableSignal<boolean> = signal(false);
    private is_probing: boolean = false;
    private pending_transients: (() => void)[] = [];
    private retry_delay_ms: number = INITIAL_RETRY_DELAY_MS;
    private retry_timer: ReturnType<typeof setTimeout> | null = null;

    /** Vrai tant que la sonde de santé échoue. */
    public readonly unavailable: Signal<boolean> = this._unavailable.asReadonly();

    public constructor() {
        this.destroy_ref.onDestroy((): void => this.clearRetry());
    }

    /** Signale un échec réseau ; `on_transient` s'exécute si l'API répond à la sonde (échec ponctuel). */
    public reportFailure(on_transient: () => void): void {
        // Prérendu : une API injoignable au build ne doit pas figer le bandeau dans les pages.
        if (this._unavailable() || !this.is_browser) {
            return;
        }
        this.pending_transients.push(on_transient);
        if (!this.is_probing) {
            this.probe();
        }
    }

    /** Signale une réponse de l'API : rétablit la disponibilité sans attendre la prochaine sonde. */
    public reportSuccess(): void {
        if (this._unavailable() && !this.is_probing) {
            this.clearRetry();
            this.onReachable();
        }
    }

    /** Sonde `/health` ; toute réponse HTTP autre que 0/502/503/504 vaut API joignable. */
    private probe(): void {
        this.is_probing = true;
        const context: HttpContext = new HttpContext().set(BYPASS_ERROR, true).set(BYPASS_LOADING, true);
        this.http.get(`${environment.api_url}/health`, { responseType: 'text', context })
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (): void => this.onReachable(),
                error: (error: HttpErrorResponse): void => UNREACHABLE_STATUSES.includes(error.status)
                    ? this.onUnreachable()
                    : this.onReachable()
            });
    }

    /** L'API a répondu : disponibilité rétablie, backoff réinitialisé. */
    private onReachable(): void {
        this.is_probing = false;
        this.retry_delay_ms = INITIAL_RETRY_DELAY_MS;
        this._unavailable.set(false);
        const transients: (() => void)[] = this.pending_transients;
        this.pending_transients = [];
        transients.forEach((on_transient: () => void): void => on_transient());
    }

    /** L'API ne répond pas : indisponible, prochaine sonde avec un délai doublé. */
    private onUnreachable(): void {
        this.is_probing = false;
        this.pending_transients = [];
        this._unavailable.set(true);
        this.retry_timer = setTimeout((): void => this.probe(), this.retry_delay_ms);
        this.retry_delay_ms = Math.min(this.retry_delay_ms * 2, MAX_RETRY_DELAY_MS);
    }

    /** Annule la sonde programmée. */
    private clearRetry(): void {
        if (this.retry_timer !== null) {
            clearTimeout(this.retry_timer);
            this.retry_timer = null;
        }
    }
}
