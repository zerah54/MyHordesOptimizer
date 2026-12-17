import { DestroyRef, inject, Injectable } from '@angular/core';
import { MatSnackBarDismiss, MatSnackBarRef, TextOnlySnackBar } from '@angular/material/snack-bar';

import { SnackbarService } from './snackbar.service';

const BUNDLE_PATTERN: RegExp = /\bmain-[A-Z0-9]{8}\.js/;
const CHECK_INTERVAL_MS: number = 15 * 60 * 1000;
const CHUNK_ERROR_PATTERN: RegExp = /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/;

@Injectable({ providedIn: 'root' })
export class AppVersionService {
    private readonly snackbar: SnackbarService = inject(SnackbarService);
    private readonly destroyRef: DestroyRef = inject(DestroyRef);
    private currentBundle: string | null = null;
    private checking: boolean = false;
    private notified: boolean = false;

    /** Indique si l'erreur correspond à l'échec de chargement d'un chunk après un déploiement. */
    public static isChunkLoadError(error: unknown): boolean {
        const text: string = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
        return CHUNK_ERROR_PATTERN.test(text);
    }

    /** Démarre la surveillance (visibilité de l'onglet + intervalle) ; inactif si le bundle courant n'est pas haché. */
    public init(): void {
        this.currentBundle = Array.from(document.scripts)
            .map((script: HTMLScriptElement): string | undefined => BUNDLE_PATTERN.exec(script.getAttribute('src') ?? '')?.[0])
            .find((bundle: string | undefined): bundle is string => bundle !== undefined) ?? null;
        if (this.currentBundle === null) {
            return;
        }
        const checkIfVisible: () => void = (): void => {
            if (document.visibilityState === 'visible') {
                void this.check();
            }
        };
        document.addEventListener('visibilitychange', checkIfVisible);
        const timer: ReturnType<typeof setInterval> = setInterval(checkIfVisible, CHECK_INTERVAL_MS);
        this.destroyRef.onDestroy((): void => {
            document.removeEventListener('visibilitychange', checkIfVisible);
            clearInterval(timer);
        });
    }

    /** Affiche, une seule fois, la snackbar proposant de recharger la page. */
    public notifyUpdate(): void {
        if (this.notified) {
            return;
        }
        this.notified = true;
        const ref: MatSnackBarRef<TextOnlySnackBar> = this.snackbar
            .persistentActionSnackbar($localize`Une nouvelle version de MyHordes Optimizer est disponible`, $localize`Recharger`);
        ref.onAction().subscribe((): void => this.reload());
        // Une autre snackbar peut la remplacer : la proposition revient au prochain contrôle.
        ref.afterDismissed().subscribe((dismissal: MatSnackBarDismiss): void => {
            if (!dismissal.dismissedByAction) {
                this.notified = false;
            }
        });
    }

    /** Compare le bundle courant à celui de la coquille déployée (`index.csr.html`) ; silencieux en cas d'échec. */
    private async check(): Promise<void> {
        if (this.checking || this.notified) {
            return;
        }
        this.checking = true;
        try {
            const response: Response = await fetch('index.csr.html', { cache: 'no-store' });
            if (!response.ok) {
                return;
            }
            const deployed: string | undefined = BUNDLE_PATTERN.exec(await response.text())?.[0];
            if (deployed !== undefined && deployed !== this.currentBundle) {
                this.notifyUpdate();
            }
        } catch {
            // réessai au prochain déclencheur
        } finally {
            this.checking = false;
        }
    }

    /** Recharge la page. */
    private reload(): void {
        location.reload();
    }
}
