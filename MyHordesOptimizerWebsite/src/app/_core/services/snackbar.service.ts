import { inject, Injectable } from '@angular/core';
import { MatSnackBar, MatSnackBarRef, TextOnlySnackBar } from '@angular/material/snack-bar';

@Injectable({ providedIn: 'root' })
export class SnackbarService {
    private snackbar: MatSnackBar = inject(MatSnackBar);


    public successSnackbar(message: string): void {
        this.snackbar.open(message, '', {
            panelClass: 'snackbar-success',
            duration: 5000
        });
    }

    public errorSnackbar(message: string): void {
        this.snackbar.open(message, '', {
            panelClass: 'snackbar-error',
            duration: 5000
        });
    }

    public warningSnackbar(message: string): void {
        this.snackbar.open(message, '', {
            panelClass: 'snackbar-warning',
            duration: 5000
        });
    }

    public informationSnackbar(message: string): void {
        this.snackbar.open(message, '', {
            panelClass: 'snackbar-information',
            duration: 5000
        });
    }

    /** Snackbar d'information persistante avec un bouton d'action. */
    public persistentActionSnackbar(message: string, action: string): MatSnackBarRef<TextOnlySnackBar> {
        return this.snackbar.open(message, action, {
            panelClass: 'snackbar-information'
        });
    }

}
